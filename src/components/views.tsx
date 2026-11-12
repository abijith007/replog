"use client";
import { performanceEligible } from "@/lib/workout-context";
import ExerciseVisual from "./exercise-visual";
import type { User } from "./auth-screen";
import HistorySessionRow from "./history-session-row";
import SearchField from "./search-field";
import BodyweightStrength from "./bodyweight-strength";
import type { TrainingPeriod } from "@/lib/training-overview";
import TrainingAnalytics from "./training-analytics";
import { qualifiesForStrength } from "@/lib/strength-sets";
import ProgressFocus from "./progress-focus";
import { exerciseLoadLabel, exerciseLoadConvention } from "@/lib/exercise-load";
import { repRangeBests } from "@/lib/rep-range-bests";
import RepRangeBestCards from "./rep-range-bests";
import MachineSetupEditor, { MachineSetupSummary } from "./machine-setup";
import { supportsMachineSetup } from "@/lib/machine-setups";
import { useState, useRef, useEffect, useMemo } from "react";
import { useViewState } from "./view-memory";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Copy,
  Dumbbell,
  Footprints,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  Ruler,
  Trash2,
  TrendingUp,
  Trophy,
  Repeat2,
  Share2,
  Upload,
} from "lucide-react";
import { getReportUnit, unitLabel, toDisplayDistance } from "@/lib/units";
import type { AppState, Exercise, Routine, Workout } from "@/lib/model";
import { uid } from "@/lib/model";
import {
  e1rm,
  localDate,
  toDisplay,
  volume,
  workSets,
  weekStart,
} from "@/lib/training";
import { Chart, Empty, Modal, num, SectionTitle } from "./ui";
import { matchesExercise } from "@/lib/exercise-search";
import { FIVE_DAY_SPLIT } from "@/lib/flexible-routines";
import { muscleGroups } from "@/lib/model";
import { records, weeklyVolumes } from "./dashboard";
import TrainingGoals from "./training-goals";
import { StepsCard } from "./daily-steps";
import Pagination from "./pagination";
export function RoutinesView({
  state: s,
  exercises,
  start,
  edit,
  remove,
  copy,
  onSplit,
  onVariations,
  onPrograms,
  onShare,
  onImport,
  onEmpty,
  onLog,
  onExercises,
  onHistory,
  onShort,
}: {
  state: AppState;
  exercises: Exercise[];
  start: (id: string) => void;
  onEmpty: () => void;
  onLog: () => void;
  onExercises: () => void;
  onHistory: (id: string) => void;
  onShort: (id: string) => void;
  edit: (r?: Routine) => void;
  remove: (r: Routine) => void;
  copy: (r: Routine) => void;
  onSplit: () => void;
  onVariations: (routineId: string) => void;
  onPrograms: () => void;
  onShare: (routine: Routine) => void;
  onImport: (file: File) => void;
}) {
  const importFile = useRef<HTMLInputElement>(null);
  const [tools, setTools] = useState(false);
  const routineCard = (r: Routine) => (
    <article className="card routine-card" key={r.id}>
      <div className="routine-content">
        <div className="routine-card-heading">
          <h2 title={r.name}>{r.name}</h2>
        </div>
        <div className="routine-days">
          {r.days.length ? (
            [...r.days]
              .sort((a, b) => a - b)
              .map((d) => (
                <span key={d}>
                  {["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"][d]}
                </span>
              ))
          ) : (
            <span>FLEXIBLE SCHEDULE</span>
          )}
          <small>
            {r.exercises.reduce((n, x) => n + x.sets, 0)} working sets
          </small>
        </div>
        <p className="routine-lineup-preview">
          {r.exercises.length
            ? r.exercises
                .map(
                  (e) =>
                    exercises.find((x) => x.id === e.exerciseId)?.name ??
                    "Saved exercise",
                )
                .join(" · ")
            : "Add your usual exercises with Edit, or choose them when you start."}
        </p>
        <div className="routine-primary-actions">
          <button
            className="btn secondary routine-start"
            aria-label="Start routine"
            onClick={() => start(r.id)}
          >
            <Play size={14} fill="currentColor" />
            Start
          </button>
          <button
            className="btn secondary"
            aria-label={`Edit ${r.name}`}
            onClick={() => edit(r)}
          >
            <Pencil size={14} />
            Edit
          </button>
        </div>
        {r.exercises.length > 0 && (
          <details className="routine-lineup">
            <summary>
              View all {r.exercises.length} exercises <ChevronRight size={16} />
            </summary>
            <div className="routine-preview">
              {!r.exercises.length && (
                <p className="routine-empty-hint">
                  Choose your exercises when you start, or add your usual lineup
                  with Edit.
                </p>
              )}
              {r.exercises.map((e) => (
                <div key={e.exerciseId}>
                  <span>
                    {exercises.find((x) => x.id === e.exerciseId)?.name}
                  </span>
                  <b>
                    {exercises.find((x) => x.id === e.exerciseId)?.tracking ===
                    "cardio"
                      ? e.duration
                        ? `${num(e.duration / 60)} min target`
                        : "Time & distance"
                      : e.duration
                        ? `${e.sets} holds · ${e.duration} sec`
                        : `${e.sets} × ${e.repMin}–${e.repMax}`}
                  </b>
                </div>
              ))}
            </div>
          </details>
        )}
        <details className="routine-options">
          <summary>
            <MoreHorizontal size={16} aria-hidden="true" />
            More options
          </summary>
          <div className="routine-secondary-tools">
            {r.exercises.length > 0 && (
              <button className="text-btn" onClick={() => onShort(r.id)}>
                <Clock3 size={15} /> Short workout
              </button>
            )}
            <button className="text-btn" onClick={() => onHistory(r.id)}>
              Version history
            </button>
          </div>
          <p>{r.description || "Your next workout starts here."}</p>
          <button
            className="routine-variations-link"
            onClick={() => onVariations(r.id)}
          >
            <Copy size={15} />
            {r.variations?.length
              ? `${r.variations.length} saved variations`
              : "Create a variation"}
            <ArrowRight size={14} />
          </button>
          <div className="routine-card-footer">
            <button
              className="btn secondary danger-text"
              aria-label={`Delete ${r.name}`}
              onClick={() => remove(r)}
            >
              <Trash2 size={14} />
              Delete
            </button>

            <button
              className="icon-btn"
              aria-label={`Share ${r.name}`}
              onClick={() => onShare(r)}
            >
              <Share2 size={17} />
            </button>
            <button
              className="icon-btn"
              aria-label={`Duplicate ${r.name}`}
              onClick={() => copy(r)}
            >
              <Copy size={17} />
            </button>
          </div>
        </details>
      </div>
    </article>
  );
  return (
    <>
      <div className="intro-row workout-hub-heading">
        <div>
          <h1>
            <span className="hub-mobile-title">Workout</span>
            <span className="hub-desktop-title">Workout</span>
            <span className="green-dot">.</span>
          </h1>
        </div>
        <div className="hub-routine-actions">
          <button className="btn secondary" onClick={() => edit()}>
            <Plus size={16} />
            Create routine
          </button>
          <button
            className="icon-btn"
            aria-label="Routine tools"
            onClick={() => setTools(true)}
          >
            <MoreHorizontal size={22} />
          </button>
        </div>
      </div>
      <div className="workout-hub-start">
        <button
          className="btn primary workout-launch-primary"
          onClick={onEmpty}
          aria-label={s.draft ? "Resume workout" : "Start empty workout"}
        >
          <Play size={17} />
          <span className="launcher-label-full">
            {s.draft ? "Resume workout" : "Start empty workout"}
          </span>
          <span className="launcher-label-short" aria-hidden="true">
            {s.draft ? "Resume" : "Start empty"}
          </span>
          <ArrowRight size={17} />
        </button>
        <button
          className="btn secondary"
          onClick={onLog}
          aria-label={
            s.manualDraft ? "Continue workout entry" : "Log completed workout"
          }
        >
          <Plus size={16} />
          <span className="launcher-label-full">
            {s.manualDraft ? "Continue workout entry" : "Log completed workout"}
          </span>
          <span className="launcher-label-short" aria-hidden="true">
            {s.manualDraft ? "Continue workout" : "Log completed"}
          </span>
        </button>
      </div>
      <div className="workout-hub-library">
        <strong>
          My routines <span>{s.routines.length}</span>
        </strong>
        <button className="text-btn" onClick={onExercises}>
          Exercise library
          <ArrowRight size={14} />
        </button>
      </div>
      <input
        ref={importFile}
        type="file"
        accept=".json,application/json"
        hidden
        aria-label="Routine file"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onImport(file);
          e.target.value = "";
        }}
      />
      {tools && (
        <Modal title="Routine tools" onClose={() => setTools(false)}>
          <div className="history-menu-actions">
            <button
              className="btn secondary"
              onClick={() => {
                setTools(false);
                onPrograms();
              }}
            >
              <CalendarDays size={16} />
              Programs
            </button>
            <button
              className="btn secondary"
              onClick={() => {
                setTools(false);
                importFile.current?.click();
              }}
            >
              <Upload size={16} />
              Import routine
            </button>
            {!FIVE_DAY_SPLIT.every((spec) =>
              s.routines.some(
                (r) => r.name.trim().toLowerCase() === spec.name.toLowerCase(),
              ),
            ) && (
              <button
                className="btn secondary"
                onClick={() => {
                  setTools(false);
                  onSplit();
                }}
              >
                Set up five-day split
              </button>
            )}
          </div>
        </Modal>
      )}
      <div className="routine-grid">
        {(s.routines.some((r) => r.days.length)
          ? s.routines.filter((r) => r.days.length)
          : s.routines
        ).map(routineCard)}
      </div>
      {s.routines.some((r) => r.days.length) &&
        s.routines.some((r) => !r.days.length) && (
          <details className="routine-library">
            <summary>
              Other routines{" "}
              <span>{s.routines.filter((r) => !r.days.length).length}</span>
            </summary>
            <p>Unscheduled routines.</p>
            <div className="routine-grid">
              {s.routines.filter((r) => !r.days.length).map(routineCard)}
            </div>
          </details>
        )}
    </>
  );
}
export function ExercisesView({
  exercises,
  detail,
  create,
  pageSize = 12,
}: {
  exercises: Exercise[];
  detail: (e: Exercise) => void;
  create: () => void;
  pageSize?: number;
}) {
  const [q, setQ] = useViewState("library-query", ""),
    [pageIndex, setPageIndex] = useViewState("library-page", 0),
    [muscle, setMuscle] = useViewState("library-muscle", "All muscles"),
    [equipment, setEquipment] = useViewState(
      "library-equipment",
      "All equipment",
    );
  const filtered = exercises.filter(
    (e) =>
      matchesExercise(e, q) &&
      (muscle === "All muscles" || e.muscle === muscle) &&
      (equipment === "All equipment" || e.equipment === equipment),
  );
  const list = useRef<HTMLDivElement>(null);
  const page = Math.min(
    pageIndex,
    Math.max(0, Math.ceil(filtered.length / pageSize) - 1),
  );
  return (
    <>
      <div className="intro-row">
        <div>
          <h1>
            Exercises<span className="green-dot">.</span>
          </h1>
        </div>
        <button className="btn primary" onClick={create}>
          <Plus size={17} />
          Custom exercise
        </button>
      </div>
      <div className="filter-row exercise-filters">
        <SearchField
          label="Search movements"
          placeholder="Search movements…"
          value={q}
          onChange={(value) => {
            setQ(value);
            setPageIndex(0);
          }}
        />
        <select
          aria-label="Primary muscle"
          value={muscle}
          onChange={(e) => {
            setMuscle(e.target.value);
            setPageIndex(0);
          }}
        >
          {["All muscles", ...muscleGroups].map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
        <select
          aria-label="Equipment"
          value={equipment}
          onChange={(e) => {
            setEquipment(e.target.value);
            setPageIndex(0);
          }}
        >
          {[
            "All equipment",
            "Barbell",
            "Dumbbell",
            "Cable",
            "Machine",
            "Bodyweight",
            "Kettlebell",
          ].map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </div>
      <div className="list-label">
        {filtered.length} MOVEMENTS <span>SELECT AN EXERCISE TO EXPLORE</span>
      </div>
      <div className="exercise-grid" ref={list}>
        {filtered.slice(page * pageSize, (page + 1) * pageSize).map((e) => (
          <button
            key={e.id}
            className="card library-exercise"
            onClick={() => detail(e)}
          >
            <span className={"library-art muscle-" + e.muscle.toLowerCase()}>
              <ExerciseVisual exercise={e} size={36} />
            </span>
            <div>
              <h3>{e.name}</h3>
              <p>
                {e.muscle} <i>·</i> {e.equipment}
              </p>
              {e.custom && <small className="custom-tag">CUSTOM</small>}
            </div>
            <ArrowUpRight size={17} />
          </button>
        ))}
      </div>
      <Pagination
        page={page}
        size={pageSize}
        total={filtered.length}
        label="Exercise pages"
        onPage={(next) => {
          setPageIndex(next);
          list.current?.scrollIntoView({ block: "start", behavior: "instant" });
        }}
      />
      {!filtered.length && (
        <Empty
          title="Let’s try a different movement"
          text="Adjust your search or filters, or create a custom exercise."
          action={
            <button
              className="btn secondary"
              onClick={() => {
                setQ("");
                setMuscle("All muscles");
                setEquipment("All equipment");
                setPageIndex(0);
              }}
            >
              Reset exercise filters
            </button>
          }
        />
      )}
    </>
  );
}
export function HistoryView({
  state: s,
  user,
  exercises,
  detail,
  start,
  onLog,
  onImport,
  onDeleted,
  onResumeEdit,
  onStepHistory,
  pageSize = 8,
  showCalendar = false,
  onCalendarShown,
}: {
  state: AppState;
  user: User;
  exercises: Exercise[];
  detail: (w: Workout) => void;
  start: () => void;
  onLog: (date?: string) => void;
  onDeleted: () => void;
  onResumeEdit: () => void;
  onStepHistory: () => void;
  onImport: () => void;
  pageSize?: number;
  showCalendar?: boolean;
  onCalendarShown?: () => void;
}) {
  const [q, setQ] = useViewState("history-query", ""),
    [pageIndex, setPageIndex] = useViewState("history-page", 0),
    [month, setMonth] = useViewState("history-month", () =>
      localDate().slice(0, 7),
    ),
    [calendar, setCalendar] = useViewState(
      "history-calendar",
      localDate().slice(0, 7),
    ),
    [more, setMore] = useState(false);
  const [calendarOpen, setCalendarOpen] = useViewState(
    "history-calendar-open",
    showCalendar || pageSize > 5,
  );
  const secondaryAction = (action: () => void) => {
    setMore(false);
    action();
  };
  const secondaryActions = (
    <>
      {s.historyEdit && (
        <button
          className="btn secondary"
          onClick={() => secondaryAction(onResumeEdit)}
        >
          Resume workout edit
        </button>
      )}
      <button className="btn secondary" onClick={() => secondaryAction(start)}>
        <Play size={16} />
        Start live
      </button>
      <button
        className="btn secondary"
        onClick={() => secondaryAction(onImport)}
      >
        <Upload size={16} />
        Import history
      </button>
      {!!s.deletedWorkouts?.length && (
        <button
          className="btn secondary"
          onClick={() => secondaryAction(onDeleted)}
        >
          Recently deleted ({s.deletedWorkouts.length})
        </button>
      )}
    </>
  );
  const filtered = [...s.workouts]
    .filter(
      (w) =>
        [w.name, w.injury?.area ?? "", w.injury?.notes ?? ""]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase()) &&
        (!month || localDate(w.startedAt).startsWith(month)),
    )
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  const list = useRef<HTMLDivElement>(null);
  const calendarRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (showCalendar) {
      setCalendarOpen(true);
      calendarRef.current?.scrollIntoView({
        block: "start",
        behavior: "instant",
      });
      onCalendarShown?.();
    }
  }, [showCalendar]);
  const page = Math.min(
    pageIndex,
    Math.max(0, Math.ceil(filtered.length / pageSize) - 1),
  );
  const first = new Date(calendar + "-01T12:00:00");
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const dayGroups = new Map<string, Workout[]>();
  for (const workout of filtered.slice(
    page * pageSize,
    (page + 1) * pageSize,
  )) {
    const date = localDate(workout.startedAt);
    dayGroups.set(date, [...(dayGroups.get(date) ?? []), workout]);
  }
  return (
    <>
      <div className="intro-row history-intro">
        <div>
          <h1>
            <span className="history-desktop-only">
              History<span className="green-dot">.</span>
            </span>
            <span className="history-mobile-only">History</span>
          </h1>
        </div>
        <div className="history-actions">
          <div className="history-secondary-actions history-desktop-only">
            {secondaryActions}
            <button className="btn secondary" onClick={onStepHistory}>
              <Footprints size={16} />
              Step history
            </button>
          </div>
          <button
            className="btn primary history-log-button"
            aria-label="Log completed workout"
            onClick={() => onLog()}
          >
            <Plus size={17} />
            <span className="history-desktop-only">Log completed workout</span>
            <span className="history-mobile-only">Log completed</span>
          </button>
          <button
            className="btn secondary history-mobile-only history-more-button"
            aria-label="More history actions"
            aria-haspopup="dialog"
            aria-expanded={more}
            onClick={() => setMore(true)}
          >
            <MoreHorizontal size={20} />
          </button>
        </div>
      </div>
      {more && (
        <Modal
          title="History actions"
          className="history-actions-modal"
          onClose={() => setMore(false)}
        >
          <div className="history-menu-actions">
            {secondaryActions}
            <button
              className="btn secondary"
              onClick={() =>
                secondaryAction(() => {
                  setMonth(month ? "" : localDate().slice(0, 7));
                  setPageIndex(0);
                })
              }
            >
              <CalendarDays size={16} />
              {month ? "All months" : "This month"}
            </button>
          </div>
        </Modal>
      )}
      <div className="history-layout">
        <div>
          <div className="filter-row history-filters">
            <SearchField
              label="Search workout history"
              placeholder="Find a session…"
              value={q}
              onChange={(value) => {
                setQ(value);
                setPageIndex(0);
              }}
            />
            <div className="history-period-controls">
              <input
                type="month"
                aria-label="Filter workouts by month"
                value={month}
                onChange={(e) => {
                  setMonth(e.target.value);
                  setPageIndex(0);
                }}
              />
              {month && (
                <button
                  className="text-btn history-desktop-only"
                  onClick={() => {
                    setMonth("");
                    setPageIndex(0);
                  }}
                >
                  All months
                </button>
              )}
              <button
                className="btn secondary history-mobile-only history-steps-button"
                onClick={onStepHistory}
              >
                <Footprints size={16} />
                Step history
              </button>
            </div>
          </div>
          <div className="history-list" ref={list}>
            {[...dayGroups].map(([date, sessions]) => {
              const total = filtered.filter(
                (workout) => localDate(workout.startedAt) === date,
              ).length;
              const label = new Date(date + "T12:00:00").toLocaleDateString(
                undefined,
                {
                  weekday: "short",
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                },
              );
              return (
                <section
                  key={date}
                  className="history-day-group"
                  aria-label={label}
                >
                  <div className="history-day-heading">
                    <h3>
                      <time dateTime={date}>
                        {date === localDate() ? "Today" : label}
                      </time>
                    </h3>
                    <small>
                      {sessions.length === total
                        ? total
                        : `${sessions.length} of ${total}`}{" "}
                      {total === 1 ? "session" : "sessions"}
                    </small>
                  </div>
                  {sessions.map((workout) => (
                    <HistorySessionRow
                      key={workout.id}
                      workout={workout}
                      state={s}
                      onOpen={() => detail(workout)}
                    />
                  ))}
                </section>
              );
            })}
          </div>
          <Pagination
            page={page}
            size={pageSize}
            total={filtered.length}
            label="Workout history pages"
            onPage={(next) => {
              setPageIndex(next);
              list.current?.scrollIntoView({
                block: "start",
                behavior: "instant",
              });
            }}
          />
          {!filtered.length && (
            <Empty
              title={
                s.workouts.length ? "No matching sessions" : "The first of many"
              }
              text={
                s.workouts.length
                  ? "Try another search or month."
                  : "Log a completed session or start a live workout to build your history."
              }
              action={
                s.workouts.length ? (
                  <button
                    className="btn secondary"
                    onClick={() => {
                      setQ("");
                      setMonth("");
                      setPageIndex(0);
                    }}
                  >
                    Show all workouts
                  </button>
                ) : undefined
              }
            />
          )}
        </div>
        <details
          ref={calendarRef}
          className="history-calendar"
          open={calendarOpen}
          onToggle={(event) => setCalendarOpen(event.currentTarget.open)}
        >
          <summary>Calendar</summary>
          <aside className="card calendar-card">
            <div className="card-heading">
              <h3>Consistency counts</h3>
              <CalendarDays size={17} />
            </div>
            <label className="calendar-month">
              <input
                type="month"
                aria-label="Calendar month"
                value={calendar}
                onChange={(e) => {
                  if (e.target.value) setCalendar(e.target.value);
                }}
              />
            </label>
            <div className="calendar-grid">
              {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
                <span className="calendar-label" key={i}>
                  {d}
                </span>
              ))}
              {Array.from({ length: first.getDay() }, (_, i) => (
                <span key={"b" + i} />
              ))}
              {Array.from({ length: days }, (_, i) => {
                const date = calendar + "-" + String(i + 1).padStart(2, "0");
                const ws = s.workouts.filter(
                  (w) => localDate(w.startedAt) === date,
                );
                return (
                  <button
                    key={i}
                    className={
                      (ws.length ? "trained " : "") +
                      (date === localDate() ? "current" : "")
                    }
                    title={
                      ws.length
                        ? `${ws.length} workout(s)`
                        : "No workout recorded"
                    }
                    onClick={() => {
                      setMonth(calendar);
                      if (ws.length) detail(ws[0]);
                      else if (date <= localDate()) onLog(date);
                    }}
                  >
                    {i + 1}
                  </button>
                );
              })}
            </div>
            <p className="fineprint">
              <span className="mini-dot" /> Training day &nbsp; · &nbsp; Every
              little bit adds up.
            </p>
          </aside>
        </details>
      </div>
    </>
  );
}
export { default as WorkoutDetail } from "./workout-detail";
export function ProgressView({
  state: s,
  exercises,
  onMeasurement,
  onGoals,
  onBodyProgress,
  onSteps,
  onInsights,
}: {
  state: AppState;
  onInsights: (period?: TrainingPeriod) => void;
  exercises: Exercise[];
  onMeasurement: (history?: boolean) => void;
  onGoals: (goals: NonNullable<AppState["goals"]>) => void;
  onBodyProgress: () => void;
  onSteps: (view?: "log" | "trends") => void;
}) {
  const [period, setPeriod] = useViewState<TrainingPeriod>(
    "progress-period",
    28,
  );
  const logged = exercises.filter((e) =>
    s.workouts.some((w) => w.exercises.some((x) => x.exerciseId === e.id)),
  );
  const [selected, setSelected] = useViewState(
      "progress-lift",
      logged[0]?.id ?? "bench",
    ),
    [weeks, setWeeks] = useViewState("progress-weeks", 8);
  const data = weeklyVolumes(s, weeks);
  const cardioSelected =
    exercises.find((e) => e.id === selected)?.tracking === "cardio";
  const cardioTrend = [...s.workouts]
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt))
    .flatMap((w) => {
      const intervals = w.exercises
        .find((e) => e.exerciseId === selected && e.tracking === "cardio")
        ?.sets.filter((row) => row.done && (row.duration ?? 0) > 0);
      return intervals?.length
        ? [
            {
              label: new Date(w.startedAt).toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
              }),
              minutes:
                intervals.reduce((n, row) => n + (row.duration ?? 0), 0) / 60,
              distance: intervals.reduce(
                (n, row) => n + (row.distance ?? 0),
                0,
              ),
            },
          ]
        : [];
    })
    .slice(-12);
  const lift = s.workouts
    .filter(performanceEligible)
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt))
    .flatMap((w) => {
      const sets = w.exercises
        .find((e) => e.exerciseId === selected)
        ?.sets.filter(qualifiesForStrength);
      return sets?.length
        ? [
            {
              label: new Date(w.startedAt).toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
              }),
              v: Math.max(
                ...sets.map((x) =>
                  toDisplay(e1rm(x.weight, x.reps), getReportUnit(s.settings)),
                ),
              ),
            },
          ]
        : [];
    })
    .slice(-12);
  const recs = records(
    {
      ...s,
      workouts: s.workouts.filter(
        (w) =>
          !w.sample &&
          Date.parse(w.completedAt) <= Date.now() &&
          Date.parse(w.startedAt) <= Date.now(),
      ),
    },
    exercises,
  );
  const repBests = useMemo(
    () => repRangeBests(s.workouts, exercises),
    [s.workouts, exercises],
  );
  return (
    <div className="progress-page">
      <div className="intro-row progress-intro">
        <div>
          <h1>
            <span className="progress-desktop-title">
              Progress<span className="green-dot">.</span>
            </span>
            <span className="progress-mobile-title">Progress</span>
          </h1>
        </div>
        <div className="tool-actions">
          <button
            className="btn secondary progress-measurements"
            aria-label="Measurements & photos"
            title="Measurements & photos"
            onClick={onBodyProgress}
          >
            <Ruler size={18} />
            <span>Measurements & photos</span>
          </button>
        </div>
      </div>
      <div className="progress-range">
        <label htmlFor="progress-period">Progress & insights</label>
        <select
          id="progress-period"
          aria-label="Training comparison period"
          value={period}
          onChange={(event) =>
            setPeriod(Number(event.target.value) as TrainingPeriod)
          }
        >
          <option value={7}>Last 7 days</option>
          <option value={28}>Last 4 weeks</option>
          <option value={84}>Last 12 weeks</option>
          <option value={365}>Last year</option>
        </select>
      </div>
      <BodyweightStrength
        state={s}
        exercises={exercises}
        onLog={() => onMeasurement()}
        onEntries={() => onMeasurement(true)}
        onMeasures={onBodyProgress}
        period={period}
      />
      <ProgressFocus
        state={s}
        exercises={exercises}
        period={period}
        onReview={() => onInsights(period)}
      />
      <TrainingAnalytics state={s} exercises={exercises} period={period} />

      <TrainingGoals state={s} exercises={exercises} onChange={onGoals} />
      <StepsCard
        state={s}
        onLog={() => onSteps()}
        onInsights={() => onSteps("trends")}
      />
      <details className="exercise-progress-details">
        <summary>Exercise trends, records & bodyweight</summary>
        <div className="analytics-grid">
          <section className="card">
            <div className="card-heading">
              <div>
                <h3>
                  {cardioSelected ? "Cardio, over time" : "Strength, over time"}
                </h3>
                <p>
                  {cardioSelected
                    ? "Logged duration · minutes"
                    : `Estimated one-rep max · ${unitLabel(getReportUnit(s.settings))}`}
                </p>
              </div>
              <select
                aria-label="Choose lift for progress"
                value={selected}
                onChange={(e) => setSelected(e.target.value)}
              >
                {(logged.length ? logged : exercises).map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </div>
            {cardioSelected ? (
              cardioTrend.length ? (
                <>
                  <div className="chart-total">
                    {num(cardioTrend.at(-1)!.minutes, 2)}
                    <small>minutes in the latest session</small>
                  </div>
                  <Chart
                    values={cardioTrend.map((x) => x.minutes)}
                    labels={cardioTrend.map((x) => x.label)}
                    unit="min"
                  />
                  <div className="cardio-report-total">
                    {num(
                      toDisplayDistance(
                        cardioTrend.reduce((n, x) => n + x.distance, 0),
                        s.settings.distanceUnit ?? "km",
                      ),
                      2,
                    )}{" "}
                    {s.settings.distanceUnit ?? "km"} logged across these
                    sessions
                  </div>
                </>
              ) : (
                <Empty
                  title="Your cardio starts here"
                  text="Log time for this activity to see its trend."
                />
              )
            ) : lift.length ? (
              <>
                <div className="chart-total">
                  {num(lift.at(-1)!.v, 1)}
                  <small>
                    {unitLabel(getReportUnit(s.settings))} estimated 1RM
                  </small>
                </div>
                <Chart
                  values={lift.map((x) => x.v)}
                  labels={lift.map((x) => x.label)}
                  unit={unitLabel(getReportUnit(s.settings))}
                />
              </>
            ) : (
              <Empty
                title="Build your baseline"
                text="Log a weighted working set of 1–12 reps to see your strength trend."
              />
            )}
            <p className="fineprint">
              {cardioSelected
                ? "Time and distance come from your recorded intervals. Equipment estimates may vary; compare consistent activities and devices."
                : "Epley estimate from working sets of 1–12 reps. An estimate for tracking trends, not a tested maximum."}
            </p>
          </section>
          <section className="card">
            <div className="card-heading">
              <div>
                <h3>Volume adds up</h3>
                <p>
                  Working-set load × reps ·{" "}
                  {unitLabel(getReportUnit(s.settings))}
                </p>
              </div>
              <select
                value={weeks}
                aria-label="Volume chart period"
                onChange={(e) => setWeeks(+e.target.value)}
              >
                {[4, 8, 12].map((n) => (
                  <option key={n} value={n}>
                    Last {n} weeks
                  </option>
                ))}
              </select>
            </div>
            <div className="chart-total">
              {num(data.reduce((n, x) => n + x.value, 0))}
              <small>
                {unitLabel(getReportUnit(s.settings))} across {weeks} weeks
              </small>
            </div>
            <Chart
              values={data.map((x) => x.value)}
              labels={data.map((x) => x.label)}
              unit={unitLabel(getReportUnit(s.settings))}
            />
          </section>
        </div>
        <div className="strength-records">
          <section className="card">
            <div className="card-heading">
              <div>
                <h3>Your personal bests</h3>
                <p>Recorded working sets · 5, 8 and 10 rep bests.</p>
              </div>
              <Trophy size={20} />
            </div>
            {!recs.length ? (
              <Empty
                title="Your next best is waiting"
                text="Every new movement you log creates a starting point."
              />
            ) : (
              <div
                className="pr-table"
                tabIndex={0}
                role="region"
                aria-label="Personal records"
              >
                {recs.map((r) => (
                  <article className="pr-record" key={r.exercise.id}>
                    <div className="pr-record-heading">
                      <span className="trophy-icon">
                        <Trophy size={16} />
                      </span>
                      <strong>
                        {r.exercise.name}
                        <small>
                          {new Date(r.date).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                          })}
                        </small>
                      </strong>
                      <b>
                        {exerciseLoadLabel(
                          r.weight,
                          getReportUnit(s.settings),
                          r.exercise,
                        )}
                        <small> × {r.reps}</small>
                      </b>
                    </div>
                    <RepRangeBestCards
                      exercise={r.exercise}
                      records={repBests[r.exercise.id]}
                      unit={getReportUnit(s.settings)}
                    />
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      </details>
    </div>
  );
}
export function ExerciseDetail({
  exercise: e,
  state: s,
  onClose,
  onPreferences,
}: {
  exercise: Exercise;
  state: AppState;
  onClose: () => void;
  onPreferences?: (patch: Partial<AppState["settings"]>) => void;
}) {
  const [setupEditing, setSetupEditing] = useState(false);
  const bests = useMemo(
    () => repRangeBests(s.workouts, [e])[e.id],
    [s.workouts, e],
  );
  const sessions = [...s.workouts]
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    .filter((w) => w.exercises.some((x) => x.exerciseId === e.id));
  return (
    <Modal
      title={e.name}
      subtitle={`${e.muscle} · ${e.equipment}`}
      onClose={onClose}
    >
      <div className="exercise-detail-art">
        <ExerciseVisual exercise={e} size={72} />
        <span>{e.muscle.toUpperCase()}</span>
      </div>
      <h3>Keep the movement intentional.</h3>
      <p className="instruction-text">
        {e.instructions ||
          "Use a controlled, comfortable range and maintain a consistent setup."}
      </p>
      <div className="detail-guideline">
        {e.tracking === "cardio"
          ? "Log moving time in minutes and optional distance in km or miles. Time and distance are tracked separately from lifting volume."
          : `${exerciseLoadConvention(e)?.hint} For unilateral exercises, log reps per side.`}
      </div>
      {onPreferences && supportsMachineSetup(e) && (
        <MachineSetupSummary
          state={s}
          exercise={e}
          unit={s.settings.unit}
          gymId={s.settings.activeGymId}
          onEdit={() => setSetupEditing(true)}
        />
      )}
      {e.tracking !== "cardio" && !e.timed && (
        <section className="exercise-rep-records">
          <h3>Best sets by rep count</h3>
          <p className="fineprint">
            Actual sets at exactly 5, 8 or 10 reps. Warm-ups, sample and
            pain-limited sessions excluded.
          </p>
          <RepRangeBestCards
            exercise={e}
            records={bests}
            unit={getReportUnit(s.settings)}
          />
        </section>
      )}
      {setupEditing && onPreferences && (
        <MachineSetupEditor
          state={s}
          exercise={e}
          unit={s.settings.unit}
          gymId={s.settings.activeGymId}
          onPreferences={onPreferences}
          onClose={() => setSetupEditing(false)}
        />
      )}
      <h3 className="mt">
        Your recent work ·{" "}
        {e.tracking === "cardio"
          ? `minutes / ${s.settings.distanceUnit ?? "km"}`
          : unitLabel(getReportUnit(s.settings))}
      </h3>
      {sessions.length ? (
        sessions.slice(0, 5).map((w) => (
          <div key={w.id} className="exercise-history-row">
            <span>
              {new Date(w.startedAt).toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
              })}
              <small>{w.name}</small>
            </span>
            <b>
              {w.exercises
                .find((x) => x.exerciseId === e.id)
                ?.sets.filter((x) => x.done && x.kind !== "warmup")
                .map((x) =>
                  e.tracking === "cardio"
                    ? `${num((x.duration ?? 0) / 60, 2)} min${x.distance ? ` · ${num(toDisplayDistance(x.distance, s.settings.distanceUnit ?? "km"), 2)} ${s.settings.distanceUnit ?? "km"}` : ""}`
                    : x.duration &&
                        w.exercises.find((item) => item.exerciseId === e.id)
                          ?.target?.duration
                      ? `${num(x.duration)} sec hold`
                      : `${exerciseLoadLabel(x.weight, getReportUnit(s.settings), e)} × ${x.reps}`,
                )
                .join(" · ")}
            </b>
          </div>
        ))
      ) : (
        <p className="muted">
          You haven’t logged this movement yet. A new starting point awaits.
        </p>
      )}
    </Modal>
  );
}
