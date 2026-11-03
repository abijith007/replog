import { performanceEligible } from "./workout-context";
import { progressionIncrement } from "./exercise-preferences";
import { scaleSuggestedLoad } from "./units";
import {
  type AppState,
  type Draft,
  type Routine,
  type RoutineVariation,
  type TrainingGoal,
  type Workout,
  type WorkoutExercise,
  uid,
  variationSchema,
} from "./model";
import {
  previousSets,
  progression,
  progressionHistory,
  localDate,
  weekStart,
} from "./training";

export function lastVariation(state: AppState, routine: Routine) {
  const last = state.workouts
    .filter(
      (w) =>
        !w.sample &&
        w.routineId === routine.id &&
        new Date(w.startedAt).getTime() <= Date.now(),
    )
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
  return routine.variations?.some((v) => v.id === last?.variationId)
    ? last?.variationId
    : undefined;
}
export function saveVariation(
  state: AppState,
  routineId: string,
  input: RoutineVariation,
): AppState {
  const variation = variationSchema.parse(input),
    base = state.routines.find((r) => r.id === routineId);
  if (!base) throw new Error("This routine is no longer available.");
  const exists = base.variations?.some((v) => v.id === variation.id);
  if (!exists && (base.variations?.length ?? 0) >= 12)
    throw new Error("You can save up to 12 variations per routine.");
  if (
    base.variations?.some(
      (v) =>
        v.id !== variation.id &&
        v.name.toLowerCase() === variation.name.toLowerCase(),
    )
  )
    throw new Error("Choose a different variation name.");
  return {
    ...state,
    routines: state.routines.map((r) =>
      r.id === routineId
        ? {
            ...r,
            variations: exists
              ? r.variations!.map((v) =>
                  v.id === variation.id ? variation : v,
                )
              : [...(r.variations ?? []), variation],
          }
        : r,
    ),
  };
}
export function variationTemplate(
  routine: Routine,
  variation?: RoutineVariation,
): Routine {
  return {
    ...routine,
    id: variation?.id ?? uid(),
    name: variation?.name ?? `${routine.name} B`.slice(0, 100),
    days: [],
    variations: undefined,
    exercises: structuredClone(variation?.exercises ?? routine.exercises),
  };
}

export function progressionPlan(
  state: AppState,
  exercise: WorkoutExercise,
  now = new Date(),
) {
  const target = exercise.target ?? {
    sets: exercise.sets.length,
    repMin: 8,
    repMax: 12,
    rest: state.settings.defaultRest,
  };
  const history = state.workouts.filter(
    (w) => !w.sample && new Date(w.startedAt).getTime() <= now.getTime(),
  );
  const baseline = progressionHistory(history, exercise.exerciseId);
  const previous = previousSets(baseline, exercise.exerciseId);
  const advice = progression(
    history,
    { ...target, exerciseId: exercise.exerciseId, notes: "" },
    progressionIncrement(state, exercise.exerciseId),
  );
  if (advice.label === "Pain-limited last session")
    return { ...advice, rows: [], hasHistory: previous.length > 0 };
  const cautious = previous.some((s) => s.kind === "failure");
  const rows = Array.from({ length: target.sets }, (_, i) => {
    const before = previous[i] ?? previous[0];
    return {
      weight:
        advice.mode === "increase" ? advice.weight : (before?.weight ?? 0),
      reps:
        advice.mode === "increase" || !before
          ? target.repMin
          : Math.max(
              target.repMin,
              Math.min(target.repMax, before.reps + (cautious ? 0 : 1)),
            ),
    };
  });
  const reason = !previous.length
    ? "No logged working sets yet. Choose your starting load; nothing is counted until you enter or confirm a set."
    : advice.mode === "increase"
      ? advice.detail
      : cautious
        ? "Your last session included a failure set. Repeat your targets and adjust to how you feel."
        : previous.some((s) => s.weight !== previous[0].weight)
          ? "Your last session used different loads. Keep each set’s own load and build reps within your target range."
          : `Keep your last load and aim for one more rep per set, up to ${target.repMax}. Reach the top of the range on every planned set before increasing.`;
  const percent = exercise.target?.loadPercent ?? 100;
  return {
    ...advice,
    rows: rows.map((r) => ({
      ...r,
      weight: scaleSuggestedLoad(
        r.weight,
        percent,
        exercise.unit ?? state.draft?.unit ?? state.settings.unit,
      ),
    })),
    detail:
      reason +
      (percent < 100
        ? ` Your program scales the load to ${percent}% for this week.`
        : ""),
    hasHistory: previous.length > 0,
  };
}
export function applyProgression(
  draft: Draft,
  exerciseId: string,
  rows: { weight: number; reps: number }[],
): Draft {
  if (
    !rows.length ||
    rows.some(
      (r) =>
        !Number.isFinite(r.weight) ||
        r.weight < 0 ||
        r.weight > 2000 ||
        !Number.isInteger(r.reps) ||
        r.reps < 1 ||
        r.reps > 999,
    )
  )
    throw new Error("Enter a valid weight and reps for every target.");
  return {
    ...draft,
    exercises: draft.exercises.map((e) => {
      if (e.exerciseId !== exerciseId || e.tracking === "cardio") return e;
      let working = 0;
      return {
        ...e,
        sets: e.sets.map((s) => {
          if (s.kind !== "normal") return s;
          const row = rows[Math.min(working++, rows.length - 1)];
          return s.done
            ? s
            : { ...s, ...row, entered: { weight: false, reps: false } };
        }),
      };
    }),
  };
}

export function goalProgress(
  goal: TrainingGoal,
  state: AppState,
  now = new Date(),
) {
  const history = state.workouts.filter(
    (w) => !w.sample && new Date(w.startedAt).getTime() <= now.getTime(),
  );
  if (goal.kind === "weekly") {
    const from = localDate(weekStart(now)),
      to = localDate(now);
    const count = history.filter(
      (w) => localDate(w.startedAt) >= from && localDate(w.startedAt) <= to,
    ).length;
    return {
      achieved: count >= goal.sessions,
      value: count,
      target: goal.sessions,
      fraction: Math.min(1, count / goal.sessions),
      evidence: undefined as Workout | undefined,
    };
  }
  const candidates = history
    .filter(performanceEligible)
    .flatMap((w) =>
      w.exercises
        .filter(
          (e) => e.exerciseId === goal.exerciseId && e.tracking !== "cardio",
        )
        .flatMap((e) =>
          e.sets
            .filter((s) => s.done && s.kind !== "warmup" && s.reps >= goal.reps)
            .map((s) => ({ workout: w, weight: s.weight })),
        ),
    )
    .sort((a, b) => b.weight - a.weight);
  const best = candidates[0];
  return {
    achieved: !!best && best.weight >= goal.weight,
    value: best?.weight ?? 0,
    target: goal.weight,
    fraction: best
      ? goal.weight === 0
        ? 1
        : Math.min(1, best.weight / goal.weight)
      : 0,
    evidence: best?.workout,
  };
}

/** Keep superset rounds together when pointing to the next unfinished entry. */
export function nextWorkoutExercise(draft: Draft) {
  const first = draft.exercises.find((e) => e.sets.some((s) => !s.done));
  if (!first?.supersetId) return first;
  return draft.exercises
    .filter(
      (e) => e.supersetId === first.supersetId && e.sets.some((s) => !s.done),
    )
    .sort(
      (a, b) =>
        a.sets.findIndex((s) => !s.done) - b.sets.findIndex((s) => !s.done),
    )[0];
}
