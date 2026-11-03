import type { Exercise } from "./model";

const normalize = (value: string) =>
  value
    .toLowerCase()
    .replace(/\bdumbells?\b/g, (word) =>
      word.endsWith("s") ? "dumbbells" : "dumbbell",
    )
    .replace(/\b(calves|calfs)\b/g, "calf")
    .replace(/\bfore[\s-]*arms?\b/g, "forearm")
    .replace(/[-_]/g, " ");

/** Search names, primary muscles and equipment, including common muscle spellings. */
export function matchesExercise(exercise: Exercise, query: string) {
  const haystack = normalize(
    `${exercise.name} ${exercise.muscle} ${exercise.equipment}`,
  );
  return normalize(query)
    .trim()
    .split(/\s+/)
    .every((term) =>
      term.length === 1
        ? haystack.split(/\s+/).some((word) => word.startsWith(term))
        : haystack.includes(term),
    );
}
