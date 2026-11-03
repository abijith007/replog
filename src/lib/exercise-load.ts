import type { Exercise, WeightUnit } from "./model";
import { toDisplay, unitLabel } from "./units";

export const isBodyweightExercise = (
  exercise?: Pick<Exercise, "equipment" | "tracking">,
) => exercise?.equipment === "Bodyweight" && exercise.tracking !== "cardio";

export function exerciseLoadConvention(
  exercise?: Pick<Exercise, "equipment" | "tracking">,
) {
  if (!exercise || exercise.tracking === "cardio") return null;
  if (isBodyweightExercise(exercise))
    return {
      short: "Added weight",
      hint: "Added weight only · 0 means bodyweight.",
    };
  if (exercise.equipment === "Dumbbell")
    return {
      short: "Per dumbbell",
      hint: "Weight per dumbbell · don't add the pair together.",
    };
  if (exercise.equipment === "Machine" || exercise.equipment === "Cable")
    return {
      short: "Machine load",
      hint: "Use the machine's displayed load. For plate-loaded machines, enter total plates added; use the same convention each time.",
    };
  if (exercise.equipment === "Barbell")
    return {
      short: "Bar + plates",
      hint: "Total weight, including the bar and plates on both sides.",
    };
  return {
    short: "External load",
    hint: "Enter the external weight used; bodyweight is not included.",
  };
}

/** Set weights always represent external load; body mass is never inferred. */
export function exerciseLoadLabel(
  weight: number,
  unit: WeightUnit,
  exercise?: Pick<Exercise, "equipment" | "tracking">,
) {
  const load = toDisplay(weight, unit).toLocaleString(undefined, {
    maximumFractionDigits: 2,
  });
  return isBodyweightExercise(exercise)
    ? weight === 0
      ? "Bodyweight"
      : `Bodyweight + ${load} ${unitLabel(unit)}`
    : `${load} ${unitLabel(unit)}${exercise?.equipment === "Dumbbell" ? " each" : ""}`;
}
