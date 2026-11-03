import type { Exercise, WeightUnit } from "@/lib/model";
import { recordRepRanges, type RepRangeBest } from "@/lib/rep-range-bests";
import { exerciseLoadLabel } from "@/lib/exercise-load";

export default function RepRangeBestCards({
  exercise,
  records,
  unit,
}: {
  exercise: Exercise;
  records?: Partial<Record<5 | 8 | 10, RepRangeBest>>;
  unit: WeightUnit;
}) {
  return (
    <dl
      className="rep-range-bests"
      aria-label={`${exercise.name} best sets by rep count`}
    >
      {recordRepRanges.map((reps) => {
        const best = records?.[reps];
        return (
          <div key={reps}>
            <dt>{reps} reps</dt>
            <dd>
              <strong>
                {best ? exerciseLoadLabel(best.weight, unit, exercise) : "—"}
              </strong>
              <small>
                {best
                  ? new Date(best.date).toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                    })
                  : "Not logged"}
              </small>
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
