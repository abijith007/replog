/** Prescription ceiling only: actual logged reps and historical results remain untouched. */
export function cappedRepTarget<
  T extends { repMin: number; repMax: number; duration?: number },
>(target: T): T {
  if (target.duration) return target;
  const repMax = Math.min(target.repMax, 10);
  return { ...target, repMax, repMin: Math.min(target.repMin, repMax) };
}
