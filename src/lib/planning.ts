import type { AppState, Planning, Routine, Workout } from "./model";
import { localDate, weekStart } from "./training";
import { programOnDate, programSession } from "./programs";

export const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
export const dayDate = (date: string) => new Date(date + "T12:00:00");
export function addDays(date: string, n: number) {
  const d = dayDate(date);
  d.setDate(d.getDate() + n);
  return localDate(d);
}
export const sessionId = (routineId: string, date: string) =>
  `${routineId}@${date}`;
export const shortDate = (date: string) =>
  dayDate(date).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
export function planningFor(state: AppState, now = new Date()): Planning {
  const saved: Planning = state.planning ?? {
    restDays: [0, 1, 2, 3, 4, 5, 6].filter(
      (day) => !state.routines.some((r) => r.days.includes(day)),
    ),
    carryForward: true,
    startsOn: localDate(now),
    exceptions: [],
  };
  // Recognize existing five-day splits without rewriting their saved template.
  // An explicit null opts back into a fixed week.
  const split = state.routines
    .filter((r) => r.days.length)
    .sort((a, b) => Math.min(...a.days) - Math.min(...b.days));
  if (
    saved.rotationStartRoutineId === undefined &&
    split.map((r) => r.name.trim().toLowerCase()).join(",") ===
      "push,pull,legs,upper,lower"
  )
    return { ...saved, rotationStartRoutineId: split[0].id };
  return saved;
}
export type PlannedSession = {
  id: string;
  routineId: string;
  routine: Routine;
  originalDate: string;
  requestedDate: string;
  date: string | null;
  explicit: boolean;
  status: "planned" | "missed" | "skipped" | "completed" | "active" | "waiting";
  workout?: Workout;
  skippedOn?: string;
  removed?: boolean;
  variationId?: string;
  programContext?: NonNullable<AppState["draft"]>["programContext"];
};
export type TrainingPlan = { settings: Planning; sessions: PlannedSession[] };

export const ROTATION_BREAK_DAYS = 4;

export function rotationOrder(routines: Routine[], settings: Planning) {
  if (!settings.rotationStartRoutineId) return [];
  const order = routines
    .map((routine) => ({
      routine,
      day: Math.min(
        ...routine.days.filter((day) => !settings.restDays.includes(day)),
      ),
    }))
    .filter(({ day }) => Number.isFinite(day))
    .sort((a, b) => a.day - b.day)
    .map(({ routine }) => routine);
  const start = order.findIndex(
    (r) => r.id === settings.rotationStartRoutineId,
  );
  return start > 0 ? [...order.slice(start), ...order.slice(0, start)] : order;
}

function projectRotation(
  state: AppState,
  settings: Planning,
  order: Routine[],
  today: string,
  horizon: string,
  add: (routine: Routine, date: string) => void,
) {
  const positions = new Map(order.map((r, index) => [r.id, index]));
  const completed = state.workouts
    .filter(
      (w) =>
        !w.sample &&
        w.routineId &&
        positions.has(w.routineId) &&
        localDate(w.startedAt) <= today,
    )
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  const latestDay = completed.length ? localDate(completed[0].startedAt) : null;
  const activeDay = state.draft ? localDate(state.draft.startedAt) : null;
  // Only completing the expected routine consumes it. Extra sessions and
  // discarded drafts cannot skip a step in the sequence.
  let index = 0;
  let prior: string | undefined;
  for (const w of completed.reverse()) {
    const date = localDate(w.startedAt);
    if (
      settings.restartAfterBreak &&
      prior &&
      addDays(prior, ROTATION_BREAK_DAYS + 1) <= date
    )
      index = 0;
    const pos = positions.get(w.routineId!)!;
    if (!prior || pos === index) {
      index = (pos + 1) % order.length;
      prior = date;
    }
  }
  if (
    settings.restartAfterBreak &&
    prior &&
    addDays(prior, ROTATION_BREAK_DAYS + 1) <= today
  )
    index = 0;
  const exceptionsById = new Map(settings.exceptions.map((e) => [e.id, e]));
  const fixed = settings.exceptions.filter(
    (e) => e.explicit && e.date && e.date >= today,
  );
  const firstDay = settings.startsOn > today ? settings.startsOn : today;

  for (let date = firstDay; date <= horizon; date = addDays(date, 1)) {
    if (programOnDate(state, date) || activeDay === date || latestDay === date)
      continue;

    const routine = order[index];
    const fixedToday = fixed.filter((e) => e.date === date);
    if (fixedToday.length) {
      if (fixedToday.some((e) => e.routineId === routine.id)) {
        index = (index + 1) % order.length;
      }
      continue;
    }
    if (settings.restDays.includes(dayDate(date).getDay())) continue;
    if (
      fixed.some(
        (e) =>
          e.routineId === routine.id &&
          e.originalDate <= date &&
          e.date &&
          e.date > date,
      )
    )
      continue;
    if (exceptionsById.get(sessionId(routine.id, date))?.date === null)
      continue;
    add(routine, date);
    index = (index + 1) % order.length;
  }
}

