import {
  Flag,
  TrendingUp,
  CalendarCheck,
  Info,
  ChevronDown,
} from "lucide-react";
import type { Exercise, Workout, WeightUnit } from "@/lib/model";
import { exerciseLoadLabel } from "@/lib/exercise-load";
import { workoutHighlight } from "@/lib/workout-highlight";

export default function WorkoutHighlight({
  workout,
  history,
  exercises,
  unit,
  compact = false,
}: {
  workout: Workout;
  history: Workout[];
  exercises: Exercise[];
  unit: WeightUnit;
  compact?: boolean;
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
  if (compact)
    return result.kind === "limited" ? (
      <div className="home-highlight-limited">
        <Icon size={15} />
        <strong>{result.title}</strong>
        <span>{result.detail}</span>
      </div>
    ) : (
      <details className="home-highlight-details">
        <summary>
          <Icon size={15} />
          {result.title}
          <ChevronDown size={14} aria-hidden="true" />
        </summary>
        <p>
          {improvement
            ? `${exercise?.name ?? "Lift"}: ${exerciseLoadLabel(improvement.previous.weight, unit, exercise)} × ${improvement.previous.reps} → ${exerciseLoadLabel(improvement.current.weight, unit, exercise)} × ${improvement.current.reps}`
            : result.detail}
        </p>
      </details>
    );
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
