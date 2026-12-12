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
  return Boolean(
    latest && !performanceEligible(latest) && !latest.injury?.recoveredOn,
  );
}

/** One reminder per affected area; recovery never changes historical eligibility. */
export function injuryReminders(workouts: Workout[]) {
  const areas = new Map<string, Workout>();
  for (const workout of [...workouts]
    .filter((w) => !w.sample && w.injury)
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt))) {
    const key = workout.injury!.area.trim().toLowerCase() || workout.id;
    if (!areas.has(key)) areas.set(key, workout);
  }
  return [...areas.values()];
}

export function setInjuryRecovery(
  state: AppState,
  workoutId: string,
  recoveredOn: string | null,
): AppState {
  const source = state.workouts.find((w) => w.id === workoutId);
  if (!source?.injury) return state;
  const area = source.injury.area.trim().toLowerCase();
  return {
    ...state,
    workouts: state.workouts.map((w) =>
      w.injury &&
      !w.sample &&
      (w.id === source.id ||
        (area &&
          w.injury.area.trim().toLowerCase() === area &&
          (w.injury.recoveredOn ?? null) ===
            (source.injury!.recoveredOn ?? null) &&
          w.completedAt <= source.completedAt))
        ? { ...w, injury: { ...w.injury, recoveredOn } }
        : w,
    ),
  };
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
      : next.injury &&
          next.injury.recoveredOn === undefined &&
          old?.id === next.id &&
          old.injury?.recoveredOn
        ? {
            ...next,
            injury: { ...next.injury, recoveredOn: old.injury.recoveredOn },
          }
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
