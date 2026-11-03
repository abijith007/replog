import type { Exercise, Workout } from "./model";
import { performanceEligible } from "./workout-context";
import { isTimedHold } from "./exercise-tracking";

export const recordRepRanges = [5, 8, 10] as const;
export type RepRangeBest = {
  weight: number;
  reps: number;
  setId: string;
  workoutId: string;
  date: string;
  workoutName: string;
};
export function repRangeBests(
  history: Workout[],
  exercises: Exercise[],
  now = new Date(),
) {
  const library = new Map(exercises.map((e) => [e.id, e]));
  const result: Record<string, Partial<Record<5 | 8 | 10, RepRangeBest>>> = {};
  for (const workout of history) {
    if (
      workout.sample ||
      !performanceEligible(workout) ||
      Date.parse(workout.completedAt) > now.getTime() ||
      Date.parse(workout.startedAt) > now.getTime()
    )
      continue;
    for (const exercise of workout.exercises) {
      const definition = library.get(exercise.exerciseId);
      if (
        !definition ||
        definition.tracking === "cardio" ||
        definition.timed ||
        exercise.tracking === "cardio" ||
        isTimedHold(exercise)
      )
        continue;
      for (const row of exercise.sets) {
        if (
          !row.done ||
          row.kind === "warmup" ||
          !Number.isFinite(row.weight) ||
          row.weight < 0 ||
          !recordRepRanges.includes(row.reps as 5 | 8 | 10)
        )
          continue;
        const reps = row.reps as 5 | 8 | 10;
        const records = (result[exercise.exerciseId] ??= {});
        const best = records[reps];
        if (
          !best ||
          row.weight > best.weight ||
          (row.weight === best.weight && workout.completedAt > best.date)
        )
          records[reps] = {
            weight: row.weight,
            reps,
            setId: row.id,
            workoutId: workout.id,
            date: workout.completedAt,
            workoutName: workout.name,
          };
      }
    }
  }
  return result;
}
