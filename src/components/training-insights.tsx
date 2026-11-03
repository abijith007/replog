"use client";
import { useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  ChevronRight,
  ListChecks,
  Crosshair,
  TrendingUp,
} from "lucide-react";
import type { AppState, Exercise, Workout } from "@/lib/model";
import {
  sessionSuggestion,
  suggestedSession,
  trainingInsights,
  type SuggestedLineup,
} from "@/lib/insights";
import {
  getReportUnit,
  getWorkoutUnit,
  toDisplay,
  unitLabel,
} from "@/lib/units";
import { addDays, shortDate } from "@/lib/planning";
import { localDate } from "@/lib/training";
import { Modal, num } from "./ui";
import FocusInsights from "./focus-insights";
import InsightExerciseHistory from "./insight-exercise-history";
import InsightRecentWorkouts from "./insight-recent-workouts";
import type { FocusPeriod } from "@/lib/training-focus";

export function InsightsCard({
  state,
  exercises,
  now,
  onOpen,
}: {
  state: AppState;
  exercises: Exercise[];
  now: Date;
  onOpen: () => void;
}) {
  const insights = trainingInsights(state, exercises, now);
  const repeating = insights.movements.filter(
    (m) => m.pattern === "repeating",
  ).length;
  const building = insights.movements.filter(
    (m) => m.pattern === "building",
  ).length;
  return (
    <section className="card insights-card">
      <div className="insights-card-icon">
        <TrendingUp size={23} aria-hidden="true" />
      </div>
      <div className="insights-card-copy">
        <span className="eyebrow">BUILT FROM YOUR LOGS</span>
        <h3>Make your next session count</h3>
        <p>
          {!insights.history.length
            ? "Log your first workout to start finding patterns. Your calendar and routines are ready to preview now."
            : `${insights.history.length} real workout${insights.history.length === 1 ? "" : "s"} analyzed. ${building ? `${building} movement${building === 1 ? " is" : "s are"} building reps. ` : ""}${repeating ? `${repeating} movement${repeating === 1 ? " has" : "s have"} repeated the same reps and load. ` : ""}Review your next lineup and load suggestions.`}
        </p>
      </div>
      <button className="btn secondary" onClick={onOpen}>
        Training insights <ArrowRight size={16} />
      </button>
    </section>
  );
}

