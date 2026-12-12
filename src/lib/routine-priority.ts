import type { Exercise } from "./model";
export type ExercisePriority = "essential" | "optional";
/** Labels guide time-limited sessions; they never remove or discount recorded work. */
export function exercisePriority(
  target: { priority?: ExercisePriority },
  exercise: Exercise | undefined,
  index: number,
): ExercisePriority {
  if (target.priority) return target.priority;
  return index < 2 ||
    /bench|press|squat|deadlift|pull.?up|pulldown|row|lunge/i.test(
      exercise?.name ?? "",
    )
    ? "essential"
    : "optional";
}
