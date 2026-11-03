import { scaleSuggestedLoad } from "./units";
import {
  type AppState,
  type Draft,
  type TrainingProgram,
  type WorkoutExercise,
  programSchema,
} from "./model";
const ordinal = (date: string) =>
  Date.UTC(
    ...(date
      .split("-")
      .map(Number)
      .map((n, i) => (i === 1 ? n - 1 : n)) as [number, number, number]),
  ) / 86400000;
export const datePlus = (date: string, days: number) =>
  new Date((ordinal(date) + days) * 86400000).toISOString().slice(0, 10);
export const programEnd = (p: TrainingProgram) => {
  const natural = datePlus(p.startsOn, p.weeks.length * 7);
  return p.endsOn && p.endsOn < natural ? p.endsOn : natural;
};
export function programOnDate(state: AppState, date: string) {
  return state.programs?.find(
    (p) => date >= p.startsOn && date < programEnd(p),
  );
}
export function programSession(
  state: AppState,
  date: string,
  routineId: string,
) {
  const p = programOnDate(state, date),
    week = p ? Math.floor((ordinal(date) - ordinal(p.startsOn)) / 7) : 0,
    day = new Date(date + "T12:00:00").getDay(),
    slot = p?.days.find((d) => d.day === day && d.routineId === routineId);
  if (!p || !slot) return;
  return {
    variationId: slot.rotation[week % slot.rotation.length] ?? undefined,
    context: { id: p.id, name: p.name, week: week + 1, ...p.weeks[week] },
  };
}
export function saveProgram(
  state: AppState,
  input: TrainingProgram,
  today: string,
): AppState {
  const p = programSchema.parse(input),
    old = state.programs?.find((x) => x.id === p.id);
  if (p.startsOn < today || (old && old.startsOn < today))
    throw new Error(
      "Start new programs today or later. Stop an active block before planning its replacement.",
    );
  if (!old && (state.programs?.length ?? 0) >= 24)
    throw new Error("Your program library is full.");
  if (
    state.programs?.some(
      (x) =>
        x.id !== p.id &&
        p.startsOn < programEnd(x) &&
        programEnd(p) > x.startsOn,
    )
  )
    throw new Error(
      "Program dates overlap another training block. Choose a later start or stop the active block.",
    );
  for (const d of p.days) {
    const r = state.routines.find((r) => r.id === d.routineId);
    if (
      !r ||
      d.rotation.some(
        (v) => v !== null && !r.variations?.some((x) => x.id === v),
      )
    )
      throw new Error("Choose available routines and variations.");
  }
  return {
    ...state,
    programs: old
      ? state.programs!.map((x) => (x.id === p.id ? p : x))
      : [...(state.programs ?? []), p],
  };
}
export function applyProgramDraft(
  state: AppState,
  draft: Draft,
  originalDate: string,
) {
  if (!draft.routineId) return draft;
  const session = programSession(state, originalDate, draft.routineId);
  if (!session) return draft;
  const { loadPercent, setsPercent } = session.context;
  return {
    ...draft,
    programContext: session.context,
    exercises: draft.exercises.map((e) => {
      if (e.tracking === "cardio") return e;
      const count = Math.max(1, Math.ceil((e.sets.length * setsPercent) / 100));
      return {
        ...e,
        target: e.target
          ? { ...e.target, sets: count, loadPercent }
          : undefined,
        sets: e.sets.slice(0, count).map((s) => ({
          ...s,
          weight: scaleSuggestedLoad(
            s.weight,
            loadPercent,
            e.unit ?? draft.unit ?? state.settings.unit,
          ),
        })),
      };
    }),
  };
}

export function programExercise(
  exercise: import("./model").WorkoutExercise,
  context: NonNullable<Draft["programContext"]>,
  unit: import("./model").WeightUnit = "kg",
) {
  if (
    exercise.tracking === "cardio" ||
    exercise.target?.loadPercent !== undefined
  )
    return exercise;
  const count = Math.max(
    1,
    Math.ceil((exercise.sets.length * context.setsPercent) / 100),
  );
  return {
    ...exercise,
    target: exercise.target
      ? { ...exercise.target, sets: count, loadPercent: context.loadPercent }
      : undefined,
    sets: exercise.sets.slice(0, count).map((s) => ({
      ...s,
      weight: scaleSuggestedLoad(s.weight, context.loadPercent, unit),
    })),
  };
}