/** Project unfinished occurrences, without changing a routine or the actual workout dates. */
export function buildPlan(
  state: AppState,
  through?: string,
  now = new Date(),
): TrainingPlan {
  const today = localDate(now),
    settings = planningFor(state, now);
  const visibleEnd = through ?? addDays(today, 28);
  const horizon = addDays(visibleEnd > today ? visibleEnd : today, 56);
  const routines = new Map(state.routines.map((r) => [r.id, r]));
  const exceptions = new Map(settings.exceptions.map((e) => [e.id, e]));
  const rotation = rotationOrder(state.routines, settings);
  const sessions: PlannedSession[] = [];
  const seen = new Set<string>();
  function add(routine: Routine, originalDate: string) {
    const id = sessionId(routine.id, originalDate);
    if (seen.has(id)) return;
    seen.add(id);
    const override = exceptions.get(id),
      program = programSession(state, originalDate, routine.id);
    sessions.push({
      id,
      routineId: routine.id,
      routine,
      originalDate,
      ...(program
        ? { variationId: program.variationId, programContext: program.context }
        : {}),
      requestedDate: override?.date ?? originalDate,
      date: override?.date === null ? null : (override?.date ?? originalDate),
      explicit: override?.explicit ?? false,
      status: override?.date === null ? "skipped" : "planned",
      skippedOn: override?.date === null ? override.previousDate : undefined,
      ...(override?.removed ? { removed: true } : {}),
    });
  }
  for (let date = settings.startsOn; date <= horizon; date = addDays(date, 1)) {
    const day = dayDate(date).getDay();
    const block = programOnDate(state, date);
    for (const r of state.routines)
      if (
        (block
          ? block.days.some(
              (slot) => slot.day === day && slot.routineId === r.id,
            )
          : !rotation.length && r.days.includes(day)) &&
        !settings.restDays.includes(day)
      )
        add(r, date);
  }
  // Exceptions remain stable when the repeating template changes or when a session moves across weeks.
  for (const e of settings.exceptions) {
    const r = routines.get(e.routineId);
    if (r) add(r, e.originalDate);
  }
  if (rotation.length) {
    // A projected day can disappear when the rotation advances. Keep links from
    // saved workouts and the active draft so those occurrences still resolve.
    for (const record of [
      ...state.workouts.filter((w) => !w.sample),
      state.draft,
    ]) {
      if (!record?.routineId || !record.plannedSessionId) continue;
      const date = record.plannedSessionId.slice(-10);
      const routine = routines.get(record.routineId);
      if (
        routine &&
        /^\d{4}-\d{2}-\d{2}$/.test(date) &&
        record.plannedSessionId === sessionId(routine.id, date)
      )
        add(routine, date);
    }
    projectRotation(state, settings, rotation, today, horizon, add);
  }
  sessions.sort(
    (a, b) =>
      a.requestedDate.localeCompare(b.requestedDate) ||
      a.id.localeCompare(b.id),
  );
  const byId = new Map(sessions.map((s) => [s.id, s]));
  const workouts = state.workouts
    .filter((w) => !w.sample)
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  for (const w of [
    ...workouts.filter((w) => w.plannedSessionId),
    ...workouts.filter((w) => !w.plannedSessionId),
  ]) {
    const date = localDate(w.startedAt);
    // Explicit links are matched first; an unlinked workout can satisfy one earlier occurrence only.
    const linked = w.plannedSessionId
      ? byId.get(w.plannedSessionId)
      : undefined;
    const s =
      linked ??
      (!w.plannedSessionId && w.entryMode !== "manual"
        ? sessions.find(
            (s) =>
              s.routineId === w.routineId &&
              s.status === "planned" &&
              s.requestedDate <= date,
          )
        : undefined);
    if (s && s.status !== "completed") {
      s.status = "completed";
      s.date = date;
      s.workout = w;
    }
  }
  const draft = state.draft;
  if (draft) {
    const linked = draft.plannedSessionId
      ? byId.get(draft.plannedSessionId)
      : undefined;
    const s =
      linked ??
      (!draft.plannedSessionId
        ? sessions.find(
            (s) =>
              s.routineId === draft.routineId &&
              s.status === "planned" &&
              s.requestedDate <= localDate(draft.startedAt),
          )
        : undefined);
    if (s && s.status === "planned") {
      s.status = "active";
      s.date = localDate(draft.startedAt);
    }
  }
  const queue: PlannedSession[] = [];
  for (const s of sessions) {
    if (s.status !== "planned" || s.requestedDate >= today) continue;
    if (settings.carryForward && (!rotation.length || s.programContext)) {
      s.date = null;
      s.status = "waiting";
      queue.push(s);
    } else {
      s.date = s.requestedDate;
      s.status = "missed";
    }
  }
  const pendingByDay = new Map<string, PlannedSession[]>();
  for (const s of sessions) {
    if (s.status !== "planned" || s.requestedDate < today) continue;
    const list = pendingByDay.get(s.requestedDate) ?? [];
    list.push(s);
    pendingByDay.set(s.requestedDate, list);
    s.date = null;
    s.status = "waiting";
  }
  for (let date = today; date <= horizon; date = addDays(date, 1)) {
    const incoming = pendingByDay.get(date) ?? [];
    const fixed = incoming.filter((s) => s.explicit);
    const regular = incoming.filter((s) => !s.explicit);
    queue.push(...regular);
    for (const s of fixed) {
      s.date = date;
      s.status = "planned";
    }
    const occupied = sessions.some(
      (s) =>
        (s.status === "active" || s.status === "completed") && s.date === date,
    );
    if (
      !settings.restDays.includes(dayDate(date).getDay()) &&
      !fixed.length &&
      !occupied &&
      queue.length
    ) {
      const s = queue.shift()!;
      s.date = date;
      s.status = "planned";
    }
  }
  return { settings, sessions };
}

