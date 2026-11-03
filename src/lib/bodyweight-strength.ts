import { performanceEligible } from "./workout-context";
import type { AppState, Exercise } from "./model";
import { e1rm, localDate } from "./training";
import { addDays } from "./planning";
import { insightHistory } from "./insights";
import { isTimedHold } from "./exercise-tracking";

export type WeighIn = AppState["measurements"][number];
export type BodyPoint = { date: string; weight: number };
export type StrengthPoint = {
  date: string;
  estimate: number;
  bodyweight: number | null;
  weighInDate: string | null;
  relative: number | null;
};
const gap = (a: string, b: string) =>
  (Date.parse(a + "T12:00:00Z") - Date.parse(b + "T12:00:00Z")) / 86400000;
const change = (values: { date: string; value: number }[]) =>
  values.length > 1 ? (values.at(-1)!.value / values[0].value - 1) * 100 : null;
export const comparableStrength = (e: Exercise) =>
  e.tracking !== "cardio" &&
  !e.timed &&
  e.equipment !== "Bodyweight" &&
  e.equipment !== "None" &&
  !/assist/i.test(e.name);

/** Date-only weigh-ins share a daily mean so a frequently logged day has no extra influence. */
export function dailyBodyweights(
  measurements: WeighIn[],
  today: string,
): BodyPoint[] {
  const days = new Map<string, number[]>();
  for (const entry of measurements) {
    if (
      entry.date > today ||
      !Number.isFinite(entry.weight) ||
      entry.weight < 1 ||
      entry.weight > 650
    )
      continue;
    days.set(entry.date, [...(days.get(entry.date) ?? []), entry.weight]);
  }
  return [...days]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, values]) => ({
      date,
      weight: values.reduce((sum, value) => sum + value, 0) / values.length,
    }));
}

export function bodyweightStrength(
  state: AppState,
  exercises: Exercise[],
  selected?: string,
  days = 84,
  now = new Date(),
) {
  const today = localDate(now),
    start = addDays(today, 1 - days);
  const lookup = new Map(
    exercises.filter(comparableStrength).map((e) => [e.id, e]),
  );
  const history = new Map<string, Map<string, number>>();
  for (const workout of insightHistory(state, now).filter(
    performanceEligible,
  )) {
    const date = localDate(workout.startedAt);
    for (const movement of workout.exercises) {
      if (
        !lookup.has(movement.exerciseId) ||
        movement.tracking === "cardio" ||
        isTimedHold(movement)
      )
        continue;
      const estimates = movement.sets
        .filter(
          (row) =>
            row.done &&
            row.kind !== "warmup" &&
            row.weight > 0 &&
            row.reps >= 1 &&
            row.reps <= 12,
        )
        .map((row) => e1rm(row.weight, row.reps))
        .filter(Number.isFinite);
      if (!estimates.length) continue;
      const dates =
        history.get(movement.exerciseId) ?? new Map<string, number>();
      dates.set(date, Math.max(dates.get(date) ?? 0, ...estimates));
      history.set(movement.exerciseId, dates);
    }
  }
  const options = exercises.filter((e) => history.has(e.id));
  const exercise =
    options.find((e) => e.id === selected) ??
    options.find((e) =>
      [...history.get(e.id)!.keys()].some((date) => date >= start),
    ) ??
    options[0];
  const allWeights = dailyBodyweights(state.measurements, today);
  const latest =
    [...state.measurements]
      .filter((entry) => entry.date <= today)
      .sort((a, b) => a.date.localeCompare(b.date))
      .at(-1) ?? null;
  const weights = allWeights.filter((point) => point.date >= start);
  const recent = allWeights.filter((point) => point.date >= addDays(today, -6));
  const average = recent.length
    ? recent.reduce((sum, point) => sum + point.weight, 0) / recent.length
    : null;
  const strength: StrengthPoint[] = [...(history.get(exercise?.id ?? "") ?? [])]
    .filter(([date]) => date >= start && date <= today)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, estimate]) => {
      const weighed = allWeights.filter((point) => point.date <= date).at(-1);
      // Never infer past bodyweight from a later weigh-in or carry it forward indefinitely.
      const paired = weighed && gap(date, weighed.date) <= 14 ? weighed : null;
      return {
        date,
        estimate,
        bodyweight: paired?.weight ?? null,
        weighInDate: paired?.date ?? null,
        relative: paired ? estimate / paired.weight : null,
      };
    });
  const paired = strength.filter((point) => point.relative !== null);
  const weightChange = change(
    weights.map((point) => ({ date: point.date, value: point.weight })),
  );
  const strengthChange = change(
    strength.map((point) => ({ date: point.date, value: point.estimate })),
  );
  const relativeChange =
    strength.at(-1)?.relative != null
      ? change(
          paired.map((point) => ({ date: point.date, value: point.relative! })),
        )
      : null;
  return {
    today,
    start,
    days,
    options,
    exercise,
    latest,
    weights,
    average,
    averageDays: recent.length,
    strength,
    latestStrength: strength.at(-1) ?? null,
    weightChange,
    strengthChange,
    relativeChange,
  };
}
