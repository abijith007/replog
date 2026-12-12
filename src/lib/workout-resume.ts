import type { Draft, Exercise } from "./model";
import { nextWorkoutExercise } from "./training-upgrades";

export type WorkoutPosition = {
  workoutId: string;
  exerciseId: string;
  setId: string | null;
  field: "weight" | "reps" | "duration" | "exercise";
};
export function resolveWorkoutPosition(
  draft: Draft,
  raw: unknown,
): WorkoutPosition | null {
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Partial<WorkoutPosition>;
  if (value.workoutId !== draft.id) return null;
  const entry = draft.exercises.find((e) => e.exerciseId === value.exerciseId);
  if (!entry) return null;
  const row =
    entry.sets.find((set) => set.id === value.setId) ??
    entry.sets.find((set) => !set.done) ??
    entry.sets[0];
  const field =
    value.field === "weight" ||
    value.field === "reps" ||
    value.field === "duration"
      ? value.field
      : "exercise";
  return {
    workoutId: draft.id,
    exerciseId: entry.exerciseId,
    setId: row?.id ?? null,
    field: entry.sets.some((set) => set.id === value.setId)
      ? field
      : "exercise",
  };
}
export function readWorkoutPosition(
  raw: string | null,
  draft: Draft | null | undefined,
) {
  if (!draft || !raw || raw.length > 2000) return null;
  try {
    return resolveWorkoutPosition(draft, JSON.parse(raw));
  } catch {
    return null;
  }
}
export function workoutResumeSummary(
  draft: Draft | null | undefined,
  exercises: Exercise[],
  position: WorkoutPosition | null,
) {
  if (!draft) return null;
  const saved = resolveWorkoutPosition(draft, position);
  const entry =
    draft.exercises.find((e) => e.exerciseId === saved?.exerciseId) ??
    nextWorkoutExercise(draft) ??
    draft.exercises[0];
  const index = saved?.setId
    ? entry?.sets.findIndex((set) => set.id === saved.setId)
    : entry?.sets.findIndex((set) => !set.done);
  const set = index !== undefined && index >= 0 ? index + 1 : null;
  const name =
    exercises.find((e) => e.id === entry?.exerciseId)?.name ??
    "Choose exercises";
  const completed = draft.exercises
    .flatMap((e) => e.sets)
    .filter((set) => set.done).length;
  const total = draft.exercises.flatMap((e) => e.sets).length;
  return { label: `${name}${set ? ` · Set ${set}` : ""}`, completed, total };
}
