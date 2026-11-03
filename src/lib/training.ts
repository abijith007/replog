import {
  performanceEligible,
  latestExerciseWasLimited,
} from "./workout-context";
import { progressionIncrement } from "./exercise-preferences";
import { programEnd } from "./programs";
import { EXERCISES } from "./exercises";
import { getWorkoutUnit, scaleSuggestedLoad } from "./units";
export { toDisplay, toKg } from "./units";
import {
  type AppState,
  type Workout,
  type RoutineExercise,
  type Draft,
  type WorkoutExercise,
  uid,
} from "./model";
export const workSets = (w: Workout) =>
  w.exercises
    .filter((e) => e.tracking !== "cardio")
    .flatMap((e) => e.sets.filter((s) => s.done && s.kind !== "warmup"));
export const volume = (w: Workout) =>
  workSets(w).reduce((v, s) => v + s.weight * s.reps, 0);
export const e1rm = (weight: number, reps: number) =>
  reps === 1 ? weight : weight * (1 + reps / 30);
export const localDate = (d: Date | string = new Date()) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};
export const weekStart = (now = new Date()) => {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - d.getDay());
  return d;
};
export function previousSets(workouts: Workout[], exerciseId: string) {
  return (
    [...workouts]
      .filter((w) => !w.sample && performanceEligible(w))
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      .find((w) =>
        w.exercises.some(
          (e) =>
            e.exerciseId === exerciseId &&
            e.sets.some((s) => s.done && s.kind !== "warmup"),
        ),
      )
      ?.exercises.find((e) => e.exerciseId === exerciseId)
      ?.sets.filter((s) => s.done && s.kind !== "warmup") ?? []
  );
}
/** Lighter program weeks remain in reports but do not reset regular training loads. */
export function progressionHistory(workouts: Workout[], exerciseId: string) {
  workouts = workouts.filter(performanceEligible);
  const regular = workouts.filter(
    (w) =>
      !w.programContext ||
      (w.programContext.loadPercent === 100 &&
        w.programContext.setsPercent === 100),
  );
  return regular.some(
    (w) =>
      !w.sample &&
      w.exercises.some(
        (e) =>
          e.exerciseId === exerciseId &&
          e.sets.some((s) => s.done && s.kind !== "warmup"),
      ),
  )
    ? regular
    : workouts;
}
export function progression(
  workouts: Workout[],
  target: RoutineExercise,
  increment: number,
) {
  if (latestExerciseWasLimited(workouts, target.exerciseId))
    return {
      mode: "repeat" as const,
      weight: 0,
      label: "Pain-limited last session",
      detail:
        "Automatic load targets are paused for this movement. Its last session was marked injury / pain-limited.",
    };
  const sets = previousSets(
    progressionHistory(workouts, target.exerciseId),
    target.exerciseId,
  );
  if (!sets.length)
    return {
      mode: "baseline" as const,
      weight: 0,
      label: "Find your starting point",
      detail: `Choose a manageable load for ${target.repMin}–${target.repMax} controlled reps.`,
    };
  const sameWeight = sets.every((s) => s.weight === sets[0].weight);
  const ready =
    sameWeight &&
    sets.length >= target.sets &&
    sets.every((s) => s.reps >= target.repMax && s.kind !== "failure") &&
    sets[0].weight > 0;
  if (ready)
    return {
      mode: "increase" as const,
      weight: Math.min(2000, sets[0].weight + increment),
      label: "Ready to go a little heavier",
      detail: `You reached ${target.repMax}+ reps on all ${sets.length} working sets. Try the next load at ${target.repMin} reps; reduce it if form suffers.`,
    };
  return {
    mode: "repeat" as const,
    weight: sets[0].weight,
    label: "Build your reps first",
    detail: `Repeat your load and work toward ${target.repMax} reps on every working set with control. Warm-ups do not count toward progression.`,
  };
}
export function createWorkoutExercise(
  state: AppState,
  exerciseId: string,
  target: NonNullable<WorkoutExercise["target"]> = {
    sets: 3,
    repMin: 8,
    repMax: 12,
    rest: state.settings.defaultRest,
  },
): WorkoutExercise {
  const definition = [...EXERCISES, ...state.customExercises].find(
    (e) => e.id === exerciseId,
  );
  if (definition?.timed && !target.duration)
    target = { ...target, repMin: 1, repMax: 1, rest: 0, duration: 30 };
  if (definition?.tracking === "cardio")
    return {
      exerciseId,
      tracking: "cardio",
      target: {
        ...target,
        sets: target.duration ? target.sets : 1,
        repMin: 1,
        repMax: 1,
        rest: 0,
      },
      notes: "",
      sets: Array.from({ length: target.duration ? target.sets : 1 }, () => ({
        id: uid(),
        weight: 0,
        reps: 0,
        duration: 0,
        distance: 0,
        rpe: null,
        kind: "normal",
        done: false,
        entered: { weight: false, reps: false },
      })),
    };

  const prev = previousSets(
    progressionHistory(state.workouts, exerciseId),
    exerciseId,
  );
  const p = progression(
    state.workouts,
    { exerciseId, ...target, notes: "" },
    progressionIncrement(state, exerciseId),
  );
  return {
    exerciseId,
    target: { ...target },
    notes: "",
    sets: Array.from({ length: target.sets }, (_, i) => ({
      id: uid(),
      weight: scaleSuggestedLoad(
        p.mode === "increase" ? p.weight : (prev[i]?.weight ?? p.weight),
        target.loadPercent ?? 100,
        state.settings.unit,
      ),
      reps: 0,
      rpe: null,
      kind: "normal" as const,
      done: false,
      entered: { weight: false, reps: false },
    })),
  };
}
export function makeDraft(
  state: AppState,
  routineId?: string,
  variationId?: string,
): Draft {
  const r = state.routines.find((x) => x.id === routineId);
  const variation = r?.variations?.find((v) => v.id === variationId);
  return {
    id: uid(),
    ...(variation ? { variationId: variation.id } : {}),
    unit: getWorkoutUnit(state.settings),
    ...(state.settings.activeGymId
      ? { gymId: state.settings.activeGymId }
      : {}),
    name: variation?.name ?? r?.name ?? "Freestyle workout",
    routineId: r?.id ?? null,
    startedAt: new Date().toISOString(),
    notes: "",
    exercises:
      (variation?.exercises ?? r?.exercises)?.map((e) => ({
        ...createWorkoutExercise(state, e.exerciseId, {
          sets: e.sets,
          repMin: e.repMin,
          repMax: e.repMax,
          rest: e.rest,
          ...(e.duration ? { duration: e.duration } : {}),
        }),
        notes: e.notes,
        ...(e.supersetId ? { supersetId: e.supersetId } : {}),
      })) ?? [],
  };
}
export function validateReferences(state: AppState, exerciseIds: string[]) {
  const allIds = [...exerciseIds, ...state.customExercises.map((e) => e.id)];
  const ids = new Set(allIds);
  if (ids.size !== allIds.length) return false;
  if (
    Object.entries(state.settings.exercisePreferences ?? {}).some(
      ([id, preference]) =>
        !ids.has(id) ||
        (preference.alternatives ?? []).some(
          (alternative) => alternative === id || !ids.has(alternative),
        ) ||
        new Set(preference.alternatives).size !==
          (preference.alternatives?.length ?? 0),
    )
  )
    return false;
  if (
    state.historyEdit &&
    (!state.workouts.some((w) => w.id === state.historyEdit!.workoutId) ||
      state.historyEdit.draft.id !== state.historyEdit.workoutId)
  )
    return false;
  if (
    state.programs?.some((p, i) =>
      state.programs!.some(
        (q, j) =>
          i !== j && p.startsOn < programEnd(q) && programEnd(p) > q.startsOn,
      ),
    )
  )
    return false;
  if (
    state.planning?.exceptions.some(
      (e) => !state.routines.some((r) => r.id === e.routineId),
    )
  )
    return false;
  if (state.goals?.some((g) => g.kind === "strength" && !ids.has(g.exerciseId)))
    return false;
  if (
    state.settings.activeGymId &&
    !state.gyms?.some((g) => g.id === state.settings.activeGymId)
  )
    return false;
  if (
    state.programs?.some((p) =>
      p.days.some((d) => {
        const r = state.routines.find((r) => r.id === d.routineId);
        return (
          !r ||
          d.rotation.some(
            (v) => v !== null && !r.variations?.some((x) => x.id === v),
          )
        );
      }),
    )
  )
    return false;
  return [
    ...(state.deletedWorkouts?.flatMap((x) => x.workout.exercises) ?? []),
    ...state.routines.flatMap((r) => [
      ...r.exercises,
      ...(r.variations?.flatMap((v) => v.exercises) ?? []),
    ]),
    ...(state.routineRevisions?.flatMap((revision) => [
      ...revision.routine.exercises,
      ...(revision.routine.variations?.flatMap((v) => v.exercises) ?? []),
    ]) ?? []),
    ...state.workouts.flatMap((w) => w.exercises),
    ...(state.draft?.exercises ?? []),
    ...(state.manualDraft?.exercises ?? []),
    ...(state.historyEdit?.draft.exercises ?? []),
  ].every((e) => ids.has(e.exerciseId));
}
export function demoState(state: AppState): AppState {
  const workouts: Workout[] = [];
  const cardioIds = new Set(
    [...EXERCISES, ...state.customExercises]
      .filter((e) => e.tracking === "cardio")
      .map((e) => e.id),
  );
  const base: Record<string, number> = {
    bench: 50,
    row: 40,
    squat: 65,
    rdl: 55,
    deadlift: 80,
    "leg-press": 100,
    "lat-pull": 40,
    ohp: 25,
    "db-shoulder": 14,
    "incline-db": 18,
    "cable-row": 35,
    "hip-thrust": 60,
  };
  const today = new Date();
  today.setHours(9, 0, 0, 0);
  for (let days = 54; days >= 1; days--) {
    const date = new Date(today);
    date.setDate(date.getDate() - days);
    const r = state.routines.find((r) => r.days.includes(date.getDay()));
    if (!r) continue;
    const week = Math.floor((54 - days) / 7);
    workouts.push({
      id: uid(),
      name: r.name,
      routineId: r.id,
      startedAt: date.toISOString(),
      completedAt: new Date(date.getTime() + 3120000).toISOString(),
      duration: 3120,
      notes: "Sample workout · explore how your training comes together.",
      sample: true,
      exercises: r.exercises.map((e) => ({
        exerciseId: e.exerciseId,
        ...(cardioIds.has(e.exerciseId) ? { tracking: "cardio" as const } : {}),
        notes: "",
        sets: Array.from(
          { length: cardioIds.has(e.exerciseId) ? 1 : e.sets },
          () => ({
            id: uid(),
            weight: cardioIds.has(e.exerciseId)
              ? 0
              : (base[e.exerciseId] ?? 10) + week * 2.5,
            reps: cardioIds.has(e.exerciseId)
              ? 0
              : week % 2
                ? e.repMax
                : e.repMin + 1,
            ...(cardioIds.has(e.exerciseId)
              ? { duration: e.duration ?? 1200, distance: 0 }
              : {}),
            rpe: null,
            kind: "normal" as const,
            done: true,
          }),
        ),
      })),
    });
  }
  return {
    ...state,
    workouts: [...state.workouts.filter((w) => !w.sample), ...workouts],
  };
}
