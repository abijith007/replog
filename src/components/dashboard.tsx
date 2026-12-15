"use client";
import ManualEntryActions from "./manual-entry-actions";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Repeat2,
  Flag,
  Play,
} from "lucide-react";
import type { AppState, Exercise, Workout } from "@/lib/model";
import { getReportUnit, unitLabel } from "@/lib/units";
import {
  localDate,
  toDisplay,
  volume,
  weekStart,
  workSets,
} from "@/lib/training";
import { performanceEligible } from "@/lib/workout-context";
import { RecordBadge } from "./finish-recap";
import HomeTrends from "./home-trends";
import { nextPlannedSession, planningFor } from "@/lib/planning";
import { todayWorkoutSummary } from "@/lib/today-workout";
import { homeTrainingFocus } from "@/lib/home-training-focus";
import {
  muscleExerciseLogs,
  weeklyMuscleAnalysis,
  workoutRecords,
} from "@/lib/training-overview";
import type { User } from "./auth-screen";
import type { Muscle } from "./muscle-figure";
import MuscleLogDetails from "./muscle-log-details";
import HomeSections from "./home-sections";
import InjuryRecovery from "./injury-recovery";
import { useWorkoutPosition } from "./use-workout-position";
import { workoutResumeSummary } from "@/lib/workout-resume";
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
  onDiscardEntry,
  onInsights,
  onSteps,
  onBodyweight,
  onStrength,
  onUpdate,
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
  onDiscardEntry: () => void;
  logWorkout: () => void;
  onInsights: () => void;
  onSteps: (view?: "log" | "trends") => void;
  onBodyweight: (history?: boolean) => void;
  onStrength: () => void;
  onUpdate: (fn: (state: AppState) => AppState) => void;
}) {
  const [now, setNow] = useState(() => new Date());
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [muscleOverview, setMuscleOverview] = useState(false);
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
  const cursor = useWorkoutPosition(s.draft);
  const resume = workoutResumeSummary(s.draft, exercises, cursor.position);
  const rotating = !!planningFor(s, now).rotationStartRoutineId;
  const nextSession = nextPlannedSession(s, now);
  const next = s.draft
    ? s.routines.find((r) => r.id === s.draft!.routineId)
    : (nextSession?.routine ?? s.routines[0]);
  const reportUnit = getReportUnit(s.settings);
  const analysis = useMemo(
    () => weeklyMuscleAnalysis(s, exercises, now),
    [s, exercises, now],
  );
  const counts = Object.fromEntries(
    analysis.muscles.map((m) => [m.muscle, m.current]),
  );
  const trained = analysis.muscles.filter((m) => m.current > 0).length;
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
    .filter((w) => w.id !== today?.latest.id)
    .slice(0, 2);
  const recordCount = (w: Workout) => workoutRecords(w, s.workouts).length;
  const goal = s.settings.weeklyGoal;
  const shortDate = (date: string) =>
    new Date(date + "T12:00:00").toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
  const monthStart = localDate(new Date(now.getFullYear(), now.getMonth(), 1));
  const monthEnd = localDate(
    new Date(now.getFullYear(), now.getMonth() + 1, 0),
  );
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
        {focus.kind === "review" && (
          <span className="home-focus-detail">{focus.detail}</span>
        )}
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
        <ManualEntryActions
          draft={s.manualDraft}
          onOpen={logWorkout}
          onDiscard={onDiscardEntry}
        />
      </div>
      <HomeSections
        compact
        desktopSupplement={
          <section
            className="home-panel home-desktop-activity"
            aria-labelledby="home-activity-title"
          >
            <div className="home-panel-heading">
              <div>
                <h3 id="home-activity-title">Training activity</h3>
                <p>
                  {now.toLocaleDateString(undefined, {
                    month: "long",
                    year: "numeric",
                  })}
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
        }
        featured={
          <div className="dashboard-top" data-active-session={!!s.draft}>
            {today ? (
              <section
                className="home-recap"
                aria-label="Today's workout summary"
              >
                <button
                  onClick={() => detail(today.latest)}
                  aria-label={
                    today.sessions.length === 1
                      ? "View workout"
                      : "View latest workout"
                  }
                >
                  <span
                    className="recap-status"
                    data-flag={!!today.latest.injury}
                    aria-hidden="true"
                  >
                    {today.latest.injury ? (
                      <Flag size={17} />
                    ) : (
                      <Check size={19} />
                    )}
                  </span>
                  <span className="recap-copy">
                    <span className="recap-title">
                      <strong>
                        {today.sessions.length === 1
                          ? today.latest.name
                          : `${today.sessions.length} workouts today`}
                      </strong>
                      <small>
                        {today.latest.injury?.cutShort
                          ? "Cut short"
                          : today.latest.injury
                            ? "Pain noted"
                            : "Completed"}
                      </small>
                    </span>
                    <span className="recap-metrics">
                      <span>
                        {today.exercises}{" "}
                        {today.exercises === 1 ? "exercise" : "exercises"}
                      </span>
                      <span>
                        {today.sets} {today.sets === 1 ? "set" : "sets"}
                      </span>
                      {today.duration !== null && (
                        <span>{Math.round(today.duration / 60)} min</span>
                      )}
                      {today.cardioMinutes > 0 && (
                        <span>{num(today.cardioMinutes, 1)} min cardio</span>
                      )}
                    </span>
                  </span>
                  <span className="home-recap-end">
                    {today.sessions.length === 1 && (
                      <RecordBadge count={recordCount(today.latest)} />
                    )}
                    <ChevronRight size={18} aria-hidden="true" />
                  </span>
                </button>
              </section>
            ) : (
              <section
                className="hero session-card"
                aria-label={s.draft ? "Workout in progress" : "Next session"}
              >
                <div className="session-card-copy">
                  <span className="session-card-label">
                    {s.draft
                      ? "Workout in progress"
                      : rotating
                        ? "Next in rotation"
                        : "Next session"}
                  </span>
                  <div className="completed-session-heading">
                    <h2>
                      {s.draft?.name ?? next?.name ?? "Freestyle workout"}
                    </h2>
                  </div>
                  <p>
                    {s.draft
                      ? resume
                        ? `${resume.label} · ${resume.completed}/${resume.total} sets logged`
                        : `${s.draft.exercises.length} exercises · saved as you log`
                      : next?.exercises.length
                        ? `${next.exercises.length} exercises · ${next.exercises.reduce((n, e) => n + e.sets, 0)} sets`
                        : "Choose exercises when you start"}
                  </p>
                </div>
                <button
                  className={`btn lime${s.draft ? " resume-banner" : ""}`}
                  aria-label={s.draft ? "Resume workout" : "Start workout"}
                  onClick={() => start(next?.id, nextSession?.id)}
                >
                  <Play size={16} />
                  <span className="home-session-action-full" aria-hidden="true">
                    {s.draft ? "Resume workout" : "Start workout"}
                  </span>
                  <span
                    className="home-session-action-short"
                    aria-hidden="true"
                  >
                    {s.draft ? "Resume" : "Start"}
                  </span>
                </button>
                {s.draft && resume && (
                  <div
                    className="home-session-set-visual"
                    aria-label={`${resume.completed} of ${resume.total} sets logged`}
                  >
                    <div aria-hidden="true">
                      {s.draft.exercises.map((entry) => (
                        <span key={entry.exerciseId}>
                          <i
                            style={{
                              width: `${(entry.sets.filter((row) => row.done).length / Math.max(1, entry.sets.length)) * 100}%`,
                            }}
                          />
                        </span>
                      ))}
                    </div>
                    <small>
                      {resume.completed}/{resume.total} sets
                    </small>
                  </div>
                )}
              </section>
            )}
            {today && (s.draft || today.sessions.length > 1) && (
              <div className="home-completed-next">
                {today.sessions.length > 1 && (
                  <button className="text-btn" onClick={() => nav("history")}>
                    All today’s sessions
                  </button>
                )}
                {s.draft && (
                  <button
                    className="btn primary"
                    aria-label="Resume workout in progress"
                    onClick={() => start()}
                  >
                    <Play size={14} />
                    Resume workout
                  </button>
                )}
              </div>
            )}
          </div>
        }
        beforeCustomize={
          <InjuryRecovery state={s} onUpdate={onUpdate} compact />
        }
        items={[
          {
            id: "metrics",
            title: "At a glance",
            content: (
              <HomeTrends
                state={s}
                exercises={exercises}
                now={now}
                onSteps={() => onSteps("log")}
                onBodyweight={onBodyweight}
                onStrength={onStrength}
              />
            ),
          },
          {
            id: "insight",
            title: "Next-session focus",
            content:
              rotating && nextSession && !s.draft && focus.kind !== "review" ? (
                <button
                  className="home-rotation"
                  onClick={() => nav("routines")}
                >
                  <Repeat2 size={18} />
                  <span>
                    <strong>{nextSession.routine.name}</strong>
                    <small>
                      Next in rotation · {nextSession.routine.exercises.length}{" "}
                      exercises
                    </small>
                  </span>
                  <ChevronRight size={16} />
                </button>
              ) : (
                renderFocus()
              ),
          },
          {
            id: "calendar",
            title: "Weekly overview",
            content: (
              <section
                className="home-panel home-week-overview"
                aria-label="Weekly overview"
              >
                <button
                  className="home-week-toggle"
                  aria-label="Weekly calendar"
                  aria-expanded={calendarOpen}
                  onClick={() => setCalendarOpen(!calendarOpen)}
                >
                  <strong>This week</strong>
                  <span>
                    {shortDate(weekDates[0])} – {shortDate(weekDates[6])}
                    {calendarOpen ? (
                      <ChevronDown size={15} />
                    ) : (
                      <ChevronRight size={15} />
                    )}
                  </span>
                </button>
                <div className="home-week-visuals">
                  <button
                    className="home-week-goal"
                    onClick={editPlan}
                    title="Edit weekly plan"
                  >
                    <span>Weekly goal</span>
                    <strong>
                      {weekly.length}
                      <small>/{goal}</small>
                    </strong>
                    <svg
                      className="home-goal-ring"
                      viewBox="0 0 80 80"
                      aria-hidden="true"
                    >
                      <circle cx="40" cy="40" r="33" pathLength="100" />
                      <circle
                        cx="40"
                        cy="40"
                        r="33"
                        pathLength="100"
                        strokeDasharray={`${Math.min(weekly.length / goal, 1) * 100} 100`}
                        transform="rotate(-90 40 40)"
                      />
                    </svg>
                    <progress
                      className="home-goal-accessible"
                      max={goal}
                      value={Math.min(weekly.length, goal)}
                      aria-label="Weekly workout goal"
                    />
                    <small>
                      {weekly.length >= goal
                        ? "Goal reached"
                        : `${goal - weekly.length} to go`}
                    </small>
                  </button>
                  <button
                    className="home-mini-muscles"
                    onClick={() => setMuscleOverview(true)}
                    title="Open muscle map"
                  >
                    <span className="home-mini-map" aria-hidden="true">
                      <MuscleFigure
                        counts={counts}
                        showControls={false}
                        interactive={false}
                      />
                    </span>
                    <span className="home-muscle-count">
                      <strong>
                        {trained}/{analysis.muscles.length} groups
                      </strong>
                      <small>Muscles this week</small>
                    </span>
                    <ChevronRight size={15} aria-hidden="true" />
                  </button>
                </div>
                {!calendarOpen && (
                  <nav
                    className="home-week-strip"
                    aria-label="This week's training days"
                  >
                    {weekDates.map((date) => {
                      const count = weekly.filter(
                        (w) => localDate(w.startedAt) === date,
                      ).length;
                      const planned =
                        !rotating && count === 0 && nextSession?.date === date;
                      const dayDate = new Date(date + "T12:00:00");
                      const weekday = dayDate.toLocaleDateString(undefined, {
                        weekday: "short",
                      });
                      return (
                        <button
                          key={date}
                          aria-current={date === todayDate ? "date" : undefined}
                          onClick={() => day(date)}
                        >
                          <span>{weekday}</span>{" "}
                          <strong data-done={count > 0}>
                            {dayDate.getDate()}
                          </strong>
                          <span className="sr-only">
                            {` · ${count} ${count === 1 ? "workout" : "workouts"}${planned ? ` · ${nextSession.routine.name} planned` : ""} · Open calendar day`}
                          </span>
                          <i
                            aria-hidden="true"
                            data-trained={count > 0}
                            data-next-planned={planned}
                          >
                            {count > 1 ? count : ""}
                          </i>
                        </button>
                      );
                    })}
                  </nav>
                )}
                {calendarOpen && (
                  <div className="home-calendar-details">
                    <TrainingCalendar
                      compact
                      state={s}
                      day={day}
                      onEdit={editPlan}
                      now={now}
                    />
                  </div>
                )}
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
                          <strong>
                            {w.name} <RecordBadge count={recordCount(w)} />
                          </strong>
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
                        {volume(w) > 0 && (
                          <small className="home-recent-load">
                            {num(toDisplay(volume(w), reportUnit))}{" "}
                            {unitLabel(reportUnit)}
                          </small>
                        )}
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
        ].filter((item) => {
          if (item.id === "recent" && today && !recent.length) return false;
          return item.id !== "insight" || Boolean(today);
        })}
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
