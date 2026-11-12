import type { SetEntry } from "./model";

/** Shared by the overall index, exercise trends and session comparisons.
 * Drop sets still count as work, but do not establish strength estimates.
 */
export function qualifiesForStrength(set: SetEntry) {
  return (
    set.done &&
    set.kind !== "warmup" &&
    set.kind !== "drop" &&
    Number.isFinite(set.weight) &&
    set.weight > 0 &&
    Number.isFinite(set.reps) &&
    set.reps >= 1 &&
    set.reps <= 12
  );
}
