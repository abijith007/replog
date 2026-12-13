"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Dumbbell,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Trash2,
} from "lucide-react";
import type { AppState, Routine, Workout } from "@/lib/model";
import { localDate } from "@/lib/training";
import {
  addDays,
  applyWeeklyPlan,
  buildPlan,
  changeSession,
  removeSession,
  assignDay,
  DAY_NAMES,
  dayDate,
  planningFor,
  resetSession,
  ROTATION_BREAK_DAYS,
  shortDate,
  weeklyRange,
  type PlannedSession,
} from "@/lib/planning";
import { Modal } from "./ui";
import { useViewState } from "./view-memory";

type Update = (fn: (s: AppState) => AppState) => void;
export function TrainingCalendar({
  state,
  day,
  onEdit,
  now = new Date(),
  compact = false,
  vertical = false,
}: {
  state: AppState;
  now?: Date;
  day: (date: string) => void;
  onEdit: () => void;
  compact?: boolean;
  vertical?: boolean;
}) {
  const [offset, setOffset] = useViewState("home-week", 0);
  const range = weeklyRange(offset, now);
  const plan = useMemo(
    () => buildPlan(state, range.to, now),
    [state, range.to, now],
  );
  const today = localDate(now);
  const weekGrid = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const grid = weekGrid.current;
    if (!grid) return;
    function showToday() {
      if (!grid) return;
      const current = grid.querySelector<HTMLElement>('[aria-current="date"]');
      const bounds = grid.getBoundingClientRect();
      const card = current?.getBoundingClientRect();
      grid.scrollTo({
        left: card
          ? grid.scrollLeft +
            card.left -
            bounds.left -
            grid.clientLeft -
            (grid.clientWidth - card.width) / 2
          : 0,
        behavior: "instant",
      });
    }
    showToday();
    let width = grid.clientWidth;
    const observer = new ResizeObserver(() => {
      if (grid.clientWidth === width) return;
      width = grid.clientWidth;
      showToday();
    });
    observer.observe(grid);
    return () => observer.disconnect();
  }, [range.from, today]);
  return (
    <section
      className={`card week-card training-calendar${compact && !vertical ? " training-calendar-compact" : ""}${vertical ? " training-calendar-vertical" : ""}`}
    >
      <div className="card-heading calendar-heading">
        <div className="inline-title">
          <h3>
            {offset === 0
              ? "This week"
              : offset === 1
                ? "Next week"
                : offset === -1
                  ? "Last week"
                  : compact && !vertical
                    ? "Week"
                    : "Training calendar"}
          </h3>
          <span>
            {shortDate(range.from)} — {shortDate(range.to)}
            {vertical &&
              (plan.settings.rotationStartRoutineId
                ? " · Rotation"
                : " · Fixed week")}
          </span>
        </div>
        <div className="calendar-controls">
          <button
            className="icon-btn"
            aria-label="Previous training week"
            disabled={offset <= -52}
            onClick={() => setOffset(offset - 1)}
          >
            <ChevronLeft size={17} />
          </button>
          {offset !== 0 && (
            <button className="text-btn" onClick={() => setOffset(0)}>
              Today
            </button>
          )}
          <button
            className="icon-btn"
            aria-label="Next training week"
            disabled={offset >= 52}
            onClick={() => setOffset(offset + 1)}
          >
            <ChevronRight size={17} />
          </button>
          <button className="btn secondary edit-week" onClick={onEdit}>
            <Pencil size={13} />
            {compact ? "Edit plan" : "Edit weekly plan"}
          </button>
        </div>
      </div>
      <div className="week-grid" ref={weekGrid}>
        {range.dates.map((date) => {
          const done = state.workouts.filter(
              (w) => localDate(w.startedAt) === date,
            ),
            scheduled = plan.sessions.filter(
              (s) =>
                s.date === date &&
                s.status !== "completed" &&
                s.status !== "skipped",
            ),
            outgoing = plan.sessions.filter(
              (s) =>
                s.originalDate === date &&
                s.date !== date &&
                s.status !== "skipped" &&
                !s.removed,
            ),
            skipped = plan.sessions.filter(
              (s) =>
                (s.skippedOn ?? s.originalDate) === date &&
                s.status === "skipped" &&
                !s.removed,
            );
          const s = scheduled[0],
            moved = outgoing[0],
            isRest = plan.settings.restDays.includes(dayDate(date).getDay());
          const template =
            date < plan.settings.startsOn
              ? state.routines.find(
                  (r) =>
                    r.days.includes(dayDate(date).getDay()) &&
                    !isRest &&
                    !plan.sessions.some(
                      (s) =>
                        s.routineId === r.id &&
                        s.originalDate === date &&
                        s.removed,
                    ),
                )
              : undefined;
          const name =
            done[0]?.name ??
            s?.routine.variations?.find((v) => v.id === s.variationId)?.name ??
            s?.routine.name ??
            moved?.routine.name ??
            skipped[0]?.routine.name ??
            template?.name ??
            (isRest ? "Rest day" : "Open day");
          let caption = isRest ? "Preferred rest day" : "Rest or add a workout";
          if (template) caption = "Weekly template";
          if (skipped.length) caption = "Skipped · tap to undo";
          if (moved)
            caption = moved.date
              ? `${moved.status === "completed" ? "Done" : "Moved"} → ${shortDate(moved.date)}`
              : "Waiting for a training day";
          if (s)
            caption =
              s.status === "active"
                ? "In progress"
                : s.status === "missed"
                  ? "Not logged · tap to move"
                  : s.date !== s.originalDate
                    ? `From ${shortDate(s.originalDate)}`
                    : `${s.routine.exercises.length} exercises planned`;
          if (s?.programContext && !done.length)
            caption = `Week ${s.programContext.week} · ${s.programContext.label}`;
          if (done.length)
            caption = `${done.length > 1 ? `${done.length} workouts complete` : done[0].injury?.cutShort ? "Cut short" : "Complete"}${scheduled.length ? ` · ${s.routine.name}${scheduled.length > 1 ? ` +${scheduled.length - 1}` : ""} planned` : ""}`;
          return (
            <button
              key={date}
              title={dayDate(date).toLocaleDateString(undefined, {
                weekday: "long",
                month: "long",
                day: "numeric",
                year: "numeric",
              })}
              aria-current={date === today ? "date" : undefined}
              aria-label={
                compact && !vertical
                  ? `${dayDate(date).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}: ${name}. ${caption}. ${dayDate(date).toLocaleDateString(undefined, { weekday: "short" })} ${dayDate(date).getDate()}`
                  : undefined
              }
              className={`week-day ${date === today ? "today" : ""} ${done.length ? "done" : ""} ${moved && !s && !done.length ? "moved-day" : ""}`}
              onClick={() => day(date)}
            >
              <span className="week-label">
                {dayDate(date).toLocaleDateString(undefined, {
                  weekday: "short",
                })}{" "}
                <b>{dayDate(date).getDate()}</b>
              </span>
              {compact && !vertical ? (
                <span
                  className={`home-day-status ${done.length ? "complete" : s?.status === "active" ? "active" : s || template ? "planned" : "rest"}`}
                  aria-hidden="true"
                >
                  {done.length ? <Check size={12} /> : <i />}
                </span>
              ) : (
                <>
                  <strong>
                    {done.length > 0 && <Check size={14} aria-hidden="true" />}
                    {name}
                  </strong>
                  <small>{caption}</small>
                  {!vertical && date === today && (
                    <span className="today-tag">TODAY</span>
                  )}
                </>
              )}
            </button>
          );
        })}
      </div>
      {!compact && (
        <details className="calendar-policy">
          <summary>Scheduling rules</summary>
          <div className="calendar-explainer">
            <span>
              <Coffee size={13} />
              {plan.settings.restDays.length
                ? `Rest: ${[...plan.settings.restDays]
                    .sort((a, b) => a - b)
                    .map((d) => DAY_NAMES[d].slice(0, 3))
                    .join(" & ")}`
                : "No fixed rest days"}
            </span>
            <span>
              <ArrowRight size={13} />
              {plan.settings.rotationStartRoutineId
                ? plan.settings.restartAfterBreak
                  ? `Routine rotation restarts after ${ROTATION_BREAK_DAYS} full days without a rotation workout`
                  : "Rest days keep your place in the rotation"
                : plan.settings.carryForward
                  ? "Missed sessions move to the next available training day"
                  : "Catch-up is manual"}
            </span>
          </div>
        </details>
      )}
      {compact && (
        <p className="home-week-key">
          <span>
            <i className="complete" />
            Done
          </span>
          <span>
            <i className="planned" />
            Planned
          </span>
          <span>
            <i />
            Open / rest
          </span>
        </p>
      )}
    </section>
  );
}

