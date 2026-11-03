import type { Draft } from "./model";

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

/** Preserve every entered/completed row and keep the first two movements as the session's anchors. */
export function shortWorkout(draft: Draft, minutes: 30 | 45): Draft {
  const result = structuredClone(draft);
  const entered = (row: Draft["exercises"][number]["sets"][number]) =>
    row.done ||
    Object.values(row.entered ?? {}).some(Boolean) ||
    (!row.entered &&
      (row.reps > 0 ||
        row.weight > 0 ||
        (row.duration ?? 0) > 0 ||
        (row.distance ?? 0) > 0));
  for (const index of [...result.exercises.keys()].reverse()) {
    const exercise = result.exercises[index];
    const minimum = index < 2 ? Math.min(2, exercise.sets.length) : 1;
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
    index >= 2 && estimatedWorkoutMinutes(result) > minutes;
    index--
  ) {
    if (result.exercises[index].sets.every((row) => !entered(row)))
      result.exercises.splice(index, 1);
  }
  for (const exercise of result.exercises)
    if (exercise.target) exercise.target.sets = exercise.sets.length;
  return result;
}
