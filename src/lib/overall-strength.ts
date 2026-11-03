import { performanceEligible } from "./workout-context";
import type { AppState, Exercise } from "./model";
import {
  bodyweightStrength,
  comparableStrength,
  dailyBodyweights,
} from "./bodyweight-strength";
import { e1rm, localDate } from "./training";
import { insightHistory } from "./insights";
import { isTimedHold } from "./exercise-tracking";
import { addDays } from "./planning";

const age = (a: string, b: string) =>
  (Date.parse(a + "T12:00:00Z") - Date.parse(b + "T12:00:00Z")) / 86400000;

/** A fixed basket of repeated lifts, each normalized to its own baseline. No raw loads or volume are summed. */
export function overallBodyweightStrength(
  state: AppState,
  exercises: Exercise[],
  days = 84,
  now = new Date(),
) {
  const weightData = bodyweightStrength(state, exercises, undefined, days, now);
  const lookup = new Map(
    exercises
      .filter(comparableStrength)
      .map((exercise) => [exercise.id, exercise]),
  );
  const histories = new Map<string, Map<string, number>>();
  for (const workout of insightHistory(state, now).filter(
    performanceEligible,
  )) {
    const date = localDate(workout.startedAt);
    if (date < weightData.start) continue;
    for (const movement of workout.exercises) {
      if (
        !lookup.has(movement.exerciseId) ||
        movement.tracking === "cardio" ||
        isTimedHold(movement)
      )
        continue;
      const values = movement.sets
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
      if (!values.length) continue;
      const dates =
        histories.get(movement.exerciseId) ?? new Map<string, number>();
      dates.set(date, Math.max(dates.get(date) ?? 0, ...values));
      histories.set(movement.exerciseId, dates);
    }
  }
  const lastDate = [...histories.values()]
    .flatMap((dates) => [...dates.keys()])
    .sort()
    .at(-1);
  const cohort = [...histories]
    .filter(
      ([, dates]) =>
        dates.size >= 2 &&
        !!lastDate &&
        [...dates.keys()].some((date) => age(lastDate, date) <= 28),
    )
    .map(([id, dates]) => ({
      id,
      name: lookup.get(id)!.name,
      values: [...dates]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, estimate]) => ({ date, estimate })),
    }));
  const dates = [
    ...new Set(
      cohort.flatMap((lift) => lift.values.map((point) => point.date)),
    ),
  ].sort();
  const at = (lift: (typeof cohort)[number], date: string) => {
    const row = lift.values.filter((point) => point.date <= date).at(-1);
    return row && age(date, row.date) <= 28 ? row : null;
  };
  const baselineDate = dates.find(
    (date) => cohort.length && cohort.every((lift) => at(lift, date)),
  );
  const baselines = new Map(
    cohort.map((lift) => [
      lift.id,
      baselineDate ? at(lift, baselineDate)!.estimate : 0,
    ]),
  );
  const strength = baselineDate
    ? dates
        .filter(
          (date) =>
            date >= baselineDate && cohort.every((lift) => at(lift, date)),
        )
        .map((date) => ({
          date,
          index:
            (cohort.reduce(
              (sum, lift) =>
                sum + at(lift, date)!.estimate / baselines.get(lift.id)!,
              0,
            ) /
              cohort.length) *
            100,
        }))
    : [];
  const strengthChange =
    strength.length >= 2 ? strength.at(-1)!.index - 100 : null;
  const allWeights = dailyBodyweights(state.measurements, weightData.today);
  const averageAt = (date?: string) => {
    const rows = date
      ? allWeights.filter(
          (point) => point.date <= date && point.date >= addDays(date, -6),
        )
      : [];
    return {
      days: rows.length,
      value:
        rows.length >= 3
          ? rows.reduce((sum, row) => sum + row.weight, 0) / rows.length
          : null,
    };
  };
  const baselineWeight = averageAt(baselineDate),
    endingWeight = averageAt(strength.at(-1)?.date);
  const comparisonWeightChange =
    baselineDate &&
    strength.length >= 2 &&
    age(strength.at(-1)!.date, baselineDate) >= 7 &&
    baselineWeight.value !== null &&
    endingWeight.value !== null
      ? (endingWeight.value / baselineWeight.value - 1) * 100
      : null;
  const enoughStrength = cohort.length >= 2 && strengthChange !== null;
  const headline = !enoughStrength
    ? "Building your overall strength baseline"
    : strengthChange >= 1
      ? comparisonWeightChange !== null && comparisonWeightChange <= -0.5
        ? "Getting stronger while getting lighter"
        : comparisonWeightChange !== null && comparisonWeightChange >= 0.5
          ? "Getting stronger; weight is also trending up"
          : "Your overall strength is improving"
      : strengthChange <= -1
        ? "Your overall strength estimate is lower"
        : comparisonWeightChange !== null && comparisonWeightChange <= -0.5
          ? "Getting lighter while maintaining strength"
          : "Your overall strength is holding steady";
  const injuryEvents = state.workouts
    .flatMap((workout) => {
      const date = localDate(workout.startedAt);
      return workout.injury &&
        !workout.sample &&
        date >= weightData.start &&
        date <= weightData.today &&
        Date.parse(workout.startedAt) <= now.getTime() &&
        Date.parse(workout.completedAt) <= now.getTime()
        ? [
            {
              workoutId: workout.id,
              date,
              name: workout.name,
              injury: workout.injury,
            },
          ]
        : [];
    })
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) || a.workoutId.localeCompare(b.workoutId),
    );
  return {
    injuryEvents,
    today: weightData.today,
    start: weightData.start,
    days: weightData.days,
    latest: weightData.latest,
    weights: weightData.weights,
    average: weightData.average,
    averageDays: weightData.averageDays,
    weightChange: weightData.weightChange,
    strength,
    latestStrength: strength.at(-1) ?? null,
    strengthChange,
    cohort,
    baselineDate,
    baselineWeight,
    endingWeight,
    comparisonWeightChange,
    headline,
    enoughStrength,
  };
}
