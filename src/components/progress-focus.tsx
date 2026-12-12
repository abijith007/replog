"use client";
import { useMemo } from "react";
import type { AppState, Exercise } from "@/lib/model";
import type { TrainingPeriod } from "@/lib/training-overview";
import { trainingFocus } from "@/lib/training-focus";
import { shortDate } from "@/lib/planning";
import { localDate } from "@/lib/training";
import { HelpDetails } from "./ui";

/** The same date range drives findings, activity, bodyweight and muscle charts. */
export default function ProgressFocus({
  state,
  exercises,
  period,
  onReview,
  compact = false,
}: {
  state: AppState;
  exercises: Exercise[];
  period: TrainingPeriod;
  onReview: () => void;
  compact?: boolean;
}) {
  const focus = useMemo(
    () => trainingFocus(state, exercises, period),
    [state, exercises, period],
  );
  const findings = focus.priorities.slice(0, compact ? 1 : 3);
  const evidenceDays = new Set(
    findings.flatMap((finding) =>
      finding.evidence.map((workout) => localDate(workout.startedAt)),
    ),
  ).size;
  return (
    <section className="card progress-focus" aria-label="Training insights">
      {state.workouts.some(
        (w) =>
          w.injury &&
          localDate(w.startedAt) >= focus.from &&
          localDate(w.startedAt) <= focus.through,
      ) && (
        <p className="injury-context-hint">
          Pain was logged this period. Reduced work may reflect it; don’t train
          through pain.
        </p>
      )}
      <div className="card-heading">
        <div>
          <h2>Training insights</h2>
          <p>
            {shortDate(focus.from)} – {shortDate(focus.through)} ·{" "}
            {focus.trainingDays} training days
          </p>
        </div>
        <button
          className="text-btn"
          aria-label="Review plan & evidence"
          onClick={onReview}
        >
          More →
        </button>
      </div>
      <div className="progress-findings">
        {findings.map((finding) => (
          <article key={finding.id}>
            <h3>{finding.title}</h3>
            <p>{finding.next}</p>
            <details>
              <summary>Why this matters</summary>
              <p>{finding.detail}</p>
              <small>{finding.basis}</small>
            </details>
          </article>
        ))}
        {!findings.length && (
          <article>
            <h3>
              {focus.workouts
                ? "Your baseline is taking shape"
                : "Start your baseline"}
            </h3>
            <p>
              {focus.workouts
                ? `${focus.sets} working sets logged. Repeat your usual lifts to reveal trends.`
                : "Log a workout to begin."}
            </p>
          </article>
        )}
      </div>
      {evidenceDays > 0 && (
        <HelpDetails title="About these findings">
          <p>
            {focus.workouts} sessions · {focus.trainingDays} training days.
            Findings cite {evidenceDays} days; open “Why this matters” for each
            comparison.
          </p>
        </HelpDetails>
      )}
      {focus.wins.length > 0 && (
        <details className="progress-wins">
          <summary>What’s improving · {focus.wins.length}</summary>
          {focus.wins.slice(0, 3).map((win) => (
            <p key={win.id}>
              <strong>{win.title}</strong> · {win.detail}
            </p>
          ))}
        </details>
      )}
    </section>
  );
}
