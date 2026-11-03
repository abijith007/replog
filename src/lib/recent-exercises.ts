import type { Workout } from "./model";

export function recentExerciseIds(history: Workout[], now = Date.now()) {
  return [
    ...new Set(
      [...history]
        .filter(
          (row) =>
            !row.sample &&
            Date.parse(row.startedAt) <= now &&
            Date.parse(row.completedAt) <= now,
        )
        .sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt))
        .slice(0, 20)
        .flatMap((workout) =>
          workout.exercises
            .filter((exercise) =>
              exercise.sets.some(
                (row) =>
                  row.done &&
                  row.kind !== "warmup" &&
                  (row.reps > 0 || (row.duration ?? 0) > 0),
              ),
            )
            .map((exercise) => exercise.exerciseId),
        ),
    ),
  ];
}
