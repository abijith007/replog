import { retainRoutineVersions } from "./routine-history";
import { stateSchema, type AppState } from "./model";
import { EXERCISES } from "./exercises";
import { validateReferences } from "./training";
import { repeatedWorkoutSaves, draftAlreadySaved } from "./workout-duplicates";
import { sameWorkoutContent } from "./workout-persistence";
import type { Workout } from "./model";

export type SyncChoices = Record<string, string>;
export type SyncChange = {
  key: string;
  label: string;
  local: unknown;
  remote: unknown;
  duplicate?: Workout[];
};

const missing = Symbol("missing");
type Value = unknown | typeof missing;
export function sameState(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b))
    return a.length === b.length && a.every((v, i) => sameState(v, b[i]));
  if (
    a &&
    b &&
    typeof a === "object" &&
    typeof b === "object" &&
    !Array.isArray(a) &&
    !Array.isArray(b)
  ) {
    const left = Object.keys(a)
      .filter((k) => (a as Record<string, unknown>)[k] !== undefined)
      .sort();
    const right = Object.keys(b)
      .filter((k) => (b as Record<string, unknown>)[k] !== undefined)
      .sort();
    return (
      sameState(left, right) &&
      left.every((k) =>
        sameState(
          (a as Record<string, unknown>)[k],
          (b as Record<string, unknown>)[k],
        ),
      )
    );
  }
  return false;
}
const record = (v: Value): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const clone = (v: Value): Value =>
  v === missing ? missing : structuredClone(v);
const collections = new Set([
  "routines",
  "routineRevisions",
  "customExercises",
  "measurements",
  "bodyMetrics",
  "dailySteps",
  "goals",
  "gyms",
  "programs",
  "history",
]);
const names: Record<string, string> = {
  routines: "Routine",
  routineRevisions: "Routine version",
  customExercises: "Exercise",
  measurements: "Bodyweight",
  bodyMetrics: "Measurement",
  dailySteps: "Steps",
  goals: "Goal",
  gyms: "Gym",
  programs: "Program",
  history: "Workout",
  draft: "Live workout draft",
  manualDraft: "Completed-workout entry",
  historyEdit: "Workout edit",
  settings: "Setting",
  planning: "Weekly plan",
};

