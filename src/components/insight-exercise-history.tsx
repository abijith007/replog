"use client";
import type { Workout } from "@/lib/model";
import type { trainingInsights } from "@/lib/insights";
import { exerciseLoadLabel, isBodyweightExercise } from "@/lib/exercise-load";
import type { WeightUnit } from "@/lib/model";
import { localDate } from "@/lib/training";
import { shortDate } from "@/lib/planning";
import { ChevronRight } from "lucide-react";

type Movement = ReturnType<typeof trainingInsights>["movements"][number];
export default function InsightExerciseHistory({
  movements,
  unit,
  onHistory,
}: {
  movements: Movement[];
  unit: WeightUnit;
  onHistory: (workout: Workout) => void;
}) {
  const entries = movements
    .filter((m) => !m.pattern)
    .sort(
      (a, b) =>
        Number(b.snapshots.length > 1) - Number(a.snapshots.length > 1) ||
        b.snapshots[0].workout.startedAt.localeCompare(
          a.snapshots[0].workout.startedAt,
        ) ||
        a.exercise.name.localeCompare(b.exercise.name),
    );
  if (!entries.length) return null;
  const card = (m: Movement) => (
    <article key={m.exercise.id} className="insight-history-card">
      <div className="insight-history-heading">
        <h4>{m.exercise.name}</h4>
        <span>
          {m.snapshots.length > 1 ? "Session comparison" : "Baseline recorded"}
        </span>
      </div>
      {m.snapshots.slice(0, 2).map((snapshot, index) => (
        <div className="insight-session-row" key={snapshot.workout.id}>
          <button
            className="text-btn"
            onClick={() => onHistory(snapshot.workout)}
            aria-label={`View ${m.exercise.name}: ${index ? "Previous" : "Latest"} ${shortDate(localDate(snapshot.workout.startedAt))}`}
          >
            <span>
              {index ? "Previous" : "Latest"}{" "}
              <small>{shortDate(localDate(snapshot.workout.startedAt))}</small>
            </span>
            <ChevronRight size={13} />
          </button>
          <span>
            {snapshot.sets} {snapshot.sets === 1 ? "set" : "sets"} ·{" "}
            {snapshot.reps} reps
          </span>
          <strong>
            {exerciseLoadLabel(snapshot.minLoad, unit, m.exercise)}
            {snapshot.maxLoad !== snapshot.minLoad
              ? ` – ${exerciseLoadLabel(snapshot.maxLoad, unit, m.exercise)}`
              : ""}
          </strong>
        </div>
      ))}
      <p>
        {m.snapshots.length === 1
          ? "Your starting record. Log this movement on another day to compare sessions."
          : isBodyweightExercise(m.exercise)
            ? "Loads show weight added to bodyweight. These are session totals, not a strength trend."
            : m.snapshots.length < 3
              ? `${m.snapshots.length} training days recorded. Rep-trend labels need three days at the same load and set count.`
              : "Recent sessions shown as logged. No consistent rep trend at the same load and set count yet."}
      </p>
    </article>
  );
  return (
    <section
      className="insight-exercise-history"
      aria-label="Exercise history and early comparisons"
    >
      <h4>
        Exercise history <small>Last 90 days</small>
      </h4>
      <div className="insight-history-grid">
        {entries.slice(0, 3).map(card)}
      </div>
      {entries.length > 3 && (
        <details className="insight-more-history">
          <summary>More exercise history ({entries.length - 3})</summary>
          <div className="insight-history-grid">
            {entries.slice(3).map(card)}
          </div>
        </details>
      )}
    </section>
  );
}
