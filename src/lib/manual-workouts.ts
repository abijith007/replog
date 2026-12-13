import {
  type AppState,
  type ManualDraft,
  type Workout,
  type WorkoutExercise,
  manualDraftSchema,
  workoutSchema,
  uid,
} from "./model";
import { EXERCISES } from "./exercises";
import { localDate, previousSets } from "./training";
import { getWorkoutUnit } from "./units";
import { buildPlan } from "./planning";

export function manualEnd(
  draft: Pick<ManualDraft, "performedOn" | "finishedAt">,
) {
  const date = new Date(`${draft.performedOn}T${draft.finishedAt}:00`);
  if (
    !Number.isFinite(date.getTime()) ||
    localDate(date) !== draft.performedOn ||
    date.getHours() !== Number(draft.finishedAt.slice(0, 2)) ||
    date.getMinutes() !== Number(draft.finishedAt.slice(3))
  )
    throw new Error("Choose a valid local date and time.");
  return date;
}
export function manualExercise(
  state: AppState,
  exerciseId: string,
  date: string,
  target?: WorkoutExercise["target"],
): WorkoutExercise {
  const definition = [...EXERCISES, ...state.customExercises].find(
    (e) => e.id === exerciseId,
  );
  if (definition?.timed && !target?.duration)
    target = {
      sets: 3,
      ...target,
      repMin: 1,
      repMax: 1,
      rest: 0,
      duration: 30,
    };
  if (
    [...EXERCISES, ...state.customExercises].find((e) => e.id === exerciseId)
      ?.tracking === "cardio"
  )
    return {
      exerciseId,
      tracking: "cardio",
      notes: "",
      target: {
        sets: 1,
        repMin: 1,
        repMax: 1,
        rest: 0,
        ...(target?.duration ? { duration: target.duration } : {}),
      },
      sets: Array.from({ length: target?.duration ? target.sets : 1 }, () => ({
        id: uid(),
        weight: 0,
        reps: 0,
        duration: 0,
        distance: 0,
        rpe: null,
        kind: "normal",
        done: false,
      })),
    };
  const history = state.workouts.filter((w) => localDate(w.startedAt) <= date);
  const previous = previousSets(history, exerciseId);
  return {
    exerciseId,
    notes: "",
    ...(target ? { target: { ...target } } : {}),
    sets: Array.from({ length: target?.sets ?? 3 }, (_, i) => ({
      id: uid(),
      weight: previous[i]?.weight ?? previous[0]?.weight ?? 0,
      reps: 0,
      rpe: null,
      kind: "normal" as const,
      done: false,
    })),
  };
}
function clockTime(date: Date) {
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

// Older clients saved the default form as soon as the logger opened.
export function hasManualEntry(
  draft: AppState["manualDraft"],
): draft is ManualDraft {
  if (!draft) return false;
  const opened = new Date(draft.startedAt);
  return Boolean(
    draft.exercises.length ||
    draft.routineId ||
    draft.plannedSessionId ||
    draft.injury ||
    draft.notes.trim() ||
    draft.durationMinutes != null ||
    (draft.name.trim() && draft.name.trim() !== "Workout") ||
    draft.performedOn !== localDate(opened) ||
    draft.finishedAt !== clockTime(opened),
  );
}

export function createManualDraft(
  state: AppState,
  options: {
    routineId?: string;
    variationId?: string;
    date?: string;
    plannedSessionId?: string;
  } = {},
  now = new Date(),
): ManualDraft {
  const routine = state.routines.find((r) => r.id === options.routineId);
  const variation = routine?.variations?.find(
    (v) => v.id === options.variationId,
  );
  const date = options.date ?? localDate(now);
  return {
    id: uid(),
    ...(variation ? { variationId: variation.id } : {}),
    name: variation?.name ?? routine?.name ?? "Workout",
    routineId: routine?.id ?? null,
    unit: getWorkoutUnit(state.settings),
    ...(state.settings.activeGymId
      ? { gymId: state.settings.activeGymId }
      : {}),
    startedAt: now.toISOString(),
    notes: "",
    performedOn: date,
    finishedAt: date === localDate(now) ? clockTime(now) : "18:00",
    durationMinutes: null,
    ...(options.plannedSessionId
      ? { plannedSessionId: options.plannedSessionId }
      : {}),
    exercises:
      (variation?.exercises ?? routine?.exercises)?.map((e) => ({
        ...manualExercise(state, e.exerciseId, date, {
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
export function swapManualExercise(
  state: AppState,
  draft: ManualDraft,
  index: number,
  exerciseId: string,
): ManualDraft {
  const source = draft.exercises[index];
  if (!source || source.exerciseId === exerciseId) return draft;
  if (draft.exercises.some((e) => e.exerciseId === exerciseId))
    throw new Error("That exercise is already in this entry.");
  if (
    ![...EXERCISES, ...state.customExercises].some((e) => e.id === exerciseId)
  )
    throw new Error("Choose an exercise from the library.");
  const replacement = {
    ...manualExercise(state, exerciseId, draft.performedOn, {
      ...(source.target ?? {
        repMin: 8,
        repMax: 12,
        rest: state.settings.defaultRest,
      }),
      sets: source.sets.length,
    }),
    ...(source.unit ? { unit: source.unit } : {}),
    ...(source.supersetId ? { supersetId: source.supersetId } : {}),
  };
  return {
    ...draft,
    exercises: draft.exercises.map((e, i) => (i === index ? replacement : e)),
  };
}
export function finalizeManualWorkout(
  state: AppState,
  input: ManualDraft,
  now = new Date(),
): Workout {
  if (!input.name.trim())
    throw new Error("Give your workout a name before saving.");
  const draft = manualDraftSchema.parse(input);
  const end = manualEnd(draft);
  if (end.getTime() > now.getTime())
    throw new Error("Choose a date and finish time in the past.");
  if (draft.performedOn < "2000-01-01")
    throw new Error("Choose a workout date from 2000 onward.");
  if (!draft.exercises.length)
    throw new Error("Add at least one exercise to log your workout.");
  if (
    draft.exercises.some((e) =>
      e.sets.some((s) =>
        e.tracking === "cardio" ? (s.duration ?? 0) <= 0 : s.reps < 1,
      ),
    )
  )
    throw new Error(
      "Enter reps for each strength set and a time for each cardio interval, or remove unused rows.",
    );
  if (state.workouts.some((w) => w.id === draft.id))
    throw new Error("This workout has already been saved.");
  const duration = (draft.durationMinutes ?? 0) * 60;
  const start = new Date(end.getTime() - duration * 1000);
  const actualDate = localDate(start);
  const plan = buildPlan(state, undefined, now);
  const eligible = plan.sessions.filter(
    (s) =>
      s.routineId === draft.routineId &&
      !["completed", "active", "skipped"].includes(s.status) &&
      s.originalDate <= actualDate &&
      s.requestedDate <= actualDate,
  );
  const linked = draft.plannedSessionId
    ? eligible.find((s) => s.id === draft.plannedSessionId)
    : (eligible.find((s) => s.originalDate === actualDate) ?? eligible[0]);
  return workoutSchema.parse({
    id: draft.id,
    injury: draft.injury,
    name: draft.name,
    routineId: draft.routineId,
    ...(draft.gymId ? { gymId: draft.gymId } : {}),
    ...(draft.programContext ? { programContext: draft.programContext } : {}),
    ...(draft.variationId ? { variationId: draft.variationId } : {}),
    unit: draft.unit,
    ...(linked ? { plannedSessionId: linked.id } : {}),
    startedAt: start.toISOString(),
    completedAt: end.toISOString(),
    duration,
    entryMode: "manual",
    durationRecorded: draft.durationMinutes !== null,
    notes: draft.notes,
    exercises: draft.exercises.map((e) => ({
      ...e,
      sets: e.sets.map((s) => ({ ...s, done: true })),
    })),
  });
}
