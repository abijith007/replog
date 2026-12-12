import {
  type AppState,
  type Workout,
  type ManualDraft,
  workoutSchema,
} from "./model";
import { localDate } from "./training";
import { manualEnd } from "./manual-workouts";
import { EXERCISES } from "./exercises";
import { isTimedHold } from "./exercise-tracking";
import { sameState } from "./sync-merge";

export function undoWorkoutCorrection(
  state: AppState,
  before: Workout,
  after: Workout,
): AppState {
  const current = state.workouts.find((workout) => workout.id === after.id);
  if (
    before.id !== after.id ||
    !current ||
    !sameState(current, after) ||
    state.historyEdit?.workoutId === after.id
  )
    throw new Error(
      "This workout has newer changes. Open it in History to review them.",
    );
  return {
    ...state,
    workouts: state.workouts.map((workout) =>
      workout.id === before.id
        ? {
            ...structuredClone(before),
            ...(after.injury && !before.injury ? { injury: null } : {}),
          }
        : workout,
    ),
  };
}

/** Correct a saved movement's identity without replacing its recorded performance. */
export function correctWorkoutExercise<
  T extends Pick<ManualDraft, "exercises">,
>(state: AppState, draft: T, index: number, exerciseId: string): T {
  const source = draft.exercises[index];
  if (!source || source.exerciseId === exerciseId) return draft;
  const library = [...EXERCISES, ...state.customExercises];
  const replacement = library.find((exercise) => exercise.id === exerciseId);
  if (!replacement) throw new Error("Choose an exercise from the library.");
  if (draft.exercises.some((exercise) => exercise.exerciseId === exerciseId))
    throw new Error("That exercise is already in this workout.");
  const oldDefinition = library.find(
    (exercise) => exercise.id === source.exerciseId,
  );
  const oldMode =
    source.tracking === "cardio"
      ? "cardio"
      : isTimedHold(source) || oldDefinition?.timed
        ? "hold"
        : "reps";
  const newMode =
    replacement.tracking === "cardio"
      ? "cardio"
      : replacement.timed
        ? "hold"
        : "reps";
  if (oldMode !== newMode)
    throw new Error(
      "This exercise uses different measurements. Add it separately so your recorded sets stay intact.",
    );
  return {
    ...draft,
    exercises: draft.exercises.map((entry, i) =>
      i === index ? { ...structuredClone(entry), exerciseId } : entry,
    ),
  };
}
export function editWorkoutDraft(w: Workout): ManualDraft {
  const end = new Date(w.completedAt);
  return {
    ...structuredClone(w),
    performedOn: localDate(end),
    finishedAt: `${String(end.getHours()).padStart(2, "0")}:${String(end.getMinutes()).padStart(2, "0")}`,
    durationMinutes:
      w.durationRecorded === false
        ? null
        : Math.max(1, Math.round(w.duration / 60)),
    exercises: w.exercises.map((e) => ({
      ...structuredClone(e),
      sets: e.sets
        .filter((s) => s.done)
        .map((s) => ({ ...s, done: false, entered: undefined })),
    })),
  };
}
export function saveWorkoutEdit(
  state: AppState,
  id: string,
  draft: ManualDraft,
  now = new Date(),
): AppState {
  const original = state.workouts.find((w) => w.id === id);
  if (!original) throw new Error("This workout was removed on another screen.");
  const end = manualEnd(draft);
  if (end > now || draft.performedOn < "2000-01-01")
    throw new Error("Choose a valid completed workout date and time.");
  if (
    !draft.exercises.length ||
    draft.exercises.some((e) =>
      e.sets.some((s) =>
        e.tracking === "cardio"
          ? (s.duration ?? 0) <= 0
          : s.reps <= 0 || s.entered?.weight === false,
      ),
    )
  )
    throw new Error(
      "Enter the weight and reps, or the time for each interval. Remove unused rows.",
    );
  const sameTime =
    draft.performedOn === localDate(original.completedAt) &&
    draft.finishedAt ===
      `${String(new Date(original.completedAt).getHours()).padStart(2, "0")}:${String(new Date(original.completedAt).getMinutes()).padStart(2, "0")}`;
  const durationUnchanged =
    draft.durationMinutes ===
    (original.durationRecorded === false
      ? null
      : Math.max(1, Math.round(original.duration / 60)));
  const duration = durationUnchanged
    ? original.duration
    : (draft.durationMinutes ?? 0) * 60;
  const completedAt = sameTime ? original.completedAt : end.toISOString();
  const w = workoutSchema.parse({
    ...original,
    name: draft.name.trim(),
    injury: draft.injury,
    unit: draft.unit,
    notes: draft.notes,
    completedAt,
    startedAt:
      sameTime && durationUnchanged
        ? original.startedAt
        : new Date(
            new Date(completedAt).getTime() - duration * 1000,
          ).toISOString(),
    duration,
    durationRecorded: draft.durationMinutes !== null,
    exercises: draft.exercises.map((e) => ({
      ...e,
      sets: e.sets.map((s) => ({ ...s, done: true, entered: undefined })),
    })),
  });
  return {
    ...state,
    historyEdit: null,
    workouts: state.workouts.map((x) => (x.id === id ? w : x)),
  };
}
export function trashWorkout(
  state: AppState,
  id: string,
  now = new Date(),
): AppState {
  const workout = state.workouts.find((w) => w.id === id);
  if (!workout) return state;
  return {
    ...state,
    ...(state.historyEdit?.workoutId === id ? { historyEdit: null } : {}),
    workouts: state.workouts.filter((w) => w.id !== id),
    deletedWorkouts: [
      { workout, deletedAt: now.toISOString() },
      ...(state.deletedWorkouts ?? []).filter((x) => x.workout.id !== id),
    ].slice(0, 20),
  };
}
export function restoreWorkout(state: AppState, id: string): AppState {
  const item = state.deletedWorkouts?.find((x) => x.workout.id === id);
  if (!item) throw new Error("This workout is no longer in Recently deleted.");
  if (state.workouts.some((w) => w.id === id))
    throw new Error("This workout is already in your history.");
  if (state.workouts.length >= 5000)
    throw new Error("Your workout history is full.");
  return {
    ...state,
    workouts: [...state.workouts, item.workout],
    deletedWorkouts: state.deletedWorkouts?.filter((x) => x.workout.id !== id),
  };
}