export function nextPlannedSession(state: AppState, now = new Date()) {
  const plan = buildPlan(state, undefined, now),
    today = localDate(now);
  return plan.sessions
    .filter((s) => s.status === "planned" && s.date && s.date >= today)
    .sort(
      (a, b) =>
        a.date!.localeCompare(b.date!) ||
        a.originalDate.localeCompare(b.originalDate),
    )[0];
}
export function changeSession(
  state: AppState,
  session: PlannedSession,
  date: string | null,
): AppState {
  const settings = planningFor(state);
  if (session.status === "completed" || session.status === "active")
    return state;
  return {
    ...state,
    planning: {
      ...settings,
      exceptions: [
        ...settings.exceptions.filter((e) => e.id !== session.id),
        {
          id: session.id,
          routineId: session.routineId,
          originalDate: session.originalDate,
          date,
          explicit: date !== null,
          ...(date === null
            ? {
                previousDate: session.date ?? session.requestedDate,
                previousExplicit: session.explicit,
              }
            : {}),
        },
      ],
    },
  };
}
export function resetSession(state: AppState, id: string): AppState {
  const planning = planningFor(state),
    exception = planning.exceptions.find((e) => e.id === id);
  if (exception?.date === null && exception.previousDate) {
    return {
      ...state,
      planning: {
        ...planning,
        exceptions: planning.exceptions.map((e) =>
          e.id === id
            ? {
                id: e.id,
                routineId: e.routineId,
                originalDate: e.originalDate,
                date: e.previousExplicit ? e.previousDate! : e.originalDate,
                explicit: e.previousExplicit ?? false,
              }
            : e,
        ),
      },
    };
  }
  let exceptions = planning.exceptions.filter((e) => e.id !== id);
  if (exception) {
    const routine = state.routines.find((r) => r.id === exception.routineId);
    const day = dayDate(exception.originalDate).getDay();
    const recurring =
      exception.originalDate >= planning.startsOn &&
      routine?.days.includes(day) &&
      !planning.restDays.includes(day);
    if (!recurring)
      exceptions = [
        ...exceptions,
        {
          ...exception,
          date: exception.originalDate,
          explicit: exception.originalDate >= localDate(),
        },
      ];
  }
  return { ...state, planning: { ...planning, exceptions } };
}

