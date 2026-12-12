import type { Draft, Exercise } from "./model";
import { EXERCISES } from "./exercises";
import { exercisePriority } from "./routine-priority";

export function estimatedWorkoutMinutes(draft: Draft) {
  return Math.ceil(
    5 +
      draft.exercises.reduce(
        (total, exercise) =>
          total +
          1 +
          exercise.sets.length *
            (exercise.tracking === "cardio"
              ? (exercise.target?.duration ?? 600) / 60
              : ((exercise.target?.duration ?? 45) +
                  Math.max(60, exercise.target?.rest || 75)) /
                60),
        0,
      ),
  );
}

/** Preserve entered work and essential movements; trim optional work first. */
export function shortWorkout(
  draft: Draft,
  minutes: 30 | 45,
  exercises: Exercise[] = EXERCISES,
): Draft {
  const result = structuredClone(draft);
  const entered = (row: Draft["exercises"][number]["sets"][number]) =>
    row.done ||
    Object.values(row.entered ?? {}).some(Boolean) ||
    (!row.entered &&
      (row.reps > 0 ||
        row.weight > 0 ||
        (row.duration ?? 0) > 0 ||
        (row.distance ?? 0) > 0));
  const essential = (index: number) =>
    exercisePriority(
      result.exercises[index].target ?? {},
      exercises.find((e) => e.id === result.exercises[index].exerciseId),
      index,
    ) === "essential";
  const order = [...result.exercises.keys()]
    .reverse()
    .sort((a, b) => Number(essential(a)) - Number(essential(b)));
  for (const index of order) {
    const exercise = result.exercises[index];
    const minimum = essential(index) ? Math.min(2, exercise.sets.length) : 1;
    while (
      estimatedWorkoutMinutes(result) > minutes &&
      exercise.sets.length > minimum
    ) {
      const at = exercise.sets.findLastIndex((row) => !entered(row));
      if (at < 0) break;
      exercise.sets.splice(at, 1);
    }
  }
  for (
    let index = result.exercises.length - 1;
    index >= 0 && estimatedWorkoutMinutes(result) > minutes;
    index--
  ) {
    if (
      !essential(index) &&
      result.exercises[index].sets.every((row) => !entered(row))
    )
      result.exercises.splice(index, 1);
  }
  for (const exercise of result.exercises)
    if (exercise.target) exercise.target.sets = exercise.sets.length;
  return result;
}