/** Merge records against the last acknowledged server copy. A conflicting record is never silently overwritten. */
export function mergeTrainingStates(
  base: AppState | undefined,
  local: AppState,
  remote: AppState,
  choice?: "local" | "remote" | SyncChoices,
) {
  const conflicts: string[] = [];
  const changes: SyncChange[] = [];
  const selected = (key: string) =>
    typeof choice === "string" ? choice : choice?.[key];
  const conflict = (path: string, l: Value, r: Value, key = path): Value => {
    conflicts.push(path);
    changes.push({
      key,
      label: path,
      local: l === missing ? undefined : structuredClone(l),
      remote: r === missing ? undefined : structuredClone(r),
    });
    return clone(selected(key) === "local" ? l : r);
  };
  const merge = (
    b: Value,
    l: Value,
    r: Value,
    path: string,
    identity = path,
  ): Value => {
    if (sameState(l, r)) return clone(l);
    if (sameState(l, b)) return clone(r);
    if (sameState(r, b)) return clone(l);
    if (
      path.startsWith("Workout:") &&
      record(l) &&
      record(r) &&
      l.status === "active" &&
      r.status === "active" &&
      sameWorkoutContent(l.workout as Workout, r.workout as Workout)
    )
      return clone(
        Date.parse((l.workout as Workout).completedAt) >=
          Date.parse((r.workout as Workout).completedAt)
          ? l
          : r,
      );
    if (
      collections.has(path) &&
      [b, l, r].every((v) => v === missing || Array.isArray(v))
    ) {
      const key = (v: unknown) =>
        String(
          (v as Record<string, unknown>)[path === "dailySteps" ? "date" : "id"],
        );
      const list = (v: Value) => (v === missing ? [] : (v as unknown[]));
      const bm = new Map(list(b).map((v) => [key(v), v])),
        lm = new Map(list(l).map((v) => [key(v), v])),
        rm = new Map(list(r).map((v) => [key(v), v]));
      let order = [...rm.keys(), ...lm.keys()].filter(
        (id, i, all) => all.indexOf(id) === i,
      );
      if (path === "routines") {
        const present = [...bm.keys()].filter((id) => lm.has(id) && rm.has(id));
        const baseOrder = [...bm.keys()].filter((id) => present.includes(id)),
          localOrder = [...lm.keys()].filter((id) => present.includes(id)),
          remoteOrder = [...rm.keys()].filter((id) => present.includes(id));
        if (
          !sameState(localOrder, baseOrder) &&
          !sameState(localOrder, remoteOrder)
        ) {
          if (!sameState(remoteOrder, baseOrder))
            conflict("Routine order", localOrder, remoteOrder, "routine-order");
          if (
            sameState(remoteOrder, baseOrder) ||
            selected("routine-order") === "local"
          )
            order = [...lm.keys(), ...rm.keys()].filter(
              (id, i, all) => all.indexOf(id) === i,
            );
        }
      }
      // Base IDs also matter: deleting an item on one side must not resurrect it.
      const values = new Map<string, Value>();
      for (const id of new Set([...bm.keys(), ...lm.keys(), ...rm.keys()])) {
        const bv = bm.has(id) ? bm.get(id) : missing,
          lv = lm.has(id) ? lm.get(id) : missing,
          rv = rm.has(id) ? rm.get(id) : missing;
        const display = record(lv)
          ? (lv.name ?? lv.date)
          : record(rv)
            ? (rv.name ?? rv.date)
            : undefined;
        values.set(
          id,
          merge(
            bv,
            lv,
            rv,
            `${names[path]}: ${display ?? id}`,
            `${path}/${id}`,
          ),
        );
      }
      return order.map((id) => values.get(id)).filter((v) => v !== missing);
    }
    if (
      (path === "" ||
        path === "settings" ||
        path === "Setting: exercisePreferences" ||
        (path.startsWith("Exercise preference: ") &&
          !path.endsWith(".increment") &&
          !path.endsWith(".alternatives"))) &&
      (record(b) || b === missing) &&
      record(l) &&
      record(r)
    ) {
      const out: Record<string, unknown> = {};
      for (const key of new Set([
        ...Object.keys(b === missing ? {} : b),
        ...Object.keys(l),
        ...Object.keys(r),
      ])) {
        const value = merge(
          b !== missing && key in b ? b[key] : missing,
          key in l ? l[key] : missing,
          key in r ? r[key] : missing,
          !path
            ? key
            : path === "settings"
              ? `Setting: ${key}`
              : path === "Setting: exercisePreferences"
                ? `Exercise preference: ${key}`
                : `${path}.${key}`,
          `${identity}/${key}`,
        );
        if (value !== missing) out[key] = value;
      }
      return out;
    }
    return conflict(names[path] ?? path, l, r, identity);
  };
  // Active history and its deletion records are one collection, so delete-vs-edit needs review.
  const history = (s: AppState) => [
    ...s.workouts.map((workout) => ({
      id: workout.id,
      name: workout.name,
      status: "active",
      workout,
    })),
    ...(s.deletedWorkouts ?? []).map((entry) => ({
      id: entry.workout.id,
      name: entry.workout.name,
      status: "deleted",
      ...entry,
    })),
  ];
  const document = (s: AppState) => {
    const { workouts, deletedWorkouts, ...rest } = s;
    const finished = [...local.workouts, ...remote.workouts];
    if (rest.draft && finished.some((w) => draftAlreadySaved(rest.draft!, w)))
      rest.draft = null;
    if (
      rest.manualDraft &&
      finished.some((w) => draftAlreadySaved(rest.manualDraft!, w))
    )
      rest.manualDraft = null;
    return { ...rest, history: history(s) };
  };
  const merged = merge(
    base ? document(base) : missing,
    document(local),
    document(remote),
    "",
  ) as Record<string, unknown>;
  const rows = merged.history as {
    status: string;
    workout: AppState["workouts"][number];
    deletedAt?: string;
  }[];
  delete merged.history;
  merged.workouts = rows
    .filter((r) => r.status === "active")
    .map((r) => r.workout);
  const deleted = rows
    .filter((r) => r.status === "deleted")
    .map((r) => ({ workout: r.workout, deletedAt: r.deletedAt! }));
  if (
    deleted.length ||
    base?.deletedWorkouts ||
    local.deletedWorkouts ||
    remote.deletedWorkouts
  )
    merged.deletedWorkouts = deleted;
  // Copies recovered by older clients share set identities. Review them before saving,
  // rather than counting them as extra training or silently deleting differing work.
  for (const group of repeatedWorkoutSaves(merged.workouts as Workout[])) {
    conflicts.push(`Repeated save: ${group.workouts[0].name}`);
    changes.push({
      key: group.key,
      label: "Two saves of one session",
      local: undefined,
      remote: undefined,
      duplicate: group.workouts,
    });
    const keep = selected(group.key);
    if (keep === "separate")
      merged.workouts = (merged.workouts as Workout[]).map((w) =>
        group.workouts.some((copy) => copy.id === w.id)
          ? { ...w, separateSession: true }
          : w,
      );
    if (keep?.startsWith("keep:")) {
      const id = keep.slice(5);
      if (group.workouts.some((w) => w.id === id)) {
        const knownInjury = [...remote.workouts, ...group.workouts].find(
          (w) => group.workouts.some((copy) => copy.id === w.id) && w.injury,
        )?.injury;
        if (knownInjury)
          merged.workouts = (merged.workouts as Workout[]).map((w) =>
            w.id === id && w.injury === undefined
              ? { ...w, injury: structuredClone(knownInjury) }
              : w,
          );
        const removed = group.workouts.filter((w) => w.id !== id);
        merged.workouts = (merged.workouts as Workout[]).filter(
          (w) => !removed.some((copy) => copy.id === w.id),
        );
        merged.deletedWorkouts = [
          ...removed.map((workout) => ({
            workout,
            deletedAt: new Date().toISOString(),
          })),
          ...(
            (merged.deletedWorkouts ?? []) as {
              workout: Workout;
              deletedAt: string;
            }[]
          ).filter((entry) => !removed.some((w) => w.id === entry.workout.id)),
        ].slice(0, 20);
      }
    }
  }
  if (Array.isArray(merged.routineRevisions))
    merged.routineRevisions = retainRoutineVersions(
      merged as AppState,
      merged.routineRevisions.sort(
        (a, b) =>
          b.savedAt.localeCompare(a.savedAt) || a.id.localeCompare(b.id),
      ),
    );
  const parsed = stateSchema.safeParse(merged);
  const structural =
    !parsed.success ||
    !validateReferences(
      parsed.data,
      EXERCISES.map((e) => e.id),
    );
  if (structural)
    conflicts.push("Related routine, program, or workout changes");
  return {
    state: structural
      ? structuredClone(choice === "local" ? local : remote)
      : parsed.data,
    conflicts: [...new Set(conflicts)],
    structural,
    changes,
  };
}
