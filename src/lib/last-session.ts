import { performanceEligible } from "./workout-context";
import type { Workout } from "./model";
import { isTimedHold } from "./exercise-tracking";

/** Completed real sessions before the entry being logged; never the workout under edit. */
export function lastExerciseSession(
  history: Workout[],
  exerciseId: string,
  before = Date.now(),
  excludeId?: string,
) {
  const cutoff = Math.min(before, Date.now());
  return (
    history
      .filter(
        (workout) =>
          !workout.sample &&
          performanceEligible(workout) &&
          workout.id !== excludeId &&
          Date.parse(workout.completedAt) <= cutoff &&
          Date.parse(workout.startedAt) <= cutoff,
      )
      .sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt))
      .flatMap((workout) => {
        const exercise = workout.exercises.find(
          (entry) => entry.exerciseId === exerciseId,
        );
        const sets = exercise?.sets.filter(
          (row) =>
            row.done &&
            row.kind !== "warmup" &&
            (exercise.tracking === "cardio" || isTimedHold(exercise)
              ? (row.duration ?? 0) > 0
              : row.reps > 0),
        );
        return exercise && sets?.length ? [{ workout, exercise, sets }] : [];
      })[0] ?? null
  );
}
