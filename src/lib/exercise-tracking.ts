import type { WorkoutExercise } from "./model";
/** A duration target on a strength movement represents an isometric hold. */
export const isTimedHold = (
  exercise: Pick<WorkoutExercise, "tracking" | "target">,
) => exercise.tracking !== "cardio" && (exercise.target?.duration ?? 0) > 0;
