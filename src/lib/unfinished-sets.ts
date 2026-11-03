import type { Draft } from "./model";
import { isTimedHold } from "./exercise-tracking";
import { readyWorkoutDraft } from "./session-tools";

export type UnfinishedSet = {
  exerciseId: string;
  setId: string;
  index: number;
  missing: "weight" | "reps" | "duration" | "value";
};

export function unfinishedSets(draft: Draft): UnfinishedSet[] {
  const ready = readyWorkoutDraft(draft);
  return ready.exercises.flatMap((exercise) =>
    exercise.sets.flatMap<UnfinishedSet>((row, index) => {
      if (row.done) return [];
      if (exercise.tracking === "cardio" || isTimedHold(exercise)) {
        return (row.duration ?? 0) > 0 ||
          (row.distance ?? 0) > 0 ||
          row.entered?.duration
          ? [
              {
                exerciseId: exercise.exerciseId,
                setId: row.id,
                index,
                missing: "duration" as const,
              },
            ]
          : [];
      }
      const weight = row.entered ? row.entered.weight : row.weight > 0;
      const reps = row.entered ? row.entered.reps : row.reps > 0;
      if (!weight && !reps) return [];
      return [
        {
          exerciseId: exercise.exerciseId,
          setId: row.id,
          index,
          missing: !weight
            ? ("weight" as const)
            : !reps || row.reps <= 0
              ? ("reps" as const)
              : ("value" as const),
        },
      ];
    }),
  );
}
