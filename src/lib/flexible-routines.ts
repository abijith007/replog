import {
  type AppState,
  type Draft,
  type Routine,
  type Workout,
  type WorkoutExercise,
  uid,
} from "./model";
import { EXERCISES } from "./exercises";
import { createWorkoutExercise } from "./training";
import { applyWeeklyPlan, planningFor } from "./planning";

export const FIVE_DAY_SPLIT = [
  {
    name: "Push",
    day: 2,
    description: "Chest, shoulders & triceps",
    color: "#f4dacb",
  },
  { name: "Pull", day: 3, description: "Back & biceps", color: "#ddddeb" },
  {
    name: "Legs",
    day: 5,
    description: "Your leg-day movements",
    color: "#e8dcce",
  },
  {
    name: "Upper",
    day: 6,
    description: "Your upper-body movements",
    color: "#e9dce7",
  },
  {
    name: "Lower",
    day: 0,
    description: "Your lower-body movements",
    color: "#f4dfcc",
  },
] as const;

/** Keep saved routines and history; only the future weekly assignments change. */
export function applyFiveDaySplit(state: AppState, now = new Date()): AppState {
  const split = FIVE_DAY_SPLIT.map((spec) => {
    const existing = state.routines.find(
      (r) => r.name.trim().toLowerCase() === spec.name.toLowerCase(),
    );
    return {
      ...(existing ?? {
        id: uid(),
        name: spec.name,
        description: spec.description,
        color: spec.color,
        exercises: [],
      }),
      days: [spec.day],
    };
  });
  if (
    state.routines.length +
      split.filter(
        (r) => !state.routines.some((existing) => existing.id === r.id),
      ).length >
    100
  )
    throw new Error("Your routine library is full.");
  const selected = new Set(split.map((r) => r.id));
  const others = state.routines
    .filter((r) => !selected.has(r.id))
    .map((r) => ({ ...r, days: [] }));
  const next = applyWeeklyPlan(
    state,
    [...split, ...others],
    [1, 4],
    planningFor(state, now).carryForward,
    now,
  );
  return { ...next, settings: { ...next.settings, weeklyGoal: 5 } };
}

export function sessionTarget(
  state: AppState,
  draft: Draft,
  exercise: WorkoutExercise,
) {
  if (exercise.target) return exercise.target;
  const routine = state.routines.find((r) => r.id === draft.routineId);
  const template = (
    routine?.variations?.find((v) => v.id === draft.variationId)?.exercises ??
    routine?.exercises
  )?.find((e) => e.exerciseId === exercise.exerciseId);
  return template
    ? {
        sets: template.sets,
        repMin: template.repMin,
        repMax: template.repMax,
        rest: template.rest,
      }
    : undefined;
}

/** Swaps never transfer a load between different exercises or remove a completed set. */
export function swapWorkoutExercise(
  state: AppState,
  draft: Draft,
  index: number,
  exerciseId: string,
): Draft {
  const source = draft.exercises[index];
  if (!source || source.exerciseId === exerciseId) return draft;
  if (
    ![...EXERCISES, ...state.customExercises].some((e) => e.id === exerciseId)
  )
    throw new Error("Choose an exercise from the library.");
  if (draft.exercises.some((e) => e.exerciseId === exerciseId))
    throw new Error("That exercise is already in this workout.");
  const target = sessionTarget(state, draft, source) ?? {
    sets: Math.min(20, source.sets.length),
    repMin: 8,
    repMax: 12,
    rest: state.settings.defaultRest,
  };
  const replacement = {
    ...createWorkoutExercise(state, exerciseId, target),
    ...(source.unit ? { unit: source.unit } : {}),
    ...(source.supersetId ? { supersetId: source.supersetId } : {}),
  };
  const completed = source.sets.filter((set) => set.done);
  if (completed.length && draft.exercises.length >= 40)
    throw new Error(
      "This workout already has 40 exercises. Remove an unused exercise before swapping.",
    );
  return {
    ...draft,
    exercises: draft.exercises.flatMap((exercise, i) =>
      i !== index
        ? [exercise]
        : completed.length
          ? [{ ...source, sets: completed }, replacement]
          : [replacement],
    ),
  };
}

/** Offer an editable template, retaining its identity, weekly schedule and exercise-specific defaults. */
export function routineFromWorkout(
  state: AppState,
  workout: Workout,
): Routine | undefined {
  const routine = state.routines.find((r) => r.id === workout.routineId);
  if (!routine) return;
  return {
    ...routine,
    exercises: workout.exercises.map((exercise) => {
      const original = routine.exercises.find(
        (e) => e.exerciseId === exercise.exerciseId,
      );
      const working = exercise.sets.filter((set) => set.kind !== "warmup");
      const target = exercise.target;
      return {
        exerciseId: exercise.exerciseId,
        ...(exercise.supersetId ? { supersetId: exercise.supersetId } : {}),
        sets: Math.min(12, Math.max(1, working.length || exercise.sets.length)),
        repMin:
          exercise.tracking === "cardio"
            ? 1
            : (target?.repMin ?? original?.repMin ?? 8),
        repMax:
          exercise.tracking === "cardio"
            ? 1
            : (target?.repMax ?? original?.repMax ?? 12),
        rest:
          exercise.tracking === "cardio"
            ? 0
            : (target?.rest ?? original?.rest ?? state.settings.defaultRest),
        notes: exercise.notes,
        ...(exercise.tracking === "cardio" || !!target?.duration
          ? {
              duration:
                target?.duration ||
                original?.duration ||
                working.find((row) => (row.duration ?? 0) > 0)?.duration ||
                1200,
            }
          : {}),
      };
    }),
  };
}
