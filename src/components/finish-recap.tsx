import { ChevronDown, CircleCheck, Trophy } from "lucide-react";
import type { AppState, Exercise, Workout } from "@/lib/model";
import { exerciseLoadLabel } from "@/lib/exercise-load";
import { isTimedHold } from "@/lib/exercise-tracking";
import { routineWorkComparison } from "@/lib/session-performance";
import { workoutRecords } from "@/lib/training-overview";
import { volume, workSets } from "@/lib/training";
import {
  getExerciseUnit,
  getSessionUnit,
  toDisplay,
  unitLabel,
} from "@/lib/units";
import WorkoutHighlight from "./workout-highlight";
import { num } from "./ui";

export function RecordBadge({ count }: { count: number }) {
  return count > 0 ? (
    <span
      className="session-record-count"
      title={`${count} personal ${count === 1 ? "record" : "records"}`}
    >
      <Trophy size={14} aria-hidden="true" />
      {count}
      <span className="sr-only">
        {" "}
        personal {count === 1 ? "record" : "records"}
      </span>
    </span>
  ) : null;
}

function sessionDate(workout: Workout) {
  return new Date(workout.startedAt).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year:
      new Date(workout.startedAt).getFullYear() === new Date().getFullYear()
        ? undefined
        : "numeric",
  });
}

const signed = (value: number, precision = 0) => {
  const rounded = Number(value.toFixed(precision));
  return (
    (rounded > 0 ? "+" : rounded < 0 ? "−" : "") +
    num(Math.abs(rounded), precision)
  );
};

