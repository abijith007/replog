"use client";
import WorkoutHighlight from "./workout-highlight";
import { exerciseLoadLabel } from "@/lib/exercise-load";
import { performanceEligible } from "@/lib/workout-context";
import { useEffect, useState } from "react";
import WeeklyCheckin from "./weekly-checkin";
import { TrainingCalendar } from "./training-calendar";
import { nextPlannedSession } from "@/lib/planning";
import { todayWorkoutSummary } from "@/lib/today-workout";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  ChevronRight,
  Clock3,
  Dumbbell,
  Plus,
  Target,
  TrendingUp,
  Trophy,
  Play,
  Check,
  Footprints,
  Scale,
  Flag,
} from "lucide-react";
import { getReportUnit, unitLabel } from "@/lib/units";
import type { AppState, Exercise, Workout } from "@/lib/model";
import { weeklyMuscleAnalysis } from "@/lib/training-overview";
import {
  volume,
  weekStart,
  workSets,
  localDate,
  toDisplay,
} from "@/lib/training";
import { Chart, Empty, LinkButton, MuscleFigure, Stat, num } from "./ui";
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
import type { User } from "./auth-screen";
import WorkoutFeedCard from "./workout-feed-card";
import { StepsCard } from "./daily-steps";

export default function Dashboard({
  user,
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
  onBodyweight: () => void;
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
}) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);
  const startWeek = weekStart(),
    weekly = s.workouts.filter((w) => new Date(w.startedAt) >= startWeek),
    volumes = weeklyVolumes(s);
  const total = s.workouts.reduce((v, w) => v + volume(w), 0),
    recs = records(s, exercises);
  const nextSession = nextPlannedSession(s, now),
    next = s.draft
      ? s.routines.find((r) => r.id === s.draft!.routineId)
      : (nextSession?.routine ?? s.routines[0]);
  const today = todayWorkoutSummary(s.workouts, now);
  const todaySteps = s.dailySteps?.find(
    (entry) => entry.date === localDate(now),
  )?.steps;
  const reportUnit = getReportUnit(s.settings);
  const muscles = Object.fromEntries(
    weeklyMuscleAnalysis(s, exercises, now).muscles.map((m) => [
      m.muscle,
      m.current,
    ]),
  );
  const topMuscles = Object.entries(muscles)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
  const maxMuscle = Math.max(1, ...Object.values(muscles));
  const percent = Math.min(1, weekly.length / s.settings.weeklyGoal);
  return (
    <>
      <div className="intro-row">
        <div>
          <h1>
            Today<span className="green-dot">.</span>
          </h1>
          <span className="date-label">
            <CalendarDays size={16} />
            {now.toLocaleDateString(undefined, {
              weekday: "short",
              month: "long",
              day: "numeric",
              year: "numeric",
            })}
          </span>
        </div>
        <div className="overview-log-actions">
          <button
            className="btn secondary"
            aria-label="Training insights"
            onClick={onInsights}
          >
            Insights
          </button>
          <button
            className={
              "btn secondary" + (s.manualDraft ? " manual-entry-banner" : "")
            }
            aria-label={s.manualDraft ? "Continue entry" : "Log workout"}
            onClick={logWorkout}
          >
            <Plus size={16} />
            <span className="overview-action-full" aria-hidden="true">
              {s.manualDraft ? "Continue entry" : "Log workout"}
            </span>
            <span className="overview-action-short" aria-hidden="true">
              {s.manualDraft ? "Continue entry" : "Log workout"}
            </span>
          </button>
        </div>
      </div>
      <div className="dashboard-top">
        {today ? (
          <section
            className="hero session-card completed-session-card"
            aria-label="Today's workout summary"
          >
            <div className="session-card-copy">
              <span className="session-card-label">
                {today.sessions.length === 1
                  ? today.latest.injury?.cutShort
                    ? "Today’s workout · Cut short"
                    : "Today’s workout · Completed"
                  : `${today.sessions.length} workouts completed today`}
              </span>
              <div className="completed-session-heading">
                <span className="session-card-icon" aria-hidden="true">
                  {today.latest.injury ? (
                    <Flag size={20} />
                  ) : (
                    <Check size={22} />
                  )}
                </span>
                <h2>
                  {today.sessions.length === 1
                    ? today.latest.name
                    : "Today’s training"}
                </h2>
              </div>
              <div className="today-workout-metrics">
                <span>
                  {today.exercises}{" "}
                  {today.exercises === 1 ? "exercise" : "exercises"}
                </span>
                {today.sets > 0 && <span>{today.sets} working sets</span>}
                {today.volume > 0 && (
                  <span>
                    {num(toDisplay(today.volume, reportUnit))}{" "}
                    {unitLabel(reportUnit)} lifted
                  </span>
                )}
                {today.cardioMinutes > 0 && (
                  <span>{num(today.cardioMinutes, 1)} min cardio</span>
                )}
                {today.duration !== null && (
                  <span>{Math.round(today.duration / 60)} min total</span>
                )}
              </div>
              <WorkoutHighlight
                workout={today.latest}
                history={s.workouts}
                exercises={exercises}
                unit={reportUnit}
              />
            </div>
            <div className="completed-session-actions">
              <button
                className="btn secondary today-another-workout"
                aria-label={
                  s.draft
                    ? "Resume workout in progress"
                    : "Start another workout"
                }
                onClick={() => start()}
              >
                <Plus size={16} />
                {s.draft ? "Resume workout" : "Start another"}
              </button>
              <button className="btn lime" onClick={() => detail(today.latest)}>
                {today.sessions.length === 1 ? "View workout" : "View latest"}
                <ArrowRight size={16} />
              </button>
            </div>
          </section>
        ) : (
          <section
            className="hero session-card"
            aria-label={s.draft ? "Workout in progress" : "Next session"}
          >
            <span className="session-card-icon">
              <Dumbbell size={22} />
            </span>
            <div className="session-card-copy">
              <span className="session-card-label">
                {s.draft ? "Workout in progress" : "Next session"}
              </span>
              <h2>{s.draft?.name ?? next?.name ?? "Freestyle workout"}</h2>
              <p>
                {s.draft ? (
                  `${s.draft.exercises.length} exercises · ${s.draft.exercises.flatMap((e) => e.sets).filter((set) => set.done).length} sets logged`
                ) : (
                  <>
                    {nextSession?.date && (
                      <>
                        Next:{" "}
                        {new Date(
                          nextSession.date + "T12:00:00",
                        ).toLocaleDateString(undefined, {
                          weekday: "short",
                          month: "short",
                          day: "numeric",
                        })}{" "}
                        ·{" "}
                      </>
                    )}
                    {next?.exercises.length
                      ? `${next.exercises.length} exercises`
                      : "Add exercises when you start"}
                  </>
                )}
              </p>
            </div>
            <button
              className={"btn lime" + (s.draft ? " resume-banner" : "")}
              onClick={() => start(next?.id, nextSession?.id)}
            >
              <Play size={16} fill="currentColor" />
              {s.draft ? "Resume workout" : "Start workout"}
              <ArrowRight size={17} />
            </button>
          </section>
        )}
        <div className="today-quick-actions" aria-label="Quick daily entries">
          <button
            className="home-steps-shortcut"
            onClick={() => onSteps("log")}
          >
            <Footprints size={17} aria-hidden="true" />
            <span className="home-steps-label">
              {todaySteps === undefined
                ? "Log today's steps"
                : "Edit today's steps"}
            </span>
            <span className="home-steps-value">
              {todaySteps === undefined ? "Not logged" : num(todaySteps)}
            </span>
            <ChevronRight size={15} aria-hidden="true" />
          </button>
          <button className="home-bodyweight-shortcut" onClick={onBodyweight}>
            <Scale size={17} aria-hidden="true" />
            <span>Log bodyweight</span>
            <ChevronRight size={15} aria-hidden="true" />
          </button>
        </div>
        <section className="card goal-card">
          <div className="card-heading">
            <h3>Weekly goal</h3>
            <span className="soft-icon">
              <Target size={18} />
            </span>
          </div>
          <div className="weekly-goal-visual">
            <div
              className="goal-ring"
              role="progressbar"
              aria-label="Weekly workout goal"
              aria-valuemin={0}
              aria-valuemax={s.settings.weeklyGoal}
              aria-valuenow={Math.min(weekly.length, s.settings.weeklyGoal)}
              aria-valuetext={`${weekly.length} of ${s.settings.weeklyGoal} workouts completed this week`}
            >
              <svg viewBox="0 0 150 150" aria-hidden="true">
                <circle
                  cx="75"
                  cy="75"
                  r="61"
                  fill="none"
                  stroke="#edf0e7"
                  strokeWidth="10"
                />
                <circle
                  cx="75"
                  cy="75"
                  r="61"
                  fill="none"
                  stroke="#5d7b4e"
                  strokeWidth="10"
                  strokeDasharray={`${percent * 383.3} 383.3`}
                  strokeOpacity={percent > 0 ? 1 : 0}
                  strokeLinecap="round"
                  transform="rotate(-90 75 75)"
                />
              </svg>
              <div>
                <strong>
                  {weekly.length}
                  <span> / {s.settings.weeklyGoal}</span>
                </strong>
              </div>
            </div>
            <small className="weekly-goal-caption">this week</small>
          </div>
          <p>
            {weekly.length >= s.settings.weeklyGoal
              ? "Your weekly goal, in the books. Nice work."
              : `${Math.max(0, s.settings.weeklyGoal - weekly.length)} more session${s.settings.weeklyGoal - weekly.length === 1 ? "" : "s"} to reach your goal.`}
          </p>
          <button className="text-btn" onClick={() => nav("settings")}>
            Make it your goal
            <ChevronRight size={14} />
          </button>
        </section>
      </div>
      <div className="home-today-grid">
        <TrainingCalendar state={s} day={day} onEdit={editPlan} now={now} />
      </div>
      <WeeklyCheckin state={s} exercises={exercises} onInsights={onInsights} />
      <div className="home-recent">
        <StepsCard
          state={s}
          onLog={() => onSteps()}
          onInsights={() => onSteps("trends")}
          today={localDate(now)}
          compact
        />
        <section className="card">
          <div className="card-heading">
            <h3>Recent workouts</h3>
            <LinkButton onClick={() => nav("history")}>All workouts</LinkButton>
          </div>
          {!s.workouts.length ? (
            <Empty
              title="Your story starts here"
              text="Finish your first workout and watch your training come together."
              action={
                <button className="text-btn" onClick={loadDemo}>
                  Explore with sample workouts
                  <ArrowUpRight size={14} />
                </button>
              }
            />
          ) : (
            <div className="home-workout-feed">
              {[...s.workouts]
                .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
                .slice(0, 2)
                .map((w) => (
                  <WorkoutFeedCard
                    key={w.id}
                    workout={w}
                    state={s}
                    exercises={exercises}
                    onOpen={() => detail(w)}
                  />
                ))}
            </div>
          )}
        </section>
      </div>
      <details className="overview-summary">
        <summary>
          <strong>Training summary</strong>
          <span>Charts, muscle balance & records</span>
          <ChevronRight size={17} />
        </summary>
        <div className="overview-summary-body">
          <div className="stats-grid">
            <Stat
              label="TOTAL WORKOUTS"
              value={num(s.workouts.length)}
              unit="sessions"
              icon={<Dumbbell size={19} />}
              foot={
                <>
                  <span className="mini-dot" /> Every session counts
                </>
              }
            />
            <Stat
              label="VOLUME LIFTED"
              value={
                toDisplay(total, getReportUnit(s.settings)) >= 10000
                  ? `${num(toDisplay(total, getReportUnit(s.settings)) / 1000, 1)}k`
                  : num(toDisplay(total, getReportUnit(s.settings)))
              }
              unit={unitLabel(getReportUnit(s.settings))}
              icon={<TrendingUp size={19} />}
              foot={<>Across all working sets</>}
            />
            <Stat
              label="TIME INVESTED"
              value={num(
                s.workouts.reduce((n, w) => n + w.duration, 0) / 3600,
                1,
              )}
              unit="hours"
              icon={<Clock3 size={19} />}
              foot={<>Time well spent on yourself</>}
            />
            <Stat
              label="EXERCISE RECORDS"
              value={num(recs.length)}
              unit="movements"
              icon={<Trophy size={19} />}
              foot={
                <>
                  <span className="mini-dot" /> Your best is getting better
                </>
              }
            />
          </div>
          <div className="analytics-grid">
            <section className="card volume-card">
              <div className="card-heading">
                <div>
                  <h3>Weekly training volume</h3>
                  <p>
                    Weekly training volume{" "}
                    <span>· {unitLabel(getReportUnit(s.settings))}</span>
                  </p>
                </div>
                <span className="pill pale">LAST 8 WEEKS</span>
              </div>
              <div className="chart-total">
                {num(volumes.at(-1)?.value ?? 0)}
                <small>{unitLabel(getReportUnit(s.settings))} this week</small>
              </div>
              <Chart
                values={volumes.map((x) => x.value)}
                labels={volumes.map((x) => x.label)}
                unit={unitLabel(getReportUnit(s.settings))}
              />
              <div className="chart-caption">
                <span className="mini-dot" /> Working sets · weight × reps{" "}
                <button onClick={() => nav("progress")}>
                  Explore progress
                  <ArrowUpRight size={14} />
                </button>
              </div>
            </section>
            <section className="card muscles-card">
              <div className="card-heading">
                <div>
                  <h3>Muscle balance</h3>
                  <p>This week · Sun–Sat</p>
                </div>
              </div>
              <div className="muscles-content">
                <MuscleFigure counts={muscles} showControls={false} />
                <div className="muscle-bars">
                  {!topMuscles.length && (
                    <p className="muscle-map-empty">
                      Log working sets to see your muscle balance.
                    </p>
                  )}
                  {topMuscles.map(([name, n], i) => (
                    <div className="muscle-row" key={name}>
                      <div>
                        <span>{name}</span>
                        <b>
                          {n}
                          <small> {n === 1 ? "set" : "sets"}</small>
                        </b>
                      </div>
                      <div className="bar-track">
                        <i
                          style={{
                            width: `${(n / maxMuscle) * 100}%`,
                            opacity: 1 - i * 0.1,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="card-bottom-note">
                Primary muscle per exercise · warm-ups excluded. Calves are
                shown on the back view.
              </div>
            </section>
          </div>
          <section className="card">
            <div className="card-heading">
              <h3>Personal records</h3>
              <span className="soft-icon">
                <Trophy size={17} />
              </span>
            </div>
            {!recs.length ? (
              <Empty
                title="The best is ahead of you"
                text="Your heaviest working set for each exercise will live right here."
              />
            ) : (
              <div className="record-list">
                {recs.slice(0, 3).map((r) => (
                  <div key={r.exercise.id} className="record-item">
                    <span className="trophy-icon">
                      <Trophy size={18} />
                    </span>
                    <div>
                      <strong>{r.exercise.name}</strong>
                      <small>
                        {new Date(r.date).toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                        })}{" "}
                        · best working set
                      </small>
                    </div>
                    <b>
                      {exerciseLoadLabel(
                        r.weight,
                        getReportUnit(s.settings),
                        r.exercise,
                      )}
                      <small> × {r.reps}</small>
                    </b>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </details>
    </>
  );
}
