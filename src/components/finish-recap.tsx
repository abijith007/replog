import { Check } from "lucide-react";
import type { AppState, Exercise, Workout } from "@/lib/model";
import { volume, workSets } from "@/lib/training";
import { getSessionUnit, toDisplay, unitLabel } from "@/lib/units";
import { workoutHighlight } from "@/lib/workout-highlight";
import WorkoutHighlight from "./workout-highlight";
import { num } from "./ui";

export default function FinishRecap({
  workout,
  state,
  exercises,
  onView,
  onClose,
}: {
  workout: Workout;
  state: AppState;
  exercises: Exercise[];
  onView: () => void;
  onClose: () => void;
}) {
  const unit = getSessionUnit(workout, state.settings);
  const highlight = workoutHighlight(workout, state.workouts);
  const cardio = workout.exercises.every((e) => e.tracking === "cardio");
  return (
    <section className="finish-recap" aria-label="Saved workout summary">
      <div className="finish-recap-title">
        <Check size={20} aria-hidden="true" />
        <h3>{workout.name}</h3>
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
          <dt>{cardio ? "Intervals logged" : "Sets logged"}</dt>
          <dd>
            {cardio
              ? workout.exercises.flatMap((e) => e.sets).filter((r) => r.done)
                  .length
              : workSets(workout).length}
          </dd>
        </div>
        <div>
          <dt>{cardio ? "Cardio" : "Volume"}</dt>
          <dd>
            {cardio
              ? `${num(
                  workout.exercises
                    .flatMap((e) => e.sets)
                    .filter((r) => r.done)
                    .reduce((n, r) => n + (r.duration ?? 0), 0) / 60,
                  1,
                )} min`
              : `${num(toDisplay(volume(workout), unit))} ${unitLabel(unit)}·reps`}
          </dd>
        </div>
      </dl>
      {(highlight.kind === "improved" || highlight.kind === "limited") && (
        <WorkoutHighlight
          workout={workout}
          history={state.workouts}
          exercises={exercises}
          unit={unit}
        />
      )}
      <div className="finish-recap-actions">
        <button className="text-btn" onClick={onClose}>
          Done
        </button>
        <button className="btn primary" onClick={onView}>
          View workout
        </button>
      </div>
    </section>
  );
}
