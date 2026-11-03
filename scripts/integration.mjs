import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash, randomUUID } from "node:crypto";
import Database from "better-sqlite3";
const dir = await mkdtemp(join(tmpdir(), "forma-integration-"));
const base = "http://127.0.0.1:3106";
const server = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "dev",
    "--webpack",
    "--hostname",
    "127.0.0.1",
    "-p",
    "3106",
  ],
  {
    env: {
      ...process.env,
      NODE_ENV: "development",
      APP_URL: base,
      NEXT_DIST_DIR: ".next-test",
      DATABASE_PATH: join(dir, "test.db"),
      ALLOW_SIGNUP: "true",
    },
    stdio: ["ignore", "pipe", "pipe"],
  },
);
let logs = "";
server.stdout.on("data", (b) => (logs += b));
server.stderr.on("data", (b) => (logs += b));
let count = 0;
const check = (name, fn) => {
  fn();
  count++;
  console.log("✓ " + name);
};
async function request(
  path,
  { cookie, method = "GET", data, origin = base } = {},
) {
  const response = await fetch(base + path, {
    method,
    headers: {
      ...(data ? { "Content-Type": "application/json" } : {}),
      ...(cookie ? { cookie } : {}),
      ...(method !== "GET" ? { origin } : {}),
    },
    ...(data ? { body: JSON.stringify(data) } : {}),
  });
  const body = await response.json();
  return {
    response,
    body,
    status: response.status,
    cookie: response.headers.get("set-cookie")?.split(";")[0],
  };
}
try {
  let ready = false;
  for (let i = 0; i < 180; i++) {
    try {
      const r = await fetch(base + "/api/health");
      if (r.ok) {
        ready = true;
        break;
      }
    } catch {}
    if (server.exitCode !== null) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  assert(ready, "Isolated server did not start.");
  const anon = await request("/api/state");
  check("unauthenticated training data is private", () =>
    assert.equal(anon.status, 401),
  );
  const password = "Test-" + randomUUID();
  const first = {
    name: "Test Athlete A",
    email: `a-${randomUUID()}@forma.test`,
    password,
  };
  const second = {
    name: "Test Athlete B",
    email: `b-${randomUUID()}@forma.test`,
    password,
  };
  const csrf = await request("/api/auth/signup", {
    method: "POST",
    data: first,
    origin: "https://untrusted.example",
  });
  check("cross-origin writes are refused", () =>
    assert.equal(csrf.status, 400),
  );
  const weak = await request("/api/auth/signup", {
    method: "POST",
    data: { ...first, password: "short" },
  });
  check("short passwords are rejected", () => assert.equal(weak.status, 400));
  const a = await request("/api/auth/signup", { method: "POST", data: first });
  check("account creation issues an HTTP-only session", () => {
    assert.equal(a.status, 200);
    assert(a.response.headers.get("set-cookie").includes("HttpOnly"));
    assert(!JSON.stringify(a.body).includes(password));
    assert(a.response.headers.get("set-cookie").includes("Max-Age=2592000"));
    assert(a.response.headers.get("set-cookie").includes("Expires="));
  });
  const sessions = new Database(join(dir, "test.db"));
  try {
    const tokenHash = createHash("sha256")
      .update(a.cookie.split("=")[1])
      .digest("hex");
    const day = 86400000;
    const expiry = () =>
      sessions
        .prepare("SELECT expires_at FROM sessions WHERE token_hash=?")
        .get(tokenHash).expires_at;
    check("sessions persist in SQLite for thirty days", () => {
      assert(expiry() > Date.now() + 29 * day);
    });
    const fresh = await request("/api/auth/session", { cookie: a.cookie });
    check("fresh sessions remain signed in without rewriting cookies", () => {
      assert.equal(fresh.body.user.id, a.body.user.id);
      assert.equal(fresh.response.headers.get("set-cookie"), null);
      assert.equal(fresh.response.headers.get("cache-control"), "no-store");
    });
    sessions
      .prepare("UPDATE sessions SET expires_at=? WHERE token_hash=?")
      .run(Date.now() + 6 * day, tokenHash);
    const returning = await request("/api/auth/session", { cookie: a.cookie });
    check(
      "returning users renew both the persistent cookie and database expiry",
      () => {
        assert.equal(returning.body.user.id, a.body.user.id);
        assert.equal(returning.cookie, a.cookie);
        assert(
          returning.response.headers
            .get("set-cookie")
            .includes("Max-Age=2592000"),
        );
        assert(expiry() > Date.now() + 29 * day);
      },
    );
    sessions
      .prepare("UPDATE sessions SET expires_at=? WHERE token_hash=?")
      .run(Date.now() - day, tokenHash);
    const expired = await request("/api/auth/session", { cookie: a.cookie });
    check("an expired session cannot renew itself", () => {
      assert.equal(expired.body.user, null);
      assert.equal(expired.response.headers.get("set-cookie"), null);
      assert(expiry() < Date.now());
    });
    // Restore only this disposable fixture for the remaining account checks.
    sessions
      .prepare("UPDATE sessions SET expires_at=? WHERE token_hash=?")
      .run(Date.now() + 30 * day, tokenHash);
  } finally {
    sessions.close();
  }
  const b = await request("/api/auth/signup", { method: "POST", data: second });
  assert.equal(b.status, 200);
  const stateA = await request("/api/state", { cookie: a.cookie });
  check("new accounts start with routines and no invented workouts", () => {
    assert.equal(stateA.body.state.workouts.length, 0);
    assert.equal(stateA.body.state.routines.length, 4);
  });
  const wrongOwner = await request("/api/state", {
    cookie: a.cookie,
    method: "PUT",
    data: { state: stateA.body.state, version: 0, ownerId: b.body.user.id },
  });
  check("offline writes cannot cross an account switch", () => {
    assert.equal(wrongOwner.status, 401);
    assert.equal(stateA.body.ownerId, a.body.user.id);
  });
  const state = structuredClone(stateA.body.state);
  state.planning = {
    restDays: [1, 4],
    carryForward: true,
    startsOn: "2026-10-21",
    exceptions: [
      {
        id: "upper-a@2026-10-21",
        routineId: "upper-a",
        originalDate: "2026-10-21",
        date: "2026-10-22",
        explicit: true,
      },
      {
        id: "lower-a@2026-10-21",
        routineId: "lower-a",
        originalDate: "2026-10-21",
        date: null,
        explicit: false,
        previousDate: "2026-10-23",
        previousExplicit: true,
      },
    ],
  };
  state.draft = {
    id: randomUUID(),
    name: "Calendar integration",
    routineId: "upper-a",
    plannedSessionId: "upper-a@2026-10-21",
    startedAt: "2026-10-21T12:00:00.000Z",
    notes: "",
    exercises: [
      {
        exerciseId: "bench",
        notes: "",
        sets: [
          {
            id: randomUUID(),
            weight: 40,
            reps: 8,
            rpe: null,
            kind: "normal",
            done: false,
          },
        ],
      },
    ],
  };
  state.measurements.push({
    id: randomUUID(),
    date: "2026-10-21",
    weight: 75,
    note: "test-only",
  });
  state.settings = {
    ...state.settings,
    unit: "lb",
    reportUnit: "kg",
    bodyweightUnit: "lb",
    distanceUnit: "mi",
    autoLogSets: true,
    equipment: ["Barbell", "Treadmill"],
  };
  state.draft.unit = "kg";
  state.draft.exercises[0].unit = "lb";
  state.draft.restEndsAt = Date.now() + 90000;
  state.draft.pausedRest = 45;
  state.draft.exercises[0].target = {
    sets: 3,
    repMin: 6,
    repMax: 8,
    rest: 120,
  };
  state.routines.push({
    id: "push-flexible",
    name: "Push",
    description: "",
    color: "#f4dacb",
    days: [],
    exercises: [],
  });
  const { restEndsAt, pausedRest, ...manual } = structuredClone(state.draft);
  state.manualDraft = {
    ...manual,
    id: randomUUID(),
    name: "Past session entry",
    performedOn: "2026-10-20",
    finishedAt: "18:30",
    durationMinutes: null,
  };
  state.workouts.push({
    id: randomUUID(),
    name: "Recorded later",
    routineId: null,
    unit: "lb",
    startedAt: "2026-10-20T12:00:00.000Z",
    completedAt: "2026-10-20T13:00:00.000Z",
    duration: 3600,
    entryMode: "manual",
    durationRecorded: true,
    notes: "",
    exercises: state.draft.exercises.map((e) => ({
      ...e,
      sets: e.sets.map((set) => ({ ...set, done: true })),
    })),
  });
  const save = await request("/api/state", {
    cookie: a.cookie,
    method: "PUT",
    data: { state, version: 0 },
  });
  check("training updates persist with a new revision", () => {
    assert.equal(save.status, 200);
    assert.equal(save.body.version, 1);
  });
  const stateB = await request("/api/state", { cookie: b.cookie });
  check("users cannot see another account’s training", () =>
    assert.equal(stateB.body.state.measurements.length, 0),
  );
  const stale = await request("/api/state", {
    cookie: a.cookie,
    method: "PUT",
    data: { state: stateA.body.state, version: 0 },
  });
  check("stale devices cannot silently overwrite newer data", () =>
    assert.equal(stale.status, 409),
  );
  const bad = structuredClone(state);
  bad.settings.weeklyGoal = 99;
  const rejected = await request("/api/state", {
    cookie: a.cookie,
    method: "PUT",
    data: { state: bad, version: 1 },
  });
  check("invalid data is rejected at the server boundary", () =>
    assert.equal(rejected.status, 400),
  );
  const missing = structuredClone(state);
  missing.routines[0].exercises[0].exerciseId = "missing-id";
  const reference = await request("/api/state", {
    cookie: a.cookie,
    method: "PUT",
    data: { state: missing, version: 1 },
  });
  check("missing exercise references cannot enter the database", () =>
    assert.equal(reference.status, 400),
  );
  const fresh = await request("/api/state", { cookie: a.cookie });
  check("rejected writes leave saved data unchanged", () => {
    assert.equal(fresh.body.version, 1);
    assert.equal(fresh.body.state.measurements[0].weight, 75);
  });
  check(
    "calendar preferences, one-off moves and draft linkage survive saving",
    () => {
      assert.deepEqual(fresh.body.state.planning, state.planning);
      assert.equal(
        fresh.body.state.draft.plannedSessionId,
        state.draft.plannedSessionId,
      );
    },
  );
  check(
    "independent units, mixed exercise units and rest timer survive saving",
    () => {
      assert.deepEqual(fresh.body.state.settings, state.settings);
      assert.deepEqual(fresh.body.state.draft, state.draft);
      assert.equal(fresh.body.state.draft.exercises[0].sets[0].weight, 40);
    },
  );
  check(
    "empty split templates and swapped exercise targets survive saving",
    () => {
      assert.equal(
        fresh.body.state.routines.find((r) => r.id === "push-flexible")
          .exercises.length,
        0,
      );
      assert.deepEqual(
        fresh.body.state.draft.exercises[0].target,
        state.draft.exercises[0].target,
      );
    },
  );
  check(
    "manual drafts and logged workouts survive saving beside a live session",
    () => {
      assert.deepEqual(fresh.body.state.manualDraft, state.manualDraft);
      assert.deepEqual(fresh.body.state.workouts, state.workouts);
      assert.deepEqual(fresh.body.state.draft, state.draft);
    },
  );
  const invalidManual = structuredClone(state);
  invalidManual.manualDraft.exercises[0].exerciseId = "missing-manual-exercise";
  const invalidManualSave = await request("/api/state", {
    cookie: a.cookie,
    method: "PUT",
    data: { state: invalidManual, version: 1 },
  });
  check("manual entries also require valid exercise references", () =>
    assert.equal(invalidManualSave.status, 400),
  );
  const invalidUnits = structuredClone(state);
  invalidUnits.settings.reportUnit = "stone";
  const invalidUnitSave = await request("/api/state", {
    cookie: a.cookie,
    method: "PUT",
    data: { state: invalidUnits, version: 1 },
  });
  check("invalid measurement units cannot enter saved training data", () =>
    assert.equal(invalidUnitSave.status, 400),
  );
  const cardioState = structuredClone(fresh.body.state);
  cardioState.draft.exercises[0].sets[0].entered = { weight: true, reps: true };
  cardioState.draft.exercises[0].supersetId = "superset";
  cardioState.workouts.push({
    id: randomUUID(),
    name: "Cardio",
    routineId: null,
    startedAt: "2026-10-20T14:00:00.000Z",
    completedAt: "2026-10-20T14:30:00.000Z",
    duration: 1800,
    notes: "",
    exercises: [
      {
        exerciseId: "treadmill",
        tracking: "cardio",
        notes: "",
        sets: [
          {
            id: randomUUID(),
            weight: 0,
            reps: 0,
            duration: 1500,
            distance: 3,
            rpe: 7,
            kind: "normal",
            done: true,
          },
        ],
      },
    ],
  });
  const cardioSave = await request("/api/state", {
    cookie: a.cookie,
    method: "PUT",
    data: { state: cardioState, version: 1, ownerId: a.body.user.id },
  });
  const cardioLoad = await request("/api/state", { cookie: a.cookie });
  check(
    "cardio, automatic-entry flags, equipment and supersets survive saving",
    () => {
      assert.equal(cardioSave.status, 200);
      assert.deepEqual(cardioLoad.body.state, cardioState);
    },
  );
  const invalidCardio = structuredClone(cardioState);
  invalidCardio.workouts.at(-1).exercises[0].sets[0].duration = 0;
  const badCardio = await request("/api/state", {
    cookie: a.cookie,
    method: "PUT",
    data: { state: invalidCardio, version: 2 },
  });
  check("cardio cannot be saved without an actual time", () =>
    assert.equal(badCardio.status, 400),
  );
  const login = await request("/api/auth/login", {
    method: "POST",
    data: first,
  });
  assert.equal(login.status, 200);
  const change = await request("/api/auth/password", {
    method: "POST",
    cookie: a.cookie,
    data: { current: password, password: "Changed-" + randomUUID() },
  });
  check("password changes revoke previous device sessions", () =>
    assert.equal(change.status, 200),
  );
  const old = await request("/api/state", { cookie: login.cookie });
  assert.equal(old.status, 401);
  const renewed = await request("/api/state", { cookie: change.cookie });
  check("the changing device receives a fresh valid session", () =>
    assert.equal(renewed.status, 200),
  );
  await request("/api/auth/logout", { method: "POST", cookie: change.cookie });
  const out = await request("/api/state", { cookie: change.cookie });
  check("sign-out invalidates the server-side session", () =>
    assert.equal(out.status, 401),
  );
  const db = new Database(join(dir, "test.db"), { readonly: true });
  const signedOut = await request("/api/auth/session", {
    cookie: change.cookie,
  });
  check("session renewal never restores a signed-out session", () => {
    assert.equal(signedOut.body.user, null);
    assert.equal(signedOut.response.headers.get("set-cookie"), null);
  });
  check("SQLite records pass integrity and reference checks", () => {
    assert.equal(db.pragma("integrity_check", { simple: true }), "ok");
    assert.deepEqual(db.pragma("foreign_key_check"), []);
  });
  db.close();
  console.log(
    `\n${count} integration checks passed. Disposable database only.`,
  );
} catch (error) {
  console.error(error);
  console.error(logs.slice(-7000));
  process.exitCode = 1;
} finally {
  server.kill("SIGTERM");
  await new Promise((resolve) => {
    if (server.exitCode !== null) resolve();
    else {
      server.once("exit", resolve);
      setTimeout(() => {
        server.kill("SIGKILL");
        resolve();
      }, 3000).unref();
    }
  });
  await rm(dir, { recursive: true, force: true });
}
