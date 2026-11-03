import { Flag, TrendingUp, CalendarCheck, Info } from "lucide-react";
import type { Exercise, Workout, WeightUnit } from "@/lib/model";
import { exerciseLoadLabel } from "@/lib/exercise-load";
import { workoutHighlight } from "@/lib/workout-highlight";

export default function WorkoutHighlight({
  workout,
  history,
  exercises,
  unit,
}: {
  workout: Workout;
  history: Workout[];
  exercises: Exercise[];
  unit: WeightUnit;
}) {
  const result = workoutHighlight(workout, history);
  const Icon =
    result.kind === "limited"
      ? Flag
      : result.kind === "improved"
        ? TrendingUp
        : result.kind === "sample"
          ? Info
          : CalendarCheck;
  const improvement = "improvement" in result ? result.improvement : undefined;
  const exercise =
    improvement && exercises.find((e) => e.id === improvement.exerciseId);
  return (
    <div className={`workout-highlight ${result.kind}`}>
      <Icon size={15} aria-hidden="true" />
      <div>
        <strong>{result.title}</strong>
        <span>
          {improvement
            ? `${exercise?.name ?? "Lift"}: ${exerciseLoadLabel(improvement.previous.weight, unit, exercise)} × ${improvement.previous.reps} → ${exerciseLoadLabel(improvement.current.weight, unit, exercise)} × ${improvement.current.reps}`
            : result.detail}
        </span>
      </div>
    </div>
  );
}
