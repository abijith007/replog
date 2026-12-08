"use client";
import { useEffect, useMemo, useState, useId } from "react";
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronRight,
  Flag,
  Plus,
  Play,
  MoreHorizontal,
} from "lucide-react";
import type { AppState, Exercise, Workout } from "@/lib/model";
import { getBodyweightUnit, getReportUnit, unitLabel } from "@/lib/units";
import {
  localDate,
  toDisplay,
  volume,
  weekStart,
  workSets,
} from "@/lib/training";
import { performanceEligible } from "@/lib/workout-context";
import { nextPlannedSession } from "@/lib/planning";
import { todayWorkoutSummary } from "@/lib/today-workout";
import { homeTrainingFocus } from "@/lib/home-training-focus";
import {
  muscleExerciseLogs,
  weeklyMuscleAnalysis,
} from "@/lib/training-overview";
import {
  overallBodyweightStrength,
  strengthPresentation,
} from "@/lib/overall-strength";
import { stepSummary } from "@/lib/steps";
import type { User } from "./auth-screen";
import type { Muscle } from "./muscle-figure";
import MuscleLogDetails from "./muscle-log-details";
import WorkoutHighlight from "./workout-highlight";
import HomeSections from "./home-sections";
import { TrainingCalendar } from "./training-calendar";
import TrainingHeatmap from "./training-heatmap";
import { Modal, MuscleFigure, num } from "./ui";