export default function TrainingInsights({
  state,
  exercises,
  onClose,
  onStart,
  onHistory,
  onRoutine,
  onLog,
  onSteps,
  onPlan,
  initialRoutineId,
  initialLineup,
  initialView,
  initialFocusPeriod,
}: {
  state: AppState;
  exercises: Exercise[];
  onClose: () => void;
  onStart: (routineId: string, lineup: SuggestedLineup) => void;
  onHistory: (
    workout: Workout,
    routineId: string,
    lineup: SuggestedLineup,
    view: "focus" | "session" | "patterns",
    focusPeriod?: FocusPeriod,
  ) => void;
  onRoutine: () => void;
  onLog: () => void;
  onSteps: () => void;
  onPlan: () => void;
  initialRoutineId?: string;
  initialLineup?: SuggestedLineup;
  initialView?: "focus" | "session" | "patterns";
  initialFocusPeriod?: FocusPeriod;
}) {
  const [now] = useState(() => new Date());
  const next = suggestedSession(state, now);
  const [selected, setSelected] = useState(
    initialRoutineId ?? next?.routine.id ?? "",
  );
  const [lineup, setLineup] = useState<SuggestedLineup>(
    initialLineup ?? "last-session",
  );
  const [view, setView] = useState<"focus" | "session" | "patterns">(
    initialView ?? "focus",
  );
  const [focusPeriod, setFocusPeriod] = useState<FocusPeriod>(
    initialFocusPeriod ?? 28,
  );
  const insights = trainingInsights(state, exercises, now);
  const suggestion = sessionSuggestion(state, selected, lineup, now);
  const unit = getWorkoutUnit(state.settings),
    reportUnit = getReportUnit(state.settings);
  const patterns = insights.movements.filter((m) => m.pattern);
  const nextIsSelected = next?.routine.id === selected;
  return (
    <Modal
      title="Your training insights"
      subtitle="Patterns from your logs. A plan you can adjust."
      onClose={onClose}
      wide
    >
      <div className="training-insights">
        <div
          className="insight-view-switch"
          role="group"
          aria-label="Insight sections"
        >
          <button
            aria-pressed={view === "focus"}
            onClick={() => setView("focus")}
          >
            <Crosshair size={16} />
            Where to focus
          </button>
          <button
            aria-pressed={view === "session"}
            onClick={() => setView("session")}
          >
            <CalendarDays size={16} />
            Next workout
          </button>
          <button
            aria-pressed={view === "patterns"}
            onClick={() => setView("patterns")}
          >
            <TrendingUp size={16} />
            Patterns & trends
          </button>
        </div>
        <div hidden={view !== "focus"}>
          <FocusInsights
            state={state}
            exercises={exercises}
            now={now}
            days={focusPeriod}
            onPeriodChange={setFocusPeriod}
            onLog={onLog}
            onSteps={onSteps}
            onPlan={onPlan}
            onReview={(routineId) => {
              if (routineId) setSelected(routineId);
              setLineup("routine");
              setView("session");
            }}
            onHistory={(workout) =>
              onHistory(workout, selected, lineup, "focus", focusPeriod)
            }
          />
        </div>
        <section className="insight-section" hidden={view !== "session"}>
          <div className="insight-section-heading">
            <CalendarDays size={19} />
            <h3>Your next workout</h3>
          </div>
          <p>
            {nextIsSelected
              ? next?.reason
              : "Your choice for this session. Your weekly plan stays as saved."}
          </p>
          {nextIsSelected && next?.date && (
            <span className="insight-tag">
              {next.date === localDate(now)
                ? "Planned for today"
                : `Planned for ${shortDate(next.date)}`}
            </span>
          )}
          {state.routines.length ? (
            <>
              <label className="insight-select">
                Routine
                <select
                  value={selected}
                  onChange={(e) => setSelected(e.target.value)}
                >
                  {state.routines.map((r) => (
                    <option value={r.id} key={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
              {suggestion?.latest && (
                <fieldset className="insight-lineup">
                  <legend>Choose your exercise lineup</legend>
                  <label>
                    <input
                      type="radio"
                      name="insight-lineup"
                      checked={lineup === "last-session"}
                      onChange={() => setLineup("last-session")}
                    />
                    <span>
                      <strong>What I did last time</strong>
                      <small>
                        {shortDate(localDate(suggestion.latest.startedAt))} ·
                        completed exercises, including swaps
                      </small>
                    </span>
                  </label>
                  <label>
                    <input
                      type="radio"
                      name="insight-lineup"
                      checked={lineup === "routine"}
                      onChange={() => setLineup("routine")}
                    />
                    <span>
                      <strong>My saved routine</strong>
                      <small>
                        The exercises and targets in your routine template
                      </small>
                    </span>
                  </label>
                </fieldset>
              )}
              {suggestion && (
                <>
                  <p className="insight-note">
                    Preview loads in {unitLabel(unit)}, your default workout
                    unit. You can change exercises and units after starting.
                  </p>
                  <ul className="suggested-exercises">
                    {suggestion.items.map((item) => {
                      const exercise = exercises.find(
                          (e) => e.id === item.exerciseId,
                        ),
                        p = item.progression;
                      const cardio = exercise?.tracking === "cardio",
                        timed = !cardio && !!item.target.duration;
                      const last = insights.history.find((w) =>
                        w.exercises.some(
                          (e) =>
                            e.exerciseId === item.exerciseId &&
                            e.sets.some(
                              (s) =>
                                s.done &&
                                s.kind !== "warmup" &&
                                (cardio ? (s.duration ?? 0) > 0 : s.reps > 0),
                            ),
                        ),
                      );
                      return (
                        <li key={item.exerciseId}>
                          <div>
                            <strong>{exercise?.name ?? "Exercise"}</strong>
                            <span>
                              {timed
                                ? `${item.target.sets} holds · ${item.target.duration} sec target`
                                : cardio
                                  ? item.target.duration
                                    ? `${item.target.duration / 60} min target · time & distance`
                                    : "Time & optional distance"
                                  : `${item.target.sets} sets · ${item.target.repMin}–${item.target.repMax} reps`}
                            </span>
                          </div>
                          <div className="suggested-load">
                            <b>
                              {timed
                                ? "Log hold time"
                                : cardio
                                  ? "Log moving time"
                                  : p.mode === "baseline"
                                    ? "Choose a starting load"
                                    : p.mode === "increase"
                                      ? `${num(toDisplay(p.weight, unit), 2)} ${unitLabel(unit)} suggested`
                                      : "Repeat previous loads"}
                            </b>
                            <span>
                              {timed
                                ? "Enter the actual seconds held for each set."
                                : cardio
                                  ? "Cardio does not use load increases."
                                  : p.mode === "increase"
                                    ? "Last working sets met your upper rep target."
                                    : p.mode === "baseline"
                                      ? "No completed history for this movement."
                                      : "Your working sets have not met every increase condition."}
                            </span>
                            {last && (
                              <button
                                className="text-btn"
                                onClick={() =>
                                  onHistory(
                                    last,
                                    selected,
                                    lineup,
                                    view,
                                    focusPeriod,
                                  )
                                }
                              >
                                Last logged{" "}
                                {shortDate(localDate(last.startedAt))}
                                <ChevronRight size={13} />
                              </button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                  {!suggestion.items.length && (
                    <p className="insight-empty">
                      This routine has no exercises yet. Start it to choose
                      movements, or edit it in Routines.
                    </p>
                  )}
                  <div className="insight-actions">
                    <button
                      className="btn primary"
                      onClick={() => onStart(selected, lineup)}
                    >
                      {state.draft
                        ? "Resume current workout"
                        : nextIsSelected &&
                            next?.date &&
                            next.date !== localDate(now)
                          ? "Start this workout now"
                          : "Start this workout"}
                      <ArrowRight size={16} />
                    </button>
                    <button className="text-btn" onClick={onRoutine}>
                      Edit routines
                    </button>
                  </div>
                  {!state.draft &&
                    nextIsSelected &&
                    next?.date &&
                    next.date !== localDate(now) && (
                      <p className="insight-note">
                        Starting now will count toward this planned session.
                        Your usual weekly plan stays as saved.
                      </p>
                    )}
                  {state.draft && (
                    <p className="insight-note">
                      You already have a live session. Resume it before starting
                      another.
                    </p>
                  )}
                </>
              )}
            </>
          ) : (
            <button className="btn secondary" onClick={onRoutine}>
              Create a routine
            </button>
          )}
        </section>
        <section className="insight-section" hidden={view !== "patterns"}>
          <div className="insight-section-heading">
            <TrendingUp size={19} />
            <h3>What your logs show</h3>
          </div>
          <p>
            Records start with your first log. Comparisons appear as you repeat
            each movement.
          </p>
          {insights.history.some((w) => w.injury?.excludeFromPerformance) && (
            <p className="injury-context-hint">
              Pain-limited sessions stay in activity totals but do not influence
              rep patterns or progression. Reduced work may reflect the injury
              you recorded.
            </p>
          )}
          {!insights.history.length ? (
            <div className="insight-empty">
              <strong>Your first log starts the picture</strong>
              <p>
                Log a workout you have already done, or complete a live session.
                Rep patterns appear after three comparable training days.
              </p>
              <button className="btn secondary" onClick={onLog}>
                Log a completed workout
              </button>
            </div>
          ) : (
            <>
              <div className="insight-activity-heading">
                <h4>Last 14 days</h4>
                <span>Real completed workouts</span>
              </div>
              <dl
                className="insight-activity-snapshot"
                aria-label="Recent training summary"
              >
                <div>
                  <dt>Workouts</dt>
                  <dd>{insights.activity.workouts}</dd>
                </div>
                <div>
                  <dt>Training days</dt>
                  <dd>{insights.activity.days}</dd>
                </div>
                <div>
                  <dt>Working sets</dt>
                  <dd>{insights.activity.sets}</dd>
                </div>
                <div>
                  <dt>
                    {insights.activity.cardioMinutes
                      ? "Cardio minutes"
                      : "Muscle groups"}
                  </dt>
                  <dd>
                    {insights.activity.cardioMinutes
                      ? num(insights.activity.cardioMinutes, 1)
                      : insights.activity.muscles}
                  </dd>
                </div>
              </dl>
              <InsightRecentWorkouts
                workouts={insights.history.filter(
                  (w) => localDate(w.startedAt) >= addDays(localDate(now), -13),
                )}
                unit={reportUnit}
                onHistory={(workout) =>
                  onHistory(workout, selected, lineup, view, focusPeriod)
                }
              />
              <div className="insight-patterns">
                {patterns.length > 0 &&
                  patterns.map((m) => (
                    <article key={m.exercise.id}>
                      <span className="insight-tag">
                        {m.pattern === "building"
                          ? "REPS BUILDING"
                          : m.pattern === "declining"
                            ? "REPS TRENDING DOWN"
                            : "REPS REPEATING"}
                      </span>
                      <h4>{m.exercise.name}</h4>
                      <p>
                        {m.pattern === "building"
                          ? "Your total reps have increased at the same load and set count."
                          : m.pattern === "declining"
                            ? "Your total reps have declined at the same load and set count. Review those sessions before adding load."
                            : "Your total reps stayed the same over three comparable days. Review your notes and how those sets felt before changing anything."}
                      </p>
                      <p className="insight-evidence">
                        {m.sets} working sets at{" "}
                        {num(toDisplay(m.weight, reportUnit), 2)}{" "}
                        {unitLabel(reportUnit)} · total reps, oldest first:{" "}
                        {m.totals.slice().reverse().join(" → ")}
                      </p>
                      <div className="insight-evidence-links">
                        {m.entries
                          .slice(0, 3)
                          .reverse()
                          .map((e) => (
                            <button
                              className="text-btn"
                              key={e.workout.id}
                              onClick={() =>
                                onHistory(
                                  e.workout,
                                  selected,
                                  lineup,
                                  view,
                                  focusPeriod,
                                )
                              }
                            >
                              {shortDate(localDate(e.workout.startedAt))}
                              <ChevronRight size={12} />
                            </button>
                          ))}
                      </div>
                    </article>
                  ))}
              </div>
              {!patterns.length && insights.movements.length > 0 && (
                <p className="insight-note">
                  These sessions are included. Rep trends need three logged days
                  of the same exercise at the same load and set count. Until
                  then, your recorded sets and session comparisons appear below.
                </p>
              )}
              <InsightExerciseHistory
                movements={insights.movements}
                unit={reportUnit}
                onHistory={(workout) =>
                  onHistory(workout, selected, lineup, view, focusPeriod)
                }
              />
              {insights.activity.cardioMinutes > 0 &&
                !insights.movements.length && (
                  <p className="insight-note">
                    Your logged cardio contributes to activity totals. Weighted
                    rep patterns apply to strength exercises.
                  </p>
                )}
              <details className="insight-week-history">
                <summary>Weekly history</summary>
                <div className="insight-section-heading">
                  <ListChecks size={18} />
                  <h4>Your last four complete weeks</h4>
                </div>
                <div className="insight-weeks">
                  {insights.weeks.map((w) => (
                    <div key={w.from}>
                      <span>Week of {shortDate(w.from)}</span>
                      <strong>{w.count}</strong>
                      <small>workouts</small>
                    </div>
                  ))}
                </div>
                <p className="insight-note">
                  Today’s weekly goal: {state.settings.weeklyGoal} sessions.
                  Past counts are not scored against a goal you may have
                  changed.
                </p>
              </details>
              {Object.keys(insights.coverage).length > 0 && (
                <>
                  <h4>Where you trained · last 14 days</h4>
                  <div className="insight-coverage">
                    {Object.entries(insights.coverage)
                      .sort((a, b) => b[1] - a[1])
                      .map(([muscle, count]) => (
                        <span key={muscle}>
                          {muscle}
                          <b>{count} sets</b>
                        </span>
                      ))}
                  </div>
                  <p className="insight-note">
                    Primary muscle per exercise; overlapping muscle work is not
                    counted. This describes your logs, not a recovery or balance
                    assessment.
                  </p>
                </>
              )}
            </>
          )}
        </section>
        <details className="insight-method">
          <summary>How these suggestions work</summary>
          <p>
            Baselines and session comparisons show the most recent logged
            working sets for each exercise, on distinct days within 90 days.
            Reps are totals and loads are the range used per set; changes in
            load, set count or exercise identity are not treated as proof of a
            strength trend. Bodyweight loads represent added weight only.
          </p>
          <p>
            Rep patterns compare the latest three distinct training days within
            90 days, with equal set counts and the same positive load on every
            normal working set. Warm-ups, unfinished sets, sample data and
            future entries are excluded. Different exercise identities are never
            combined. Lighter program weeks are excluded from rep-pattern
            comparisons.
          </p>
          <p>
            Load increases use your configured increment when all of the latest
            working sets meet your routine’s upper rep target, with enough sets,
            equal positive loads and no failure sets. An increase is a
            suggestion you can edit. Loads come from each movement’s own
            history.
          </p>
          <p>
            Reusing a lineup copies the last completed movements and their saved
            targets; older logs without targets fall back to your current
            routine, or 8–12 reps for movements outside it. Routine notes are
            kept; old session notes are not copied. Your routine template stays
            as saved.
          </p>
          <p>
            Focus cards rank up to three findings from your selected 4, 8, or 12
            weeks. Missing primary-muscle work is highlighted only after four
            training days spanning at least a week, and only for muscle groups
            in your own routines. Step comparisons use your current goal and
            logged days only. These are descriptive signals, not a measured
            muscle-balance or recovery score.
          </p>
          <p>
            Everything is calculated in your browser from your account’s saved
            training data. No external AI service receives your logs. These are
            tracking rules; they do not measure readiness, soreness or sleep.
          </p>
        </details>
      </div>
    </Modal>
  );
}