export function WeeklyPlanEditor({
  state,
  onSave,
  onClose,
}: {
  state: AppState;
  onSave: (s: AppState) => void;
  onClose: () => void;
}) {
  const settings = planningFor(state);
  const [rests, setRests] = useState(settings.restDays),
    [carry, setCarry] = useState(settings.carryForward);
  const [rotationStart, setRotationStart] = useState(
    settings.rotationStartRoutineId ?? "",
  );
  const [restartAfterBreak, setRestartAfterBreak] = useState(
    settings.restartAfterBreak ?? false,
  );
  const [rotating, setRotating] = useState(
    Boolean(settings.rotationStartRoutineId),
  );
  const orderId = useId();
  const [assignments, setAssignments] = useState<Record<number, string[]>>(() =>
    Object.fromEntries(
      [0, 1, 2, 3, 4, 5, 6].map((day) => [
        day,
        state.routines.filter((r) => r.days.includes(day)).map((r) => r.id),
      ]),
    ),
  );
  const [error, setError] = useState("");
  const routines = state.routines.map((r) => ({
    ...r,
    days: DAY_NAMES.flatMap((_, day) =>
      !rests.includes(day) && assignments[day]?.includes(r.id) ? [day] : [],
    ),
  }));
  const rotationRoutines = routines
    .filter((routine) => routine.days.length > 0)
    .sort((a, b) => a.days[0] - b.days[0]);
  const restartRoutine = rotating
    ? (rotationRoutines.find((r) => r.id === rotationStart) ??
      rotationRoutines[0])
    : undefined;
  const upcoming = restartRoutine
    ? buildPlan({
        ...state,
        routines,
        planning: {
          ...settings,
          restDays: rests,
          startsOn: localDate(),
          rotationStartRoutineId: restartRoutine.id,
          restartAfterBreak,
        },
      })
        .sessions.filter(
          (session) => session.status === "planned" && session.date,
        )
        .sort((a, b) => a.date!.localeCompare(b.date!))
        .slice(0, 5)
    : [];
  function setRest(day: number, on: boolean) {
    setRests(
      on
        ? [...rests.filter((x) => x !== day), day]
        : rests.filter((x) => x !== day),
    );
    if (on) setAssignments({ ...assignments, [day]: [] });
  }
  function arrange(restDays: number[]) {
    const available = [0, 1, 2, 3, 4, 5, 6].filter(
      (d) => !restDays.includes(d),
    );
    const next: Record<number, string[]> = Object.fromEntries(
      [0, 1, 2, 3, 4, 5, 6].map((d) => [d, []]),
    );
    state.routines.forEach((r, i) => {
      if (i < available.length) next[available[i]] = [r.id];
    });
    setAssignments(next);
  }
  return (
    <Modal
      title="Your weekly training plan"
      className="weekly-plan-dialog"
      onClose={onClose}
      wide
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (rotating && !restartRoutine) {
            setError("Assign a routine to a training day to use rotation.");
            return;
          }
          onSave(
            applyWeeklyPlan(
              state,
              routines,
              rests,
              carry,
              undefined,
              restartRoutine?.id ?? null,
              restartAfterBreak,
            ),
          );
        }}
      >
        <div
          className="weekly-plan-modes"
          role="group"
          aria-label="Workout order"
        >
          <button
            type="button"
            aria-pressed={!rotating}
            onClick={() => {
              setRotating(false);
              setError("");
            }}
          >
            Fixed week
          </button>
          <button
            type="button"
            aria-pressed={rotating}
            onClick={() => {
              setRotating(true);
              setError("");
            }}
          >
            Rotation
          </button>
        </div>
        {rotating && (
          <>
            {restartRoutine ? (
              <div className="rotation-plan-setting">
                <label htmlFor={orderId}>Start with</label>
                <select
                  id={orderId}
                  aria-describedby={`${orderId}-note`}
                  value={restartRoutine.id}
                  onChange={(event) => setRotationStart(event.target.value)}
                >
                  {rotationRoutines.map((routine) => (
                    <option key={routine.id} value={routine.id}>
                      {routine.name}
                    </option>
                  ))}
                </select>
                <label id={`${orderId}-note`}>
                  <input
                    type="checkbox"
                    checked={restartAfterBreak}
                    onChange={(e) => setRestartAfterBreak(e.target.checked)}
                  />{" "}
                  Restart after {ROTATION_BREAK_DAYS} full days off
                </label>
              </div>
            ) : (
              <p className="fineprint">
                Assign a routine to a training day to use rotation.
              </p>
            )}
            {upcoming.length > 0 && (
              <ol className="rotation-upcoming" aria-label="Upcoming workouts">
                {upcoming.map((session, index) => (
                  <li key={session.id}>
                    <span>{index === 0 ? "Next" : index + 1}</span>
                    <strong>{session.routine.name}</strong>
                  </li>
                ))}
              </ol>
            )}
          </>
        )}
        <details className="weekly-plan-days" open={!rotating}>
          <summary>Training days &amp; routine order</summary>
          <div className="planning-preset">
            <button
              type="button"
              className="btn secondary"
              onClick={() => {
                setRests([1, 4]);
                arrange([1, 4]);
              }}
            >
              Rest Monday & Thursday
            </button>
            <button
              type="button"
              className="text-btn"
              onClick={() => arrange(rests)}
            >
              Arrange routines on training days
            </button>
          </div>
          <div className="weekly-editor">
            {[0, 1, 2, 3, 4, 5, 6].map((day) => (
              <div
                className={
                  "weekly-editor-row " + (rests.includes(day) ? "rest" : "")
                }
                key={day}
              >
                <div className="weekly-day-name">
                  <strong>{DAY_NAMES[day]}</strong>
                  <label>
                    <input
                      type="checkbox"
                      aria-label={`${DAY_NAMES[day]} is a rest day`}
                      checked={rests.includes(day)}
                      onChange={(e) => setRest(day, e.target.checked)}
                    />
                    Rest day
                  </label>
                </div>
                {rests.includes(day) ? (
                  <span className="weekly-rest-label">
                    <Coffee size={17} />
                    Reserved for recovery
                  </span>
                ) : (
                  <div className="weekly-assignment">
                    <select
                      aria-label={`${DAY_NAMES[day]} routine`}
                      value={
                        assignments[day]?.length === 1
                          ? assignments[day][0]
                          : ""
                      }
                      onChange={(e) =>
                        setAssignments({
                          ...assignments,
                          [day]: e.target.value ? [e.target.value] : [],
                        })
                      }
                    >
                      <option value="">
                        {assignments[day]?.length > 1
                          ? `${assignments[day].length} routines assigned`
                          : "Open day · no fixed workout"}
                      </option>
                      {state.routines.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                    {assignments[day]?.length > 1 && (
                      <small>
                        {assignments[day]
                          .map(
                            (id) =>
                              state.routines.find((r) => r.id === id)?.name,
                          )
                          .join(", ")}{" "}
                        · catch-up uses one session per day
                      </small>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </details>
        {!rotating && (
          <>
            <label className="planning-toggle">
              <input
                type="checkbox"
                checked={carry}
                onChange={(e) => setCarry(e.target.checked)}
              />
              <span>
                <strong>Automatically carry missed workouts forward</strong>
                <small>
                  Keeps your order and rest days, with one session per available
                  day.
                </small>
              </span>
            </label>
            <div className="planning-help">
              Changes apply from today. Earlier unfinished sessions stay queued.
            </div>
          </>
        )}
        {error && <p className="form-error">{error}</p>}
        <div className="modal-actions">
          <button className="btn secondary" type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary">
            <Check size={16} />
            Save weekly plan
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function TrainingDay({
  state,
  date,
  onClose,
  onChange,
  onStart,
  onLog,
  onDetail,
  onEdit,
}: {
  state: AppState;
  date: string;
  onClose: () => void;
  onChange: Update;
  onStart: (id?: string, sessionId?: string) => void;
  onLog: (routineId?: string, date?: string, sessionId?: string) => void;
  onDetail: (w: Workout) => void;
  onEdit: () => void;
}) {
  const plan = buildPlan(state, date),
    today = localDate();
  const [moving, setMoving] = useState<string | null>(null),
    [target, setTarget] = useState(addDays(date < today ? today : date, 1)),
    [selected, setSelected] = useState(""),
    [notice, setNotice] = useState(""),
    [undoId, setUndoId] = useState<string | null>(null),
    [undoPrevious, setUndoPrevious] = useState<
      NonNullable<AppState["planning"]>["exceptions"][number] | undefined
    >(),
    [error, setError] = useState("");
  const done = state.workouts.filter((w) => localDate(w.startedAt) === date);
  const sessions = plan.sessions.filter(
    (s) =>
      (s.date === date && s.status !== "completed") ||
      (s.originalDate === date && s.status !== "skipped") ||
      (s.status === "skipped" && (s.skippedOn ?? s.originalDate) === date),
  );
  const unique = [...new Map(sessions.map((s) => [s.id, s])).values()].filter(
    (s) => s.status !== "completed" || s.date !== date,
  );
  const inactive = unique.filter((s) => s.status === "skipped");
  const visible = unique.filter((s) => s.status !== "skipped");
  const isRest = plan.settings.restDays.includes(dayDate(date).getDay());
  function move(s: PlannedSession) {
    if (target < today) {
      setError("Choose today or a future date.");
      return;
    }
    onChange((current) => changeSession(current, s, target));
    setMoving(null);
    setError("");
  }
  function remove(s: PlannedSession) {
    setUndoPrevious(
      plan.settings.exceptions.find((entry) => entry.id === s.id),
    );
    onChange((current) => removeSession(current, s));
    setNotice(`${s.routine.name} removed from the calendar.`);
    setUndoId(s.id);
    setError("");
  }
  return (
    <Modal
      title={shortDate(date)}
      subtitle={
        isRest
          ? "Your preferred rest day. You can still choose to train."
          : "Adjust this date without changing your usual weekly plan."
      }
      onClose={onClose}
      wide
    >
      <div className="day-plan-toolbar">
        <span className="pill">{isRest ? "REST DAY" : "TRAINING PLAN"}</span>
        <button className="text-btn" onClick={onEdit}>
          <Pencil size={13} />
          Edit weekly plan
        </button>
      </div>
      {date >= today && (
        <form
          className="day-assignment"
          onSubmit={(event) => {
            event.preventDefault();
            const replace =
              (event.nativeEvent as SubmitEvent).submitter?.getAttribute(
                "value",
              ) !== "add";
            try {
              onChange((current) =>
                assignDay(current, date, selected, replace),
              );
              setNotice(
                `${state.routines.find((r) => r.id === selected)?.name} planned for ${shortDate(date)}.`,
              );
              setSelected("");
              setError("");
              setUndoId(null);
            } catch (error) {
              setError((error as Error).message);
            }
          }}
        >
          <label>
            Plan for this day
            <select
              aria-label="Plan routine for this day"
              required
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
            >
              <option value="">Choose a routine…</option>
              {state.routines.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
          <div className="day-assignment-actions">
            <button
              className="btn primary"
              type="submit"
              value="replace"
              disabled={!selected}
            >
              Replace plan
            </button>
            <button
              className="btn secondary"
              type="submit"
              value="add"
              disabled={!selected}
            >
              <Plus size={15} />
              Add session
            </button>
          </div>
          <small>
            Replace the unfinished plan for this date, or add another session.
          </small>
        </form>
      )}
      {notice && (
        <div className="day-plan-notice">
          <span role="status">{notice}</span>
          {undoId && (
            <button
              className="text-btn"
              onClick={() => {
                onChange((current) => {
                  const planning = planningFor(current);
                  return {
                    ...current,
                    planning: {
                      ...planning,
                      exceptions: [
                        ...planning.exceptions.filter(
                          (entry) => entry.id !== undoId,
                        ),
                        ...(undoPrevious ? [undoPrevious] : []),
                      ],
                    },
                  };
                });
                setNotice("Session restored.");
                setUndoId(null);
              }}
            >
              Undo
            </button>
          )}
        </div>
      )}
      {!!done.length && <h3 className="day-section-title">Logged workouts</h3>}
      {done.map((w) => (
        <button className="day-session" key={w.id} onClick={() => onDetail(w)}>
          <Check size={20} />
          <div>
            <strong>{w.name}</strong>
            <small>
              {w.sample
                ? "Sample workout"
                : w.injury?.cutShort
                  ? "Cut short · Injury / pain"
                  : "Complete"}{" "}
              · {Math.round(w.duration / 60)} min · actual date
            </small>
          </div>
          <ChevronRight size={18} />
        </button>
      ))}
      {!!done.length && (
        <p className="day-history-hint">
          Open a logged workout to edit or delete it from its workout actions.
        </p>
      )}
      {!!visible.length && (
        <h3 className="day-section-title">Scheduled workouts</h3>
      )}
      {visible.map((s) => {
        const onDate = s.date === date,
          completed = s.status === "completed",
          active = s.status === "active",
          skipped = s.status === "skipped";
        return (
          <article
            className={"planned-session " + (skipped ? "skipped-session" : "")}
            key={s.id}
          >
            <div className="planned-session-heading">
              <span className="exercise-icon">
                {skipped ? (
                  <SkipForward size={19} />
                ) : completed ? (
                  <Check size={19} />
                ) : (
                  <Dumbbell size={19} />
                )}
              </span>
              <div>
                <h3>{s.routine.name}</h3>
                <p>
                  {completed
                    ? `Completed ${shortDate(s.date!)}`
                    : active
                      ? "Workout in progress"
                      : skipped
                        ? "Skipped for this occurrence"
                        : !onDate
                          ? `Now planned for ${s.date ? shortDate(s.date) : "the next available day"}`
                          : s.originalDate !== date
                            ? `Moved from ${shortDate(s.originalDate)}`
                            : `${s.routine.exercises.length} exercises · planned`}
                </p>
              </div>
            </div>
            {!completed && !active && (
              <div className="planned-session-actions">
                {!skipped && (
                  <>
                    <button
                      className="btn primary"
                      onClick={() => onStart(s.routineId, s.id)}
                    >
                      <Play size={13} />
                      {onDate && date === today
                        ? "Start workout"
                        : "Do this workout now"}
                    </button>
                    {date <= today && (
                      <button
                        className="btn secondary"
                        onClick={() => onLog(s.routineId, date, s.id)}
                      >
                        Log completed workout
                      </button>
                    )}
                    <button
                      className="btn secondary"
                      onClick={() => {
                        setMoving(moving === s.id ? null : s.id);
                        setTarget(
                          addDays(
                            s.date && s.date >= today ? s.date : today,
                            1,
                          ),
                        );
                        setError("");
                      }}
                    >
                      <CalendarDays size={14} />
                      Move
                    </button>
                    <button
                      className="text-btn"
                      onClick={() =>
                        onChange((current) => changeSession(current, s, null))
                      }
                    >
                      <SkipForward size={14} />
                      Skip this session
                    </button>
                    <button
                      className="text-btn danger-text"
                      onClick={() => remove(s)}
                      title={`Remove ${s.routine.name} from calendar`}
                    >
                      <Trash2 size={14} />
                      Remove from calendar
                    </button>
                  </>
                )}
                {(skipped ||
                  plan.settings.exceptions.some((e) => e.id === s.id)) && (
                  <button
                    className="text-btn"
                    onClick={() =>
                      onChange((current) => resetSession(current, s.id))
                    }
                  >
                    <RotateCcw size={13} />
                    {skipped ? "Undo skip" : "Reset one-off change"}
                  </button>
                )}
              </div>
            )}
            {active && (
              <button
                className="btn primary"
                onClick={() => onStart(s.routineId, s.id)}
              >
                Resume workout
                <ArrowRight size={15} />
              </button>
            )}
            {moving === s.id && (
              <div className="move-session-form">
                <label>
                  Move this workout to
                  <input
                    aria-label="Move workout date"
                    type="date"
                    min={today}
                    max={addDays(today, 730)}
                    value={target}
                    onChange={(e) => setTarget(e.target.value)}
                  />
                </label>
                <p>
                  {plan.settings.restDays.includes(
                    dayDate(target || today).getDay(),
                  )
                    ? "This is a rest day. This move applies to this session only."
                    : "Other unfinished sessions will use the next free training day."}
                </p>
                <button className="btn primary" onClick={() => move(s)}>
                  Move workout
                  <ArrowRight size={15} />
                </button>
              </div>
            )}
          </article>
        );
      })}
      {!!inactive.length && (
        <details className="day-inactive-sessions">
          <summary>Skipped &amp; removed ({inactive.length})</summary>
          {inactive.map((session) => (
            <div className="inactive-session-row" key={session.id}>
              <div>
                <strong>{session.routine.name}</strong>
                <small>
                  {session.removed
                    ? "Removed from calendar"
                    : "Skipped for this occurrence"}
                  {` · originally ${shortDate(session.originalDate)}`}
                </small>
              </div>
              <button
                className="text-btn"
                onClick={() => {
                  onChange((current) => resetSession(current, session.id));
                  setNotice(`${session.routine.name} restored.`);
                  setUndoId(null);
                }}
                aria-label={`Restore ${session.routine.name}`}
              >
                <RotateCcw size={14} />
                Restore
              </button>
              {!session.removed && (
                <button
                  className="icon-btn danger-text"
                  aria-label={`Remove ${session.routine.name} from calendar`}
                  onClick={() => remove(session)}
                >
                  <Trash2 size={16} />
                </button>
              )}
            </div>
          ))}
        </details>
      )}
      {!unique.length && !done.length && (
        <div className="empty">
          <Coffee size={26} />
          <h3>{isRest ? "Take a breather." : "An open day."}</h3>
          <p>
            {date < plan.settings.startsOn
              ? "Planning started after this date. Past workouts are never invented."
              : "Nothing is assigned here. Choose a routine above if you want to train."}
          </p>
        </div>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {date <= today && (
        <button
          className="btn secondary full day-log-workout"
          onClick={() => onLog(undefined, date)}
        >
          Log a workout on this date
        </button>
      )}
      <p className="fineprint">
        Schedule changes leave routines and completed workouts intact.
      </p>
    </Modal>
  );
}
