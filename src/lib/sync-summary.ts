import type { AppState } from "./model";
import { sameState } from "./sync-merge";

/** Count changed records against the server copy, rather than counting keystrokes. */
export function pendingSyncSummary(
  base: AppState | undefined,
  current: AppState,
) {
  if (!base) return null;
  const groups: { label: string; count: number }[] = [];
  const collections = {
    workouts: "Workouts",
    routines: "Routines",
    customExercises: "Exercises",
    measurements: "Weigh-ins",
    dailySteps: "Step entries",
    goals: "Goals",
    bodyMetrics: "Measurements",
    gyms: "Gyms",
    programs: "Programs",
    routineRevisions: "Routine versions",
  } as const;
  for (const [field, label] of Object.entries(collections)) {
    const key = field as keyof typeof collections;
    const recordKey = (value: unknown) => {
      const row = value as { id?: string; date?: string };
      return key === "dailySteps" ? row.date : row.id;
    };
    const old = new Map((base[key] ?? []).map((row) => [recordKey(row), row]));
    const next = new Map(
      (current[key] ?? []).map((row) => [recordKey(row), row]),
    );
    const count = [...new Set([...old.keys(), ...next.keys()])].filter(
      (id) => !sameState(old.get(id), next.get(id)),
    ).length;
    if (count) groups.push({ label, count });
    else if (key === "routines" && !sameState(base.routines, current.routines))
      groups.push({ label: "Routine order", count: 1 });
  }
  for (const [key, label] of [
    ["draft", "Live workout"],
    ["manualDraft", "Workout entry"],
    ["historyEdit", "Workout correction"],
    ["settings", "Preferences"],
    ["planning", "Weekly plan"],
    ["deletedWorkouts", "Recently deleted"],
  ] as const) {
    // Active workout removals already count in Workouts.
    if (
      key === "deletedWorkouts" &&
      groups.some((group) => group.label === "Workouts")
    )
      continue;
    if (!sameState(base[key], current[key])) groups.push({ label, count: 1 });
  }
  return groups;
}