export default function FinishRecap({
  workout,
  state,
  exercises,
}: {
  workout: Workout;
  state: AppState;
  exercises: Exercise[];
}) {
  const unit = getSessionUnit(workout, state.settings);
  const load = (kg: number) => `${num(toDisplay(kg, unit))} ${unitLabel(unit)}`;
  const records = workoutRecords(workout, state.workouts);
  const entries = workout.exercises.flatMap((entry) => {
    const rows = entry.sets.filter((set) => set.done && set.kind !== "warmup");
    if (!rows.length) return [];
    const exercise = exercises.find((e) => e.id === entry.exerciseId);
    const label = (kg: number) =>
      exerciseLoadLabel(kg, getExerciseUnit(entry, unit), exercise);
    const record = records.find((r) => r.exerciseId === entry.exerciseId);
    const cardio = entry.tracking === "cardio";
    const hold = isTimedHold(entry);
    const values = rows.map((set) => {
      if (cardio) return `${num((set.duration ?? 0) / 60, 1)} min`;
      if (hold) return `${set.duration ?? 0} sec`;
      return `${label(set.weight)} × ${set.reps}`;
    });
    const noun = cardio ? "interval" : hold ? "hold" : "set";
    const summary = record
      ? `${label(record.current.weight)} × ${record.current.reps}`
      : `${rows.length} ${noun}${rows.length === 1 ? "" : "s"}`;
    return [
      {
        record,
        row: (
          <details key={entry.exerciseId} className="recap-lift">
            <summary>
              {record && <Trophy size={16} aria-hidden="true" />}
              <span>
                {exercise?.name ?? "Exercise"}
                <small>{summary}</small>
              </span>
              <ChevronDown size={16} aria-hidden="true" />
            </summary>
            {record && (
              <p>
                Previous best · {label(record.previous.weight)} ×{" "}
                {record.previous.reps}
              </p>
            )}
            {values.map((value, index) => (
              <p key={index}>
                <span>
                  {noun} {index + 1}
                </span>
                <b>{value}</b>
              </p>
            ))}
          </details>
        ),
      },
    ];
  });
  const sets = workSets(workout);
  const intervals = workout.exercises
    .filter((e) => e.tracking === "cardio")
    .flatMap((e) => e.sets.filter((set) => set.done && set.kind !== "warmup"));
  const cardioOnly = !sets.length && intervals.length > 0;
  const minutes = num(
    intervals.reduce((sum, set) => sum + (set.duration ?? 0), 0) / 60,
    1,
  );
  // Anchor the existing matched-lift calculation to the selected session, including backdated entries.
  const comparison =
    !cardioOnly && !workout.sample
      ? routineWorkComparison(
          {
            ...state,
            workouts: [
              workout,
              ...state.workouts.filter(
                (w) =>
                  w.id !== workout.id &&
                  Date.parse(w.completedAt) <= Date.parse(workout.startedAt),
              ),
            ],
          },
          exercises,
          new Date(workout.completedAt),
        )
      : null;
  const prior =
    comparison?.current.id === workout.id && !comparison.paused
      ? comparison.previous
      : null;
  const other = entries.filter((entry) => !entry.record);
  return (
    <section className="finish-recap" aria-label="Saved workout summary">
      <div className="recap-column">
        <div className="recap-overview">
          <div className="recap-saved">
            <CircleCheck size={16} />
            {workout.sample ? "Sample" : "Completed"} · {sessionDate(workout)}
          </div>
          <div className="finish-recap-title">
            <h3>{workout.name}</h3>
            <RecordBadge count={records.length} />
          </div>
          <dl className="finish-recap-stats">
            <div>
              <dt>Duration</dt>
              <dd>
                {workout.durationRecorded === false
                  ? "—"
                  : `${Math.round(workout.duration / 60)} min`}
              </dd>
            </div>
            <div>
              <dt>{cardioOnly ? "Intervals" : "Working sets"}</dt>
              <dd>{cardioOnly ? intervals.length : sets.length}</dd>
            </div>
            <div>
              <dt>{cardioOnly ? "Cardio" : "Volume"}</dt>
              <dd>{cardioOnly ? `${minutes} min` : load(volume(workout))}</dd>
            </div>
          </dl>
          {!cardioOnly && intervals.length > 0 && (
            <small>Cardio · {minutes} min</small>
          )}
        </div>
        {workout.injury && (
          <WorkoutHighlight
            workout={workout}
            history={state.workouts}
            exercises={exercises}
            unit={unit}
          />
        )}
        {prior && comparison && comparison.change !== null && (
          <div className="recap-block recap-comparison">
            <h4>
              Compared with {sessionDate(prior)}{" "}
              <strong data-gain={comparison.change > 0}>
                {signed(comparison.change, 1)}%
              </strong>
            </h4>
            <small>
              Volume across {comparison.matched} matched{" "}
              {comparison.matched === 1 ? "lift" : "lifts"}
            </small>
            {[comparison.currentVolume, comparison.previousVolume].map(
              (amount, i) => (
                <div key={i}>
                  <div className="recap-value">
                    {i ? "Previous" : "This session"}
                    <b>{load(amount)}</b>
                  </div>
                  <div className="recap-track" aria-hidden="true">
                    <span
                      style={{
                        width: `${(100 * amount) / Math.max(comparison.previousVolume, comparison.currentVolume)}%`,
                      }}
                    />
                  </div>
                </div>
              ),
            )}
            <div className="recap-value">
              Volume change
              <b>
                {signed(
                  toDisplay(
                    comparison.currentVolume - comparison.previousVolume,
                    unit,
                  ),
                )}{" "}
                {unitLabel(unit)}
              </b>
            </div>
            {prior.durationRecorded !== false &&
              workout.durationRecorded !== false && (
                <div className="recap-value">
                  Duration change
                  <b>{signed((workout.duration - prior.duration) / 60)} min</b>
                </div>
              )}
          </div>
        )}
      </div>
      {entries.length > 0 && (
        <div className="recap-column">
          {records.length > 0 && (
            <div className="recap-block">
              <h4>New records</h4>
              {entries.filter((e) => e.record).map((e) => e.row)}
            </div>
          )}
          {other.length > 0 && (
            <div className="recap-block">
              <h4>Exercise highlights</h4>
              {other.map((e) => e.row)}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
