import "./load-local-typescript.mjs";
import Database from "better-sqlite3";
import { mkdirSync, chmodSync } from "node:fs";
import { resolve } from "node:path";
const { fillScreenshotRoutines } =
  await import("../src/lib/routine-lineups.ts");
const { stateSchema } = await import("../src/lib/model.ts");
const { EXERCISES } = await import("../src/lib/exercises.ts");
const { validateReferences } = await import("../src/lib/training.ts");
const args = process.argv.slice(2),
  username = args[args.indexOf("--username") + 1];
if (!args.includes("--username") || !username)
  throw new Error(
    "Specify --username. Preview is the default; add --apply to save.",
  );
const apply = args.includes("--apply");
const db = new Database(resolve(process.env.DATABASE_PATH ?? "data/forma.db"), {
  readonly: !apply,
});
db.pragma("busy_timeout = 5000");
try {
  const user = db
    .prepare("SELECT id, username FROM users WHERE username=? COLLATE NOCASE")
    .get(username);
  if (!user) throw new Error("Account not found.");
  const row = db
    .prepare("SELECT data,version FROM app_state WHERE user_id=?")
    .get(user.id);
  const before = JSON.parse(row.data),
    after = fillScreenshotRoutines(before);
  const parsed = stateSchema.parse(after);
  if (
    !validateReferences(
      parsed,
      EXERCISES.map((e) => e.id),
    )
  )
    throw new Error("Missing exercise reference.");
  const preserve = (state) => {
    const { routines, customExercises, ...rest } = state;
    return rest;
  };
  if (JSON.stringify(preserve(before)) !== JSON.stringify(preserve(after)))
    throw new Error("Unrelated account state changed.");
  const names = new Set(["push", "pull", "legs", "upper", "lower"]);
  for (const original of before.routines) {
    const changed = after.routines.find((r) => r.id === original.id);
    if (
      JSON.stringify({ ...original, exercises: [] }) !==
      JSON.stringify({ ...changed, exercises: [] })
    )
      throw new Error("Routine metadata changed.");
    if (
      !names.has(original.name.toLowerCase()) &&
      JSON.stringify(original) !== JSON.stringify(changed)
    )
      throw new Error("Unrelated routine changed.");
  }
  const lookup = new Map(
    [...EXERCISES, ...after.customExercises].map((e) => [e.id, e.name]),
  );
  const summary = after.routines
    .filter((r) => names.has(r.name.toLowerCase()))
    .map((r) => ({
      name: r.name,
      days: r.days,
      exercises: r.exercises.map((e) => ({
        name: lookup.get(e.exerciseId),
        sets: e.sets,
        reps: e.duration ? "Timed hold" : `${e.repMin}–${e.repMax}`,
        duration: e.duration,
        notes: e.notes,
      })),
    }));
  console.log(
    JSON.stringify(
      {
        mode: apply ? "apply" : "preview",
        username: user.username,
        version: row.version,
        routines: summary,
      },
      null,
      2,
    ),
  );
  if (apply && JSON.stringify(before) !== JSON.stringify(after)) {
    const dir = resolve("backups");
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const backup = resolve(
      dir,
      `forma-before-routine-lineups-${new Date().toISOString().replace(/[:.]/g, "-")}.db`,
    );
    await db.backup(backup);
    chmodSync(backup, 0o600);
    const check = new Database(backup, { readonly: true });
    try {
      if (check.pragma("integrity_check", { simple: true }) !== "ok")
        throw new Error("Backup integrity check failed.");
    } finally {
      check.close();
    }
    db.transaction(() => {
      const changed = db
        .prepare(
          "UPDATE app_state SET data=?,version=version+1,updated_at=? WHERE user_id=? AND version=?",
        )
        .run(
          JSON.stringify(after),
          new Date().toISOString(),
          user.id,
          row.version,
        );
      if (changed.changes !== 1)
        throw new Error(
          "The account changed during preparation; no routines were saved. Retry using the latest version.",
        );
      const stored = JSON.parse(
        db.prepare("SELECT data FROM app_state WHERE user_id=?").get(user.id)
          .data,
      );
      if (JSON.stringify(stored) !== JSON.stringify(after))
        throw new Error("Saved-state verification failed.");
    }).immediate();
    console.log(`Saved and verified five routine lineups. Backup: ${backup}`);
  }
} finally {
  db.close();
}
