"use client";
import { useId, useMemo, useState } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import type { AppState, Exercise, Workout } from "@/lib/model";
import { overallBodyweightStrength } from "@/lib/overall-strength";
import { weeklyWorkCapacity } from "@/lib/session-performance";
import { periodAnalysis, type TrainingPeriod } from "@/lib/training-overview";
import { getBodyweightUnit, toDisplay, unitLabel } from "@/lib/units";
import { localDate } from "@/lib/training";
import { addDays } from "@/lib/planning";
import HistorySessionRow from "./history-session-row";
import TrainingHeatmap from "./training-heatmap";
import { num } from "./ui";

type Point = { date: string; value: number; segment?: number };
const calendarPageDays = 28;

/** A summary of real observations, including gaps between comparison segments. */
function MiniTrend({
  points,
  label,
  kind,
}: {
  points: Point[];
  label: string;
  kind: "weight" | "strength" | "work";
}) {
  if (!points.length)
    return (
      <span className="progress-mini-empty">No readings in this period</span>
    );
  const first = Date.parse(points[0].date),
    last = Date.parse(points.at(-1)!.date);
  const values = points.map((p) => p.value),
    min = Math.min(...values),
    max = Math.max(...values),
    range = max - min || 1;
  const x = (p: Point) =>
    first === last
      ? 110
      : 8 + ((Date.parse(p.date) - first) / (last - first)) * 204;
  const y = (p: Point) =>
    max === min ? 24 : 42 - ((p.value - min) / range) * 32;
  return (
    <svg
      className={`progress-mini-trend ${kind}`}
      viewBox="0 0 220 50"
      role="img"
      aria-label={label}
      preserveAspectRatio="none"
    >
      {[...new Set(points.map((p) => p.segment ?? 0))].map((segment) => (
        <polyline
          key={segment}
          fill="none"
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
          points={points
            .filter((p) => (p.segment ?? 0) === segment)
            .map((p) => `${x(p)},${y(p)}`)
            .join(" ")}
        />
      ))}
      {points.map((p, i) => (
        <circle
          key={`${p.date}-${i}`}
          cx={x(p)}
          cy={y(p)}
          r={points.length === 1 ? 3 : 2}
        >
          <title>
            {p.date}: {num(p.value, 2)}
          </title>
        </circle>
      ))}
    </svg>
  );
}
export default function ProgressOverview({
  state,
  exercises,
  period,
  onSelect,
  onWorkout,
}: {
  state: AppState;
  exercises: Exercise[];
  period: TrainingPeriod;
  onSelect: (tab: "strength" | "activity") => void;
  onWorkout: (workout: Workout) => void;
}) {
  const sessionsId = useId();
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [calendarPage, setCalendarPage] = useState(0);
  const { strength, weekly, activity } = useMemo(
    () => ({
      strength: overallBodyweightStrength(state, exercises, period),
      weekly: weeklyWorkCapacity(state, exercises, period),
      activity: periodAnalysis(state, exercises, period),
    }),
    [state, exercises, period],
  );
  const work = weekly.current;
  const unit = getBodyweightUnit(state.settings);
  const percent = (n: number | null) =>
    n === null ? "—" : `${n > 0 ? "+" : ""}${num(n, 1)}%`;
  const workoutsByDay = new Map<string, Workout[]>();
  for (const workout of activity.history) {
    const date = localDate(workout.startedAt);
    const sameDay = workoutsByDay.get(date) ?? [];
    sameDay.push(workout);
    workoutsByDay.set(date, sameDay);
  }
  const visibleThrough = addDays(activity.through, -calendarPage * calendarPageDays);
  const pageStart = addDays(visibleThrough, 1 - calendarPageDays);
  const visibleFrom = pageStart > activity.from ? pageStart : activity.from;
  const sessions = selectedDay ? (workoutsByDay.get(selectedDay) ?? []) : [];
  function changeCalendarPage(page: number) {
    setCalendarPage(page);
    setSelectedDay(null);
  }
  const formatDate = (date: string) =>
    new Date(date + "T12:00:00").toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
  const rangeLabel = (bucket: { from: string; through: string }) =>
    bucket.from === bucket.through
      ? formatDate(bucket.from)
      : `${formatDate(bucket.from)} – ${formatDate(bucket.through)}`;
  const bodyPoints = strength.weights.map((p) => ({
    date: p.date,
    value: toDisplay(p.weight, unit),
  }));
  const strengthPoints = strength.strength.map((p) => ({
    date: p.date,
    value: p.index - 100,
    segment: p.segment,
  }));
  const workPoints = weekly.weeks.map((w) => ({
    date: w.start,
    value: w.current.volume,
  }));
  return (
    <div className="visual-progress-overview">
      <div
        className="progress-overview-tiles"
        role="group"
        aria-label="Progress at a glance"
      >
        <button
          onClick={() => onSelect("strength")}
          title="View bodyweight trend"
        >
          <div>
            <span>7-day weight</span>
            <ArrowUpRight size={14} />
          </div>
          <strong>
            {strength.average === null
              ? "—"
              : `${num(toDisplay(strength.average, unit), 1)} `}
            <small>{strength.average === null ? "" : unitLabel(unit)}</small>
          </strong>
          <MiniTrend
            points={bodyPoints}
            label={`Bodyweight readings in ${unitLabel(unit)}. ${bodyPoints.length} dates.`}
            kind="weight"
          />
          <small>{strength.averageDays} of 7 days logged</small>
        </button>
        <button
          onClick={() => onSelect("strength")}
          title="View overall strength trend"
        >
          <div>
            <span>Strength</span>
            <ArrowUpRight size={14} />
          </div>
          <strong>{percent(strength.strengthChange)}</strong>
          <MiniTrend
            points={strengthPoints}
            label={`Recorded strength change from baseline. ${strengthPoints.length} training dates.`}
            kind="strength"
          />
          <small>{strength.cohort.length} matched lifts</small>
        </button>
        <button
          onClick={() => onSelect("activity")}
          title="View weekly work capacity"
        >
          <div>
            <span>Weekly work</span>
            <ArrowUpRight size={14} />
          </div>
          <strong>{percent(work.change)}</strong>
          <MiniTrend
            points={workPoints}
            label={`Recorded weekly load times repetitions. ${workPoints.length} weeks.`}
            kind="work"
          />
          <small>
            {work.change === null
              ? "Baseline building"
              : "vs same days last week"}
          </small>
        </button>
      </div>
      <section
        className="card progress-rhythm"
        aria-label="Training activity overview"
      >
        <div className="progress-rhythm-heading">
          <div>
            <h2>Training calendar</h2>
            <p>{rangeLabel(activity)}</p>
          </div>
          <button
            className="text-btn"
            title="View activity details"
            onClick={() => onSelect("activity")}
          >
            Details
            <ChevronRight size={15} />
          </button>
        </div>
        <div className="progress-rhythm-stats">
          <strong>
            {activity.current.workouts}
            <small>{activity.current.workouts === 1 ? "workout" : "workouts"}</small>
          </strong>
          <span>{activity.current.days} {activity.current.days === 1 ? "training day" : "training days"}</span>
          <span>{num(activity.current.duration)} min logged</span>
        </div>
        <div className="training-heatmap">
          {(pageStart > activity.from || calendarPage > 0) && (
            <div className="training-heatmap-nav">
              <button type="button" className="icon-btn" aria-label="Earlier training days"
                disabled={pageStart <= activity.from} onClick={() => changeCalendarPage(calendarPage + 1)}>
                <ChevronLeft size={16} />
              </button>
              <span aria-live="polite">{rangeLabel({ from: visibleFrom, through: visibleThrough })}</span>
              <button type="button" className="icon-btn" aria-label="Later training days"
                disabled={calendarPage === 0} onClick={() => changeCalendarPage(calendarPage - 1)}>
                <ChevronRight size={16} />
              </button>
            </div>
          )}
          <TrainingHeatmap
            from={visibleFrom}
            through={visibleThrough}
            workoutCount={(date) => workoutsByDay.get(date)?.length ?? 0}
            onDay={(date) => setSelectedDay((previous) => previous === date ? null : date)}
            selectedDay={selectedDay}
            controls={sessionsId}
          />
        </div>
        <div
          id={sessionsId}
          className="progress-rhythm-sessions"
          hidden={!selectedDay}
        >
          {selectedDay && (
            <>
              <h3 aria-live="polite">
                {formatDate(selectedDay)} · {sessions.length}{" "}
                {sessions.length === 1 ? "workout" : "workouts"}
              </h3>
              {sessions.map((workout) => (
                <HistorySessionRow
                  key={workout.id}
                  workout={workout}
                  state={state}
                  showDate
                  onOpen={() => onWorkout(workout)}
                />
              ))}
            </>
          )}
        </div>
        {!activity.current.workouts && (
          <p className="fineprint">
            Your completed workouts will appear here.
          </p>
        )}
      </section>
    </div>
  );
}