export function weeklyVolumes(s: AppState, weeks = 8) {
  const start = weekStart();
  start.setDate(start.getDate() - (weeks - 1) * 7);
  return Array.from({ length: weeks }, (_, i) => {
    const d = new Date(start);
    d.setDate(d.getDate() + i * 7);
    const end = new Date(d);
    end.setDate(end.getDate() + 7);
    return {
      label: d.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
      }),
      value: s.workouts
        .filter(
          (w) => new Date(w.startedAt) >= d && new Date(w.startedAt) < end,
        )
        .reduce(
          (v, w) => v + toDisplay(volume(w), getReportUnit(s.settings)),
          0,
        ),
    };
  });
}
export function records(s: AppState, exercises: Exercise[]) {
  return exercises
    .filter((e) => e.tracking !== "cardio" && !e.timed)
    .map((e) => {
      const candidates = s.workouts
        .filter(performanceEligible)
        .flatMap((w) =>
          w.exercises
            .filter((x) => x.exerciseId === e.id)
            .flatMap((x) =>
              x.sets
                .filter((x) => x.done && x.kind !== "warmup")
                .map((set) => ({ ...set, date: w.startedAt })),
            ),
        );
      const best = candidates.sort(
        (a, b) => b.weight - a.weight || b.reps - a.reps,
      )[0];
      return best ? { exercise: e, ...best } : null;
    })
    .filter((x): x is NonNullable<typeof x> => !!x)
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** Miniatures summarize real observations; missing days stay empty, never zero. */
function MiniBars({ values }: { values: (number | null)[] }) {
  const max = Math.max(1, ...values.map((v) => v ?? 0));
  return (
    <span className="home-mini-bars" aria-hidden="true">
      {values.map((value, i) => (
        <i
          key={i}
          className={value === null ? "missing" : ""}
          style={{
            height:
              value === null ? "3px" : `${Math.max(8, (value / max) * 100)}%`,
          }}
        />
      ))}
    </span>
  );
}
function Sparkline({
  points,
}: {
  points: { date: string; value: number; segment?: number }[];
}) {
  const values = points.map((p) => p.value);
  if (!values.length)
    return <span className="home-spark-empty" aria-hidden="true" />;
  const min = Math.min(...values),
    span = Math.max(...values) - min;
  const first = Date.parse(points[0].date),
    days = Date.parse(points.at(-1)!.date) - first;
  const xy = points.map((p) => ({
    x: days ? 4 + ((Date.parse(p.date) - first) / days) * 112 : 60,
    y: span ? 29 - ((p.value - min) / span) * 23 : 17,
  }));
  return (
    <svg className="home-sparkline" viewBox="0 0 120 34" aria-hidden="true">
      {xy.map((p, i) => (
        <g key={i}>
          {i > 0 && points[i].segment === points[i - 1].segment && (
            <path d={`M${xy[i - 1].x},${xy[i - 1].y}L${p.x},${p.y}`} />
          )}
          <circle cx={p.x} cy={p.y} r="2.5" />
        </g>
      ))}
    </svg>
  );
}

export default function Dashboard({
  state: s,
  exercises,
  start,
  nav,
  detail,
  day,
  loadDemo,
  editPlan,
  logWorkout,
  onInsights,
  onSteps,
  onBodyweight,
}: {
  user: User;
  state: AppState;
  exercises: Exercise[];
  start: (id?: string, plannedSessionId?: string) => void;
  nav: (s: string) => void;
  detail: (w: Workout) => void;
  day: (d: string) => void;
  loadDemo: () => void;
  editPlan: () => void;
  logWorkout: () => void;
  onInsights: () => void;
  onSteps: (view?: "log" | "trends") => void;
  onBodyweight: () => void;
}) {
  const [now, setNow] = useState(() => new Date());
  const [moreActions, setMoreActions] = useState(false);
  const [muscleOverview, setMuscleOverview] = useState(false);
  const actionsId = useId();
  const [selectedMuscle, setSelectedMuscle] = useState<Muscle | "">("");
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);
  const todayDate = localDate(now),
    week = weekStart(now);
  const weekDates = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(week);
    date.setDate(date.getDate() + i);
    return localDate(date);
  });
  const realHistory = s.workouts.filter(
    (w) => !w.sample && localDate(w.startedAt) <= todayDate,
  );
  const weekly = realHistory.filter(
    (w) => localDate(w.startedAt) >= weekDates[0],
  );
  const today = todayWorkoutSummary(s.workouts, now);
  const nextSession = nextPlannedSession(s, now);
  const next = s.draft
    ? s.routines.find((r) => r.id === s.draft!.routineId)
    : (nextSession?.routine ?? s.routines[0]);
  const steps = stepSummary(s, todayDate),
    reportUnit = getReportUnit(s.settings),
    weightUnit = getBodyweightUnit(s.settings);
  const strength = useMemo(
    () => overallBodyweightStrength(s, exercises, 28, now),
    [s, exercises, now],
  );
  const analysis = useMemo(
    () => weeklyMuscleAnalysis(s, exercises, now),
    [s, exercises, now],
  );
  const counts = Object.fromEntries(
    analysis.muscles.map((m) => [m.muscle, m.current]),
  );
  const trained = analysis.muscles.filter((m) => m.current > 0).length;
  const strengthMetric = strengthPresentation(strength);
  const focus = useMemo(
    () =>
      homeTrainingFocus(
        s,
        exercises,
        next?.id,
        now,
        s.draft?.variationId ?? nextSession?.variationId,
      ),
    [s, exercises, next?.id, now, nextSession?.variationId],
  );
  const recent = [...s.workouts]
    .filter((w) => localDate(w.startedAt) <= todayDate)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    .slice(0, 2);
  const goal = s.settings.weeklyGoal;
  const shortDate = (date: string) =>
    new Date(date + "T12:00:00").toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
  const monthStart = localDate(new Date(now.getFullYear(), now.getMonth(), 1));
  const monthEnd = localDate(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  const monthlyWorkoutCounts = new Map<string, number>();
  let monthlyTotal = 0;
  for (const workout of realHistory) {
    const date = localDate(workout.startedAt);
    if (date < monthStart) continue;
    monthlyWorkoutCounts.set(date, (monthlyWorkoutCounts.get(date) ?? 0) + 1);
    monthlyTotal++;
  }
  const renderFocus = (inline = false) => (
    <button
      className={`home-insight-line${inline ? " home-session-focus" : ""}`}
      data-kind={focus.kind}
      title="Review next-session focus"
      onClick={onInsights}
    >
      {!inline && <span className="home-insight-dot" aria-hidden="true" />}
      <span>
        {!inline && <small>Next-session focus</small>}
        <strong>
          {inline && focus.kind === "baseline"
            ? "Build your baseline"
            : inline && next && focus.title.startsWith(`${next.name}: `)
              ? focus.title.slice(next.name.length + 2)
              : focus.title}
        </strong>
        <span className="home-focus-detail">
          {inline && focus.kind === "baseline"
            ? "Log weights and reps to establish your starting point."
            : focus.detail}
        </span>
      </span>
      <ChevronRight size={16} />
    </button>
  );
  return (
    <div className="home-dashboard">
      <div className="intro-row">
        <div>
          <h1>
            Today<span className="green-dot">.</span>
          </h1>
          <span className="date-label">
            <CalendarDays size={15} />
            {now.toLocaleDateString(undefined, {
              weekday: "short",
              month: "short",
              day: "numeric",
            })}
          </span>
        </div>
        <button
          className="btn secondary"
          onClick={logWorkout}
          aria-label={s.manualDraft ? "Continue entry" : "Log workout"}
        >
          <Plus size={16} />
          {s.manualDraft ? "Continue entry" : "Log workout"}
        </button>
      </div>
      <div className="dashboard-top">
        <section
          className={`hero session-card${today ? " completed-session-card" : ""}`}
          aria-label={
            today
              ? "Today's workout summary"
              : s.draft
                ? "Workout in progress"
                : "Next session"
          }
        >
          <div className="session-card-copy">
            <span className="session-card-label">
              {today
                ? today.sessions.length > 1
                  ? `${today.sessions.length} workouts today`
                  : today.latest.injury?.cutShort
                    ? "Today’s workout · Cut short"
                    : "Today’s workout · Completed"
                : s.draft
                  ? "Workout in progress"
                  : "Next session"}
            </span>
            <div className="completed-session-heading">
              {today && (
                <span className="session-card-icon" aria-hidden="true">
                  {today.latest.injury ? (
                    <Flag size={18} />
                  ) : (
                    <Check size={20} />
                  )}
                </span>
              )}
              <h2>
                {today
                  ? today.sessions.length === 1
                    ? today.latest.name
                    : "Today’s training"
                  : (s.draft?.name ?? next?.name ?? "Freestyle workout")}
              </h2>
              {today && (
                <div
                  className="completed-title-actions"
                  onBlur={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget))
                      setMoreActions(false);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") setMoreActions(false);
                  }}
                >
                  <button
                    className="btn lime compact-view-workout"
                    aria-label={
                      today.sessions.length === 1
                        ? "View workout"
                        : "View latest workout"
                    }
                    onClick={() => detail(today.latest)}
                  >
                    View
                    <ChevronRight size={14} />
                  </button>
                  <button
                    className="icon-btn"
                    aria-label="More workout actions"
                    aria-expanded={moreActions}
                    aria-controls={actionsId}
                    onClick={() => setMoreActions(!moreActions)}
                  >
                    <MoreHorizontal size={17} />
                  </button>
                  <div
                    id={actionsId}
                    className="completed-workout-menu"
                    hidden={!moreActions}
                  >
                    <button
                      type="button"
                      aria-label={
                        s.draft
                          ? "Resume workout in progress"
                          : "Start another workout"
                      }
                      onClick={() => {
                        setMoreActions(false);
                        start();
                      }}
                    >
                      <Plus size={15} />
                      {s.draft ? "Resume workout" : "Start another workout"}
                    </button>
                    {today.sessions.length > 1 && (
                      <button type="button" onClick={() => nav("history")}>
                        All of today’s sessions
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
            {today ? (
              <div className="today-workout-metrics">
                <span>{today.exercises} exercises</span>
                <span>{today.sets} sets</span>
                {today.duration !== null && (
                  <span>{Math.round(today.duration / 60)} min</span>
                )}
                {today.cardioMinutes > 0 && (
                  <span>{num(today.cardioMinutes, 1)} min cardio</span>
                )}
              </div>
            ) : (
              <p>
                {s.draft
                  ? `${s.draft.exercises.length} exercises · saved as you log`
                  : `${nextSession?.date ? `${shortDate(nextSession.date)} · ` : ""}${next?.exercises.length ? `${next.exercises.length} exercises` : "Choose exercises when you start"}`}
              </p>
            )}
            {today && (
              <WorkoutHighlight
                workout={today.latest}
                history={s.workouts}
                exercises={exercises}
                unit={reportUnit}
              />
            )}
          </div>
          {!today && (
            <button
              className={`btn lime${s.draft ? " resume-banner" : ""}`}
              aria-label={s.draft ? "Resume workout" : "Start workout"}
              onClick={() => start(next?.id, nextSession?.id)}
            >
              <Play size={16} />
              <span className="home-session-action-full" aria-hidden="true">
                {s.draft ? "Resume workout" : "Start workout"}
              </span>
              <span className="home-session-action-short" aria-hidden="true">
                {s.draft ? "Resume" : "Start"}
              </span>
            </button>
          )}
          {!today && renderFocus(true)}
        </section>
      </div>
      <HomeSections
        compact
        desktopSupplement={(
          <section className="home-panel home-desktop-activity" aria-labelledby="home-activity-title">
            <div className="home-panel-heading">
              <div>
                <h3 id="home-activity-title">Training activity</h3>
                <p>
                  {now.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
                  {` · ${monthlyTotal} ${monthlyTotal === 1 ? "workout" : "workouts"}`}
                </p>
              </div>
              <button className="text-btn" onClick={() => nav("progress")}>
                Progress <ChevronRight size={14} aria-hidden="true" />
              </button>
            </div>
            <div className="training-heatmap">
              <TrainingHeatmap
                from={monthStart}
                through={monthEnd}
                today={todayDate}
                workoutCount={(date) => monthlyWorkoutCounts.get(date) ?? 0}
                onDay={day}
              />
            </div>
          </section>
        )}
        items={[
          {
            id: "metrics",
            title: "At a glance",
            content: (
              <section className="home-metrics" aria-label="At a glance">
                <button
                  className="home-metric home-steps-shortcut"
                  onClick={() => onSteps("log")}
                  aria-label={
                    steps.today === null
                      ? "Log today's steps"
                      : "Edit today's steps"
                  }
                >
                  <span className="home-metric-label">
                    Steps today
                    <Plus size={14} />
                  </span>
                  <strong>
                    {steps.today === null ? "—" : num(steps.today)}
                  </strong>
                  <MiniBars values={steps.days.map((d) => d.steps)} />
                  <span className="home-metric-note">
                    {steps.average === null
                      ? "Tap to log steps"
                      : `${num(steps.average)} · 7-day avg`}
                  </span>
                </button>
                <button
                  className="home-metric home-bodyweight-shortcut"
                  onClick={onBodyweight}
                  aria-label="Log weight"
                >
                  <span className="home-metric-label">
                    Bodyweight
                    <Plus size={14} />
                  </span>
                  <strong>
                    {strength.latest
                      ? num(toDisplay(strength.latest.weight, weightUnit), 1)
                      : "—"}
                    {strength.latest && <small> {unitLabel(weightUnit)}</small>}
                  </strong>
                  <Sparkline
                    points={strength.weights.map((p) => ({
                      date: p.date,
                      value: p.weight,
                    }))}
                  />
                  <span className="home-metric-note">
                    {strength.latest
                      ? `Last logged ${shortDate(strength.latest.date)}`
                      : "Tap to log weight"}
                  </span>
                </button>
                <button
                  className="home-metric home-strength-metric"
                  onClick={() => nav("progress")}
                  aria-label="View overall strength progress"
                >
                  <span className="home-metric-label">
                    {strengthMetric.label}
                    <ChevronRight size={13} />
                  </span>
                  <strong>
                    {strengthMetric.change !== null
                      ? `${strengthMetric.change! > 0 ? "+" : ""}${num(strengthMetric.change!, 1)}%`
                      : "—"}
                  </strong>
                  <Sparkline
                    points={strength.strength.map((p) => ({
                      date: p.date,
                      value: p.index,
                      segment: p.segment,
                    }))}
                  />
                  <span className="home-metric-note">
                    {strengthMetric.status}
                  </span>
                </button>
              </section>
            ),
          },
          {
            id: "insight",
            title: "Next-session focus",
            content: renderFocus(),
          },
          {
            id: "calendar",
            title: "Weekly overview",
            content: (
              <section
                className="home-panel home-week-overview"
                aria-label="Weekly overview"
              >
                <div className="home-week-visuals">
                  <button
                    className="home-week-goal"
                    onClick={editPlan}
                    aria-label={`${weekly.length} of ${goal} workouts this week. Edit weekly plan`}
                  >
                    <span>
                      Weekly goal <ChevronRight size={13} />
                    </span>
                    <strong>
                      {weekly.length}
                      <small> / {goal}</small>
                    </strong>
                    <progress
                      max={goal}
                      value={Math.min(weekly.length, goal)}
                      aria-label="Weekly workout goal"
                    />
                    <small>
                      {weekly.length >= goal
                        ? "Goal reached"
                        : `${goal - weekly.length} to your goal`}
                    </small>
                  </button>
                  <button
                    className="home-mini-muscles"
                    onClick={() => setMuscleOverview(true)}
                    aria-label={`Muscles trained this week: ${trained} of ${analysis.muscles.length}. Open muscle map`}
                  >
                    <span className="home-mini-map" aria-hidden="true">
                      <MuscleFigure
                        counts={counts}
                        showControls={false}
                        interactive={false}
                      />
                    </span>
                    <span>
                      <strong>
                        {trained}/{analysis.muscles.length} groups
                      </strong>
                      <small>
                        Muscles this week <ChevronRight size={12} />
                      </small>
                    </span>
                  </button>
                </div>
                <TrainingCalendar
                  compact
                  state={s}
                  day={day}
                  onEdit={editPlan}
                  now={now}
                />
              </section>
            ),
          },
          {
            id: "recent",
            title: "Recent workouts",
            content: (
              <section className="home-panel home-recent-panel">
                <div className="home-panel-heading">
                  <h3>Recent workouts</h3>
                  <button className="text-btn" onClick={() => nav("history")}>
                    See all
                    <ChevronRight size={14} />
                  </button>
                </div>
                {recent.length ? (
                  <div className="home-recent-list">
                    {recent.map((w) => (
                      <button key={w.id} onClick={() => detail(w)}>
                        <span className="home-recent-date">
                          <b>{new Date(w.startedAt).getDate()}</b>
                          {new Date(w.startedAt).toLocaleDateString(undefined, {
                            month: "short",
                          })}
                        </span>
                        <span className="home-recent-copy">
                          <strong>{w.name}</strong>
                          <small>
                            {w.injury?.cutShort
                              ? "Cut short · "
                              : w.injury
                                ? "Pain noted · "
                                : ""}
                            {workSets(w).length} sets
                            {w.durationRecorded !== false
                              ? ` · ${Math.round(w.duration / 60)} min`
                              : ""}
                            {w.sample ? " · Sample" : ""}
                          </small>
                        </span>
                        <ChevronRight size={16} />
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="home-recent-empty">
                    <p>Your completed sessions will appear here.</p>
                    <button className="text-btn" onClick={loadDemo}>
                      Explore sample workouts
                      <ArrowRight size={14} />
                    </button>
                  </div>
                )}
              </section>
            ),
          },
        ].filter((item) => item.id !== "insight" || Boolean(today))}
      />
      {(selectedMuscle || muscleOverview) && (
        <Modal
          title={
            selectedMuscle
              ? `${selectedMuscle} this week`
              : "Muscles trained this week"
          }
          subtitle={`${shortDate(weekDates[0])} – ${shortDate(weekDates[6])} · Completed working sets`}
          onClose={() => {
            setSelectedMuscle("");
            setMuscleOverview(false);
          }}
        >
          {muscleOverview && (
            <MuscleFigure
              counts={counts}
              selected={selectedMuscle}
              onSelect={setSelectedMuscle}
              showControls={false}
            />
          )}
          {selectedMuscle && (
            <MuscleLogDetails
              key={selectedMuscle}
              muscle={selectedMuscle}
              entries={muscleExerciseLogs(
                analysis.history,
                exercises,
                selectedMuscle,
              )}
              unit={reportUnit}
            />
          )}
        </Modal>
      )}
    </div>
  );
}