/** Retain a cancellation marker so a repeating occurrence is not regenerated. */
export function removeSession(
  state: AppState,
  session: PlannedSession,
  now = new Date(),
): AppState {
  const current =
    buildPlan(state, undefined, now).sessions.find(
      (s) => s.id === session.id,
    ) ?? session;
  if (current.status === "completed" || current.status === "active")
    return state;
  const next = changeSession(state, current, null);
  return {
    ...next,
    planning: {
      ...next.planning!,
      exceptions: next.planning!.exceptions.map((e) =>
        e.id === session.id
          ? {
              ...e,
              removed: true,
              previousDate:
                current.skippedOn ?? current.date ?? current.requestedDate,
              previousExplicit:
                current.status === "skipped"
                  ? (planningFor(state).exceptions.find(
                      (e) => e.id === current.id,
                    )?.previousExplicit ?? false)
                  : current.explicit,
            }
          : e,
      ),
    },
  };
}

/** Reserve this date for a routine; replacements cancel unstarted occurrences only. */
export function assignDay(
  state: AppState,
  date: string,
  routineId: string,
  replace = false,
  now = new Date(),
): AppState {
  if (date < localDate(now))
    throw new Error("Choose today or a future date to plan a workout.");
  const routine = state.routines.find((r) => r.id === routineId);
  if (!routine) throw new Error("Choose an existing routine.");
  const plan = buildPlan(state, date, now),
    id = sessionId(routineId, date);
  const existing = plan.sessions.find((s) => s.id === id);
  if (
    existing &&
    (existing.status === "completed" || existing.status === "active")
  )
    throw new Error(
      "This occurrence is already completed or in progress. You can start another session from Workout.",
    );
  if (
    replace &&
    plan.sessions.some((s) => s.date === date && s.status === "active")
  )
    throw new Error(
      "Finish or discard the workout in progress before replacing this day's plan.",
    );
  let next = state;
  if (replace)
    for (const session of plan.sessions) {
      if (
        session.id !== id &&
        (session.date === date ||
          (session.status === "skipped" &&
            (session.skippedOn ?? session.originalDate) === date)) &&
        session.status !== "completed" &&
        session.status !== "active" &&
        !session.removed
      )
        next = removeSession(next, session, now);
    }
  return changeSession(
    next,
    existing ?? {
      id,
      routineId,
      routine,
      originalDate: date,
      requestedDate: date,
      date,
      explicit: true,
      status: "planned",
    },
    date,
  );
}

/** Freeze outstanding past occurrences before changing the repeating template from today onward. */
export function applyWeeklyPlan(
  state: AppState,
  routines: Routine[],
  restDays: number[],
  carryForward: boolean,
  now = new Date(),
  rotationStartRoutineId = planningFor(state, now).rotationStartRoutineId ??
    null,
  restartAfterBreak = state.planning?.restartAfterBreak ?? false,
): AppState {
  const today = localDate(now),
    old = buildPlan(state, undefined, now);
  const ids = new Set(routines.map((r) => r.id));
  const exceptions = old.settings.exceptions.filter((e) =>
    ids.has(e.routineId),
  );
  const known = new Set(exceptions.map((e) => e.id));
  for (const s of old.sessions) {
    if (
      !ids.has(s.routineId) ||
      known.has(s.id) ||
      s.status === "completed" ||
      s.status === "skipped"
    )
      continue;
    if (s.originalDate < today || s.status === "active") {
      exceptions.push({
        id: s.id,
        routineId: s.routineId,
        originalDate: s.originalDate,
        date: s.requestedDate,
        explicit: false,
      });
      known.add(s.id);
    }
  }
  return {
    ...state,
    routines: routines.map((r) => ({
      ...r,
      days: r.days.filter((d) => !restDays.includes(d)),
    })),
    planning: {
      restDays: [...new Set(restDays)],
      carryForward,
      ...(rotationStartRoutineId && ids.has(rotationStartRoutineId)
        ? { rotationStartRoutineId, restartAfterBreak }
        : { rotationStartRoutineId: null }),
      startsOn: today,
      exceptions,
    },
  };
}

export function weeklyRange(offset = 0, now = new Date()) {
  const start = weekStart(now);
  start.setDate(start.getDate() + offset * 7);
  const from = localDate(start);
  return {
    from,
    to: addDays(from, 6),
    dates: Array.from({ length: 7 }, (_, i) => addDays(from, i)),
  };
}
