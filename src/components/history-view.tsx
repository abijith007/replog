"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Footprints,
  MoreHorizontal,
  Play,
  Plus,
  Upload,
} from "lucide-react";
import type { AppState, Exercise, Workout } from "@/lib/model";
import { localDate } from "@/lib/training";
import { matchesWorkoutHistory } from "@/lib/workout-review";
import { useViewState } from "./view-memory";
import HistorySessionRow from "./history-session-row";
import SearchField from "./search-field";
import Pagination from "./pagination";
import { Empty, Modal } from "./ui";
export default function HistoryView({
  state,
  exercises,
  detail,
  renderDetail,
  start,
  onLog,
  onImport,
  onDeleted,
  onResumeEdit,
  onStepHistory,
  pageSize = 8,
}: {
  state: AppState;
  exercises: Exercise[];
  detail: (w: Workout) => void;
  renderDetail: (w: Workout) => ReactNode;
  start: () => void;
  onLog: (date?: string) => void;
  onImport: () => void;
  onDeleted: () => void;
  onResumeEdit: () => void;
  onStepHistory: () => void;
  pageSize?: number;
}) {
  const [query, setQuery] = useViewState("history-query", "");
  const [pageIndex, setPageIndex] = useViewState("history-page", 0);
  const [sessionMonth, setSessionMonth] = useViewState(
    "history-session-month",
    "",
  );
  const [month, setMonth] = useViewState("history-month", () =>
    localDate().slice(0, 7),
  );
  const [mode, setMode] = useViewState("history-mode", "sessions");
  const [selected, setSelected] = useViewState(
    "history-selected-day",
    localDate(),
  );
  const [more, setMore] = useState(false);
  const [wide, setWide] = useState(false);
  const [selectedWorkout, setSelectedWorkout] = useViewState("history-selected-workout", "");
  useEffect(() => {
    const media = window.matchMedia("(min-width: 1120px)");
    const sync = () => setWide(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  const list = useRef<HTMLDivElement>(null);
  const calendarMonth =
    month || selected.slice(0, 7) || localDate().slice(0, 7);
  const filterMonth = mode === "calendar" ? calendarMonth : sessionMonth;
  const filtered = [...state.workouts]
    .filter(
      (w) =>
        matchesWorkoutHistory(w, exercises, query) &&
        (!filterMonth || localDate(w.startedAt).startsWith(filterMonth)),
    )
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  const page = Math.min(
    pageIndex,
    Math.max(0, Math.ceil(filtered.length / pageSize) - 1),
  );
  const shown =
    mode === "calendar"
      ? filtered.filter((w) => localDate(w.startedAt) === selected)
      : filtered.slice(page * pageSize, (page + 1) * pageSize);
  const preview = wide
    ? shown.find((w) => w.id === selectedWorkout) ?? shown[0]
    : undefined;
  const groups = new Map<string, Workout[]>();
  shown.forEach((w) => {
    const day = localDate(w.startedAt);
    groups.set(day, [...(groups.get(day) ?? []), w]);
  });
  const dateLabel = (day: string) =>
    new Date(day + "T12:00:00").toLocaleDateString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
      ...(day.slice(0, 4) !== localDate().slice(0, 4)
        ? { year: "numeric" }
        : {}),
    });
  const first = new Date(calendarMonth + "-01T12:00:00");
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  function moveMonth(offset: number) {
    const d = new Date(calendarMonth + "-01T12:00:00");
    d.setMonth(d.getMonth() + offset);
    const next = localDate(d).slice(0, 7);
    setMonth(next);
    setSelected(next + "-01");
    setPageIndex(0);
  }
  function action(fn: () => void) {
    setMore(false);
    fn();
  }
  return (
    <div className="history-refined">
      <div className="history-refined-header">
        <h1>
          History<span className="green-dot">.</span>
        </h1>
        <div>
          <button
            className="btn primary"
            title={state.manualDraft ? "Continue workout entry" : "Log completed workout"}
            onClick={() => onLog()}
          >
            <Plus size={17} />
            {state.manualDraft ? "Continue entry" : "Log workout"}
          </button>
          <button
            className="icon-btn"
            aria-label="More history actions"
            onClick={() => setMore(true)}
          >
            <MoreHorizontal size={20} />
          </button>
        </div>
      </div>
      <div
        className="history-view-tabs"
        role="tablist"
        aria-label="History view"
      >
        {["sessions", "calendar"].map((view) => (
          <button
            role="tab"
            aria-selected={mode === view}
            aria-controls="history-results"
            id={`history-tab-${view}`}
            key={view}
            onClick={() => {
              setMode(view);
              if (view === "calendar" && !month) setMonth(calendarMonth);
            }}
          >
            {view === "sessions" ? "Sessions" : "Calendar"}
          </button>
        ))}
      </div>
      <div className="history-search-controls">
        <SearchField
          label="Search workout history"
          placeholder="Search workouts or exercises"
          value={query}
          onChange={(v) => {
            setQuery(v);
            setPageIndex(0);
          }}
        />
        <div className="history-period-bar">
          {mode === "calendar" && (
            <button
              className="icon-btn"
              aria-label="Previous history month"
              onClick={() => moveMonth(-1)}
            >
              <ChevronLeft size={16} />
            </button>
          )}
          <label className="history-month-picker">
            <span>
              {filterMonth
                ? new Date(filterMonth + "-01T12:00:00").toLocaleDateString(
                    undefined,
                    { month: "short", year: "numeric" },
                  )
                : "All dates"}
            </span>
            <input
              type="month"
              aria-label="Filter workouts by month"
              value={filterMonth}
              onChange={(e) => {
                const next = e.target.value;
                if (mode === "sessions") {
                  setSessionMonth(next);
                  setPageIndex(0);
                } else if (next) {
                  setMonth(next);
                  setSelected(next + "-01");
                }
              }}
            />
          </label>
          {mode === "calendar" && (
            <button
              className="icon-btn"
              aria-label="Next history month"
              onClick={() => moveMonth(1)}
            >
              <ChevronRight size={16} />
            </button>
          )}
        </div>
      </div>
      <div className="history-result-meta">
        <span>
          {filtered.length} {filtered.length === 1 ? "workout" : "workouts"}
        </span>
        {sessionMonth && mode === "sessions" && (
          <button
            className="text-btn history-all-months"
            onClick={() => {
              setSessionMonth("");
              setPageIndex(0);
            }}
          >
            Clear date filter
          </button>
        )}
      </div>
      {state.historyEdit && (
        <button className="history-edit-resume" onClick={onResumeEdit}>
          Unfinished correction · {state.historyEdit.draft.name}
          <span>
            Continue
            <ChevronRight size={15} />
          </span>
        </button>
      )}
      <section
        id="history-results"
        role="tabpanel"
        className={preview ? "history-results-split" : undefined}
        aria-labelledby={`history-tab-${mode}`}
      >
        <div className="history-results-list">
          {mode === "calendar" && (
            <div className="history-calendar-view">
              <div className="calendar-grid">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
                  <span className="calendar-label" key={day}>
                    {day}
                  </span>
                ))}
                {Array.from({ length: first.getDay() }, (_, i) => (
                  <span key={`blank-${i}`} />
                ))}
                {Array.from({ length: days }, (_, i) => {
                  const day =
                    calendarMonth + "-" + String(i + 1).padStart(2, "0");
                  const count = filtered.filter(
                    (w) => localDate(w.startedAt) === day,
                  ).length;
                  return (
                    <button
                      key={day}
                      className={`${count ? "trained" : ""} ${day === localDate() ? "current" : ""}`}
                      aria-label={`${dateLabel(day)} · ${count} ${count === 1 ? "workout" : "workouts"}`}
                      aria-pressed={selected === day}
                      onClick={() => setSelected(day)}
                    >
                      {i + 1}
                      {count > 1 && <small>{count}</small>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <div className="history-list" ref={list}>
            {[...groups].map(([day, sessions]) => (
              <section
                className="history-day-group"
                key={day}
                aria-label={dateLabel(day)}
              >
                <div className="history-day-heading">
                  <h3>
                    <time dateTime={day}>
                      {day === localDate()
                        ? `Today · ${dateLabel(day)}`
                        : dateLabel(day)}
                    </time>
                  </h3>
                  {sessions.length > 1 && (
                    <small>{sessions.length} sessions</small>
                  )}
                </div>
                {sessions.map((w) => (
                  <HistorySessionRow
                    key={w.id}
                    workout={w}
                    state={state}
                    selected={wide ? preview?.id === w.id : undefined}
                    onOpen={() => wide ? setSelectedWorkout(w.id) : detail(w)}
                  />
                ))}
              </section>
            ))}
          </div>
          {mode === "sessions" && (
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
          )}
          {!shown.length && (
            <Empty
              title={
                mode === "calendar"
                  ? dateLabel(selected)
                  : state.workouts.length
                    ? "No matching workouts"
                    : "Your first workout starts here"
              }
              text={
                mode === "calendar"
                  ? "No matching workouts on this date."
                  : "Try a different exercise or month."
              }
              action={
                mode === "calendar" && selected <= localDate() ? (
                  <button
                    className="btn secondary"
                    onClick={() => onLog(selected)}
                  >
                    <Plus size={16} />
                    Log workout on this date
                  </button>
                ) : (
                  <button
                    className="btn secondary"
                    onClick={() => {
                      setQuery("");
                      setSessionMonth("");
                      setMode("sessions");
                      setPageIndex(0);
                    }}
                  >
                    Show all workouts
                  </button>
                )
              }
            />
          )}
        </div>
        {preview && renderDetail(preview)}
      </section>
      {more && (
        <Modal title="History actions" onClose={() => setMore(false)}>
          <div className="history-menu-actions">
            <button
              className="btn secondary"
              onClick={() => action(onStepHistory)}
            >
              <Footprints size={16} />
              Step history
            </button>
            <button className="btn secondary" onClick={() => action(start)}>
              <Play size={16} />
              Start live workout
            </button>
            <button className="btn secondary" onClick={() => action(onImport)}>
              <Upload size={16} />
              Import history
            </button>
            <button
              className="btn secondary"
              onClick={() =>
                action(() => {
                  const today = localDate();
                  if (mode === "calendar") {
                    setMonth(today.slice(0, 7));
                    setSelected(today);
                  } else {
                    setSessionMonth(sessionMonth ? "" : today.slice(0, 7));
                  }
                  setPageIndex(0);
                })
              }
            >
              <CalendarDays size={16} />
              {mode === "sessions" && sessionMonth ? "All dates" : "This month"}
            </button>
            {!!state.deletedWorkouts?.length && (
              <button
                className="btn secondary"
                onClick={() => action(onDeleted)}
              >
                Recently deleted ({state.deletedWorkouts.length})
              </button>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
