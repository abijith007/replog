import type { AppState, Workout } from "./model";

/** Actual work remains in activity totals; only comparable performance is filtered. */
export const performanceEligible = (workout: Pick<Workout, "injury">) =>
  !workout.injury?.excludeFromPerformance;

export function latestExerciseWasLimited(
  workouts: Workout[],
  exerciseId: string,
) {
  const latest = [...workouts]
    .filter(
      (w) => !w.sample && w.exercises.some((e) => e.exerciseId === exerciseId),
    )
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
  return Boolean(latest && !performanceEligible(latest));
}

/** Older cached clients omit unknown fields; explicit null clears a note intentionally. */
export function preserveInjuryContext(
  incoming: AppState,
  current: AppState,
): AppState {
  const protect = <T extends { id: string; injury?: Workout["injury"] }>(
    next: T,
    old?: { id: string; injury?: Workout["injury"] } | null,
  ): T =>
    next.injury === undefined && old?.id === next.id && old.injury
      ? { ...next, injury: structuredClone(old.injury) }
      : next;
  const known = new Map(current.workouts.map((w) => [w.id, w]));
  return {
    ...incoming,
    workouts: incoming.workouts.map((w) => protect(w, known.get(w.id))),
    ...(incoming.draft
      ? { draft: protect(incoming.draft, current.draft) }
      : {}),
    ...(incoming.manualDraft
      ? { manualDraft: protect(incoming.manualDraft, current.manualDraft) }
      : {}),
    ...(incoming.historyEdit
      ? {
          historyEdit: {
            ...incoming.historyEdit,
            draft: protect(
              incoming.historyEdit.draft,
              current.historyEdit?.draft,
            ),
          },
        }
      : {}),
  };
}
