"use client";
import { useMemo } from "react";
import { ArrowRight, Check, Crosshair, TrendingUp } from "lucide-react";
import type { AppState, Exercise, Workout } from "@/lib/model";
import {
  trainingFocus,
  type FocusFinding,
  type FocusPeriod,
} from "@/lib/training-focus";
import { getReportUnit, toDisplay, unitLabel } from "@/lib/units";
import { shortDate } from "@/lib/planning";
import { localDate } from "@/lib/training";
import { num } from "./ui";
import InsightRecentWorkouts from "./insight-recent-workouts";

export default function FocusInsights({
  state,
  exercises,
  now,
  onReview,
  onHistory,
  onLog,
  onSteps,
  onPlan,
  days,
  onPeriodChange,
}: {
  state: AppState;
  exercises: Exercise[];
  now: Date;
  onReview: (routineId?: string) => void;
  onHistory: (workout: Workout) => void;
  onLog: () => void;
  onSteps: () => void;
  onPlan: () => void;
  days: FocusPeriod;
  onPeriodChange: (days: FocusPeriod) => void;
}) {
  const focus = useMemo(
    () => trainingFocus(state, exercises, days, now),
    [state, exercises, days, now],
  );
  const reportUnit = getReportUnit(state.settings);
  const maxDays = Math.max(1, ...focus.weeks.map((w) => w.days));
  const maxSets = Math.max(1, ...focus.coverage.map((m) => m.sets));
  const load = (weight: number) =>
    `${num(toDisplay(weight, reportUnit), 2)} ${unitLabel(reportUnit)}`;
  const act = (finding: FocusFinding) =>
    finding.kind === "steps"
      ? onSteps()
      : finding.kind === "rhythm"
        ? onPlan()
        : finding.routineId
          ? onReview(finding.routineId)
          : finding.evidence[0]
            ? onHistory(finding.evidence[0])
            : onReview();
  return (
    <section className="focus-insights" aria-label="Where to focus">
      <div className="focus-heading">
        <div>
          <h3>Where to focus</h3>
          <p>
            {shortDate(focus.from)} – {shortDate(focus.through)}
          </p>
        </div>
        <label className="focus-period">
          <span className="sr-only">Focus period</span>
          <select
            aria-label="Focus period"
            value={days}
            onChange={(e) =>
              onPeriodChange(Number(e.target.value) as FocusPeriod)
            }
          >
            <option value={7}>Last 7 days</option>
            <option value={28}>Last 4 weeks</option>
            <option value={56}>Last 8 weeks</option>
            <option value={84}>Last 12 weeks</option>
            <option value={365}>Last year</option>
          </select>
        </label>
      </div>
      <div
        className="focus-snapshot"
        role="group"
        aria-label="Training snapshot"
      >
        <div>
          <strong>{focus.trainingDays}</strong>
          <span>training days</span>
        </div>
        <div>
          <strong>{num(focus.sets)}</strong>
          <span>working sets</span>
        </div>
        <div>
          <strong>{num(focus.cardioMinutes, 1)}</strong>
          <span>cardio minutes</span>
        </div>
      </div>
      <InsightRecentWorkouts
        workouts={focus.history}
        unit={reportUnit}
        onHistory={onHistory}
      />
      <div className="focus-priorities">
        {focus.priorities.length ? (
          focus.priorities.map((finding, index) => (
            <article
              key={finding.id}
              className={`focus-finding ${finding.kind}`}
            >
              <details className="focus-card-details" open={index === 0}>
                <summary>
                  <div className="focus-finding-top">
                    <span className="focus-number">{index + 1}</span>
                    <span>
                      {finding.kind === "progress"
                        ? "READY TO REVIEW"
                        : finding.kind === "coverage"
                          ? "PLAN COVERAGE"
                          : finding.kind === "steps"
                            ? "DAILY MOVEMENT"
                            : finding.kind === "rhythm"
                              ? "TRAINING RHYTHM"
                              : finding.kind === "baseline"
                                ? "YOUR BASELINE"
                                : "WORTH YOUR ATTENTION"}
                    </span>
                  </div>
                  <h4>{finding.title}</h4>
                </summary>
                <p>{finding.detail}</p>
                {finding.weight !== undefined && (
                  <div className="focus-load">
                    {load(finding.weight)}
                    {finding.suggestedWeight !== undefined && (
                      <>
                        <ArrowRight size={14} />
                        <strong>
                          {load(finding.suggestedWeight)} to review
                        </strong>
                      </>
                    )}
                  </div>
                )}
                <p className="focus-next">
                  <Crosshair size={15} />
                  <span>{finding.next}</span>
                </p>
                <button className="text-btn" onClick={() => act(finding)}>
                  {finding.kind === "steps"
                    ? "Open step insights"
                    : finding.kind === "rhythm"
                      ? "Review weekly plan"
                      : finding.routineId
                        ? "Review next workout"
                        : "Review session"}
                  <ArrowRight size={15} />
                </button>
                <details className="focus-evidence">
                  <summary>Why this suggestion?</summary>
                  <p>{finding.basis}.</p>
                  {finding.evidence.length > 0 && (
                    <div className="focus-log-links">
                      {finding.evidence.map((w) => (
                        <button
                          className="text-btn"
                          key={w.id}
                          onClick={() => onHistory(w)}
                        >
                          {shortDate(localDate(w.startedAt))} · {w.name}
                          <ArrowRight size={12} />
                        </button>
                      ))}
                    </div>
                  )}
                </details>
              </details>
            </article>
          ))
        ) : (
          <div className="focus-empty">
            <Crosshair size={24} />
            <h4>
              {focus.workouts
                ? "Your baseline is taking shape"
                : "Start with a real workout"}
            </h4>
            <p>
              {focus.workouts
                ? `${focus.trainingDays} training day${focus.trainingDays === 1 ? "" : "s"} logged in this period. Rep trends need three comparable days; different loads and set counts are kept separate.`
                : "Log a completed workout or finish a session. Your focus cards will use your own routines and recorded results."}
            </p>
            <button
              className="btn secondary"
              onClick={focus.workouts ? () => onReview() : onLog}
            >
              {focus.workouts ? "Preview next workout" : "Log a workout"}
              <ArrowRight size={15} />
            </button>
          </div>
        )}
      </div>
      {focus.wins.length > 0 && (
        <section className="focus-wins" aria-label="What is working">
          <h4>
            <TrendingUp size={17} />
            What’s working
          </h4>
          {focus.wins.map((win) => (
            <div className="focus-win" key={win.id}>
              <Check size={16} />
              <div>
                <strong>{win.title}</strong>
                <p>
                  {win.detail}
                  {win.weight !== undefined ? ` ${load(win.weight)}.` : ""}
                </p>
              </div>
            </div>
          ))}
        </section>
      )}
      {focus.workouts > 0 && (
        <details className="focus-breakdown">
          <summary>Explore your training rhythm & muscle coverage</summary>
          <div className="focus-breakdown-body">
            <h4>Training days per week</h4>
            <p>
              {focus.previousDays
                ? `${focus.trainingDays} days this period · ${focus.previousDays} in the preceding ${days} days.`
                : `No workouts logged in the preceding ${days} days to compare.`}
            </p>
            <ol
              className={`focus-week-chart${focus.weeks.length > 8 ? " compact" : ""}${focus.weeks.length > 12 ? " scrollable" : ""}`}
              aria-label={`Training days in ${focus.weeks.length} consecutive seven-day blocks`}
            >
              {focus.weeks.map((week) => (
                <li key={week.from}>
                  <span className="focus-week-number">{week.days}</span>
                  <span className="focus-week-track">
                    <span
                      style={{ height: `${(100 * week.days) / maxDays}%` }}
                    />
                  </span>
                  <span>
                    {new Date(`${week.from}T12:00:00`).toLocaleDateString(
                      "en-US",
                      { month: "short", day: "numeric" },
                    )}
                  </span>
                  <span className="sr-only">
                    through {shortDate(week.through)}, {week.days} training
                    days, {week.sets} working sets
                  </span>
                </li>
              ))}
            </ol>
            <h4>Where your working sets went</h4>
            <p>
              Primary muscle tags only. Overlap between muscles is not counted;
              zero means no sets logged for that tag in this period.
            </p>
            <ul className="focus-muscle-list">
              {focus.coverage.map((muscle) => (
                <li key={muscle.muscle}>
                  <span>
                    {muscle.muscle}
                    {muscle.planned && !muscle.sets && (
                      <small>In your plan</small>
                    )}
                  </span>
                  <span className="focus-muscle-track">
                    <span
                      style={{ width: `${(100 * muscle.sets) / maxSets}%` }}
                    />
                  </span>
                  <strong>
                    {muscle.sets}
                    <span className="sr-only"> working sets</span>
                  </strong>
                </li>
              ))}
            </ul>
          </div>
        </details>
      )}
    </section>
  );
}
