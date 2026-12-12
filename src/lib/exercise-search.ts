import type { Exercise } from "./model";

const normalize = (value: string) =>
  value
    .toLowerCase()
    .replace(/\bdumbells?\b/g, (word) =>
      word.endsWith("s") ? "dumbbells" : "dumbbell",
    )
    .replace(/\bdb\b/g, "dumbbell")
    .replace(/\bbb\b/g, "barbell")
    .replace(/\bohp\b/g, "overhead press")
    .replace(/\brdl\b/g, "romanian deadlift")
    .replace(/\bbw\b/g, "bodyweight")
    .replace(/\b(calves|calfs)\b/g, "calf")
    .replace(/\bfore[\s-]*arms?\b/g, "forearm")
    .replace(/\bpecdeck\b/g, "pec deck")
    .replace(/[-_]/g, " ");

function aliases(exercise: Exercise) {
  const name = normalize(exercise.name);
  const result: string[] = [];
  if (
    exercise.equipment === "Machine" &&
    /\b(pec|chest)\b/.test(name) &&
    /fl(y|ies)|pec deck/.test(name)
  )
    result.push("pec deck machine chest fly pec fly butterfly");
  if (/\b(reverse|rear)\b/.test(name) && /fl(y|ies)|pec deck/.test(name))
    result.push("reverse pec deck rear delt fly");
  if (/pulldown/.test(name)) result.push("lat pull down");
  if (/pushdown/.test(name)) result.push("triceps push down");
  if (/push\s?up/.test(name)) result.push("pushup push up");
  if (/pull\s?up/.test(name)) result.push("pullup pull up");
  if (/iso[ -]?lateral/.test(name) && /press/.test(name))
    result.push("iso lateral press hammer strength press");
  return result.join(" ");
}

/** One typo in a complete word; short words and prefixes remain exact. */
function oneEdit(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  if (a.length > b.length) return oneEdit(b, a);
  let left = 0;
  while (left < a.length && a[left] === b[left]) left++;
  if (left === a.length) return true;
  if (a.length !== b.length) return a.slice(left) === b.slice(left + 1);
  return (
    a.slice(left + 1) === b.slice(left + 1) ||
    (a[left] === b[left + 1] &&
      a[left + 1] === b[left] &&
      a.slice(left + 2) === b.slice(left + 2))
  );
}

export type ExerciseSearchMatch = "exact" | "alias" | "close";
export function exerciseSearchMatch(
  exercise: Exercise,
  query: string,
): ExerciseSearchMatch | null {
  const terms = normalize(query).trim().split(/\s+/).filter(Boolean);
  if (!terms.length) return "exact";
  const primary = normalize(
    `${exercise.name} ${exercise.muscle} ${exercise.equipment}`,
  );
  const exact = (text: string, term: string) =>
    term.length === 1
      ? text.split(/\s+/).some((word) => word.startsWith(term))
      : text.includes(term);
  if (terms.every((term) => exact(primary, term))) return "exact";
  const searchable = `${primary} ${normalize(aliases(exercise))}`;
  if (terms.every((term) => exact(searchable, term))) return "alias";
  const words = searchable.split(/\s+/).filter(Boolean);
  return terms.every(
    (term) =>
      exact(searchable, term) ||
      (term.length >= 5 &&
        words.some((word) => word.length >= 5 && oneEdit(term, word))),
  )
    ? "close"
    : null;
}

export function exerciseSearchRank(exercise: Exercise, query: string) {
  const match = exerciseSearchMatch(exercise, query);
  return match === "exact"
    ? 0
    : match === "alias"
      ? 1
      : match === "close"
        ? 2
        : 3;
}
export const matchesExercise = (exercise: Exercise, query: string) =>
  exerciseSearchMatch(exercise, query) !== null;
