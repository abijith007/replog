import type { overallBodyweightStrength } from "./overall-strength";
import { addDays } from "./planning";
type Series = ReturnType<typeof overallBodyweightStrength>;
export function pairedTrend(data: Series, selected?: string) {
  const dates = [
    ...new Set([...data.weights, ...data.strength].map((p) => p.date)),
  ].sort();
  const day = selected && dates.includes(selected) ? selected : dates.at(-1);
  const strength = data.strength.filter((p) => day && p.date <= day).at(-1);
  const weight = data.weights.filter((p) => day && p.date <= day).at(-1);
  const origin = data.strength.find((p) => p.segment === strength?.segment);
  const start = data.strength[0];
  const ref =
    (start &&
      data.weights
        .filter(
          (w) => w.date <= start.date && w.date >= addDays(start.date, -6),
        )
        .at(-1)) ??
    data.weights[0];
  const change = (n: number, base: number) => (n / base - 1) * 100;
  const lines = [
    data.strength.map((p) => ({
      date: p.date,
      segment: p.segment,
      value: change(
        p.index,
        data.strength.find((q) => q.segment === p.segment)!.index,
      ),
    })),
    data.weights.map((p) => ({
      date: p.date,
      segment: 0,
      value: change(p.weight, ref.weight),
    })),
  ];
  const strengthChange =
    origin && strength && strength.date > origin.date
      ? change(strength.index, origin.index)
      : null;
  const weightChange =
    weight && ref && weight.date > ref.date
      ? change(weight.weight, ref.weight)
      : null;
  const close = (d: string, t: string) =>
    addDays(d, 6) >= t && addDays(t, 6) >= d;
  const relative =
    strengthChange !== null &&
    weightChange !== null &&
    origin &&
    strength &&
    weight &&
    close(origin.date, ref.date) &&
    close(strength.date, weight.date)
      ? change(100 + strengthChange, 100 + weightChange)
      : null;
  const lifts = data.cohort
    .flatMap((lift) => {
      if (!origin || !strength) return [];
      const values = lift.values.filter(
        (v) => v.date >= origin.date && v.date <= strength.date,
      );
      const first = values[0],
        last = values.at(-1);
      if (!first || !last || first === last) return [];
      if (
        values.some((v, i) => i > 0 && addDays(values[i - 1].date, 28) < v.date)
      )
        return [];
      return [
        {
          id: lift.id,
          exerciseId: lift.exerciseId,
          name: lift.name,
          muscle: lift.muscle,
          first,
          last,
          delta: change(last.estimate, first.estimate),
        },
      ];
    })
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  return {
    dates,
    day,
    lines,
    strength,
    weight,
    origin,
    ref,
    strengthChange,
    weightChange,
    relative,
    lifts,
  };
}
