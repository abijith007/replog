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
import { qualifiesForStrength } from "./strength-sets";

const age = (a: string, b: string) =>
  (Date.parse(a + "T12:00:00Z") - Date.parse(b + "T12:00:00Z")) / 86400000;

type LiftResult = {
  date: string;
  estimate: number;
  weight: number;
  reps: number;
};

const region = (muscle: Exercise["muscle"]) =>
  ["Chest", "Shoulders", "Triceps"].includes(muscle)
    ? "Push"
    : ["Back", "Biceps", "Forearms"].includes(muscle)
      ? "Pull"
      : ["Quads", "Hamstrings", "Glutes", "Calves"].includes(muscle)
        ? "Legs"
        : "Core";
const regions = ["Push", "Pull", "Legs"] as const;

export function strengthPresentation(
  data: ReturnType<typeof overallBodyweightStrength>,
) {
  return {
    label: data.enoughStrength ? "Overall strength" : "Strength estimate",
    change: data.strengthChange,
    status: data.confidence,
  };
}

/** Derive the baseline from all saved history; the date filter only crops the chart. */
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
  const histories = new Map<string, Map<string, LiftResult[]>>();
  const contexts = new Map<string, { exerciseId: string; gymId?: string }>();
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
      const values = movement.sets
        .filter(qualifiesForStrength)
        .map((row) => ({
          date,
          weight: row.weight,
          reps: row.reps,
          estimate: e1rm(row.weight, row.reps),
        }))
        .filter((row) => Number.isFinite(row.estimate));
      if (!values.length) continue;
      const key = workout.gymId
        ? `${movement.exerciseId}@${workout.gymId}`
        : movement.exerciseId;
      contexts.set(key, {
        exerciseId: movement.exerciseId,
        gymId: workout.gymId,
      });
      const dates = histories.get(key) ?? new Map<string, LiftResult[]>();
      dates.set(date, [...(dates.get(date) ?? []), ...values]);
      histories.set(key, dates);
    }
  }
  const candidates = [...histories].map(([id, dates]) => {
    const context = contexts.get(id)!;
    const definition = lookup.get(context.exerciseId)!;
    const values = [...dates]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, sets]) =>
        sets.reduce((a, b) => (a.estimate >= b.estimate ? a : b)),
      );
    // Average observations within each lift before combining lifts. A training
    // date counts once, and an untrained lift's average does not drift over time.
    const averages = values.map((point, index) => {
      const observations = values
        .slice(0, index + 1)
        .filter((prior) => age(point.date, prior.date) <= 28)
        .slice(-3);
      return {
        date: point.date,
        estimate:
          observations.reduce((sum, row) => sum + row.estimate, 0) /
          observations.length,
        observations: observations.length,
        dates: observations.map((row) => row.date),
      };
    });
    const multipleGyms =
      [...contexts.values()].filter(
        (row) => row.exerciseId === context.exerciseId,
      ).length > 1;
    const gym = context.gymId
      ? state.gyms?.find((row) => row.id === context.gymId)?.name
      : undefined;
    return {
      id,
      exerciseId: context.exerciseId,
      gymId: context.gymId,
      name: `${definition.name}${multipleGyms ? ` · ${gym ?? "Unspecified gym"}` : ""}`,
      muscle: definition.muscle,
      region: region(definition.muscle),
      values,
      averages,
      baseline: values[0]?.estimate ?? null,
      readyDate: values[0]?.date,
    };
  });
  const cohort = candidates.filter((lift) => lift.baseline !== null);
  const dates = [
    ...new Set(
      cohort.flatMap((lift) => lift.values.map((point) => point.date)),
    ),
  ].sort();
  const at = (lift: (typeof cohort)[number], date: string) => {
    if (!lift.readyDate || date < lift.readyDate) return null;
    // Use the actual best qualifying set from the latest recorded training date.
    // No rolling median, average, interpolation or recency weighting.
    return (
      lift.values
        .filter((point) => point.date <= date && age(date, point.date) <= 28)
        .at(-1) ?? null
    );
  };
  let index = 100;
  let averageIndex = 100;
  let segment = 0;
  const accumulated = new Map<
    string,
    {
      id: string;
      name: string;
      muscle: Exercise["muscle"];
      current: LiftResult;
      previous: LiftResult;
      change: number;
      contribution: number;
    }
  >();
  const allStrength = dates
    .map((date, i) => {
      const previousDate = dates[i - 1];
      const matched = cohort.flatMap((lift) => {
        const current = at(lift, date);
        const previous = previousDate ? at(lift, previousDate) : null;
        // Compare actual observations no more than 28 days apart.
        return current && previous && age(date, previous.date) <= 28
          ? [{ lift, current, previous }]
          : [];
      });
      if (previousDate && !matched.length) {
        segment++;
      }
      // Each represented region has equal influence, regardless of exercise count/load.
      const regionalLevels = [
        ...new Set(matched.map((row) => row.lift.region)),
      ].map((group) => {
        const rows = matched.filter((row) => row.lift.region === group);
        const averageLevel = (phase: "current" | "previous") =>
          rows.reduce(
            (sum, row) =>
              sum +
              row.lift.averages.find((point) => point.date === row[phase].date)!
                .estimate /
                row.lift.baseline!,
            0,
          ) / rows.length;
        return {
          before:
            rows.reduce(
              (sum, row) => sum + row.previous.estimate / row.lift.baseline!,
              0,
            ) / rows.length,
          after:
            rows.reduce(
              (sum, row) => sum + row.current.estimate / row.lift.baseline!,
              0,
            ) / rows.length,
          averageBefore: averageLevel("previous"),
          averageAfter: averageLevel("current"),
        };
      });
      const before = regionalLevels.reduce(
        (sum, level) => sum + level.before,
        0,
      );
      const after = regionalLevels.reduce((sum, level) => sum + level.after, 0);
      const change = before ? (after / before - 1) * 100 : null;
      const averageBefore = regionalLevels.reduce(
        (sum, level) => sum + level.averageBefore,
        0,
      );
      const averageAfter = regionalLevels.reduce(
        (sum, level) => sum + level.averageAfter,
        0,
      );
      const averageChange = averageBefore
        ? (averageAfter / averageBefore - 1) * 100
        : null;
      // Contributions use the same matched lifts and regional aggregation as the
      // index. New or different-gym lifts cannot inflate an existing comparison.
      const contributors = before
        ? matched
            .map((row) => {
              const count = matched.filter(
                (other) => other.lift.region === row.lift.region,
              ).length;
              return {
                id: row.lift.id,
                name: row.lift.name,
                muscle: row.lift.muscle,
                current: row.current,
                previous: row.previous,
                change:
                  (row.current.estimate / row.previous.estimate - 1) * 100,
                contribution:
                  ((row.current.estimate - row.previous.estimate) /
                    row.lift.baseline! /
                    count /
                    before) *
                  100,
              };
            })
            .filter((row) => Math.abs(row.contribution) > 0.0001)
            .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))
        : [];
      for (const row of contributors) {
        const prior = accumulated.get(row.id),
          first = prior?.previous ?? row.previous;
        accumulated.set(row.id, {
          ...row,
          previous: first,
          change: (row.current.estimate / first.estimate - 1) * 100,
          contribution:
            (prior?.contribution ?? 0) + (index * row.contribution) / 100,
        });
      }
      if (change !== null) index *= 1 + change / 100;
      if (averageChange !== null) averageIndex *= 1 + averageChange / 100;
      const lifts = cohort.flatMap((lift) => {
        const current = lift.values.find((point) => point.date === date);
        if (!current) return [];
        const prior = lift.values.filter((point) => point.date < date).at(-1);
        const previous = prior && age(date, prior.date) <= 28 ? prior : null;
        return [
          {
            id: lift.id,
            name: lift.name,
            muscle: lift.muscle,
            current,
            previous,
            change: previous
              ? (current.estimate / previous.estimate - 1) * 100
              : null,
          },
        ];
      });
      return {
        date,
        index,
        averageIndex,
        averageChange,
        averageCoverage: cohort.flatMap((lift) => {
          const current = at(lift, date);
          const average =
            current &&
            lift.averages.find((point) => point.date === current.date);
          return average
            ? [
                {
                  id: lift.id,
                  name: lift.name,
                  observations: average.observations,
                  dates: average.dates,
                },
              ]
            : [];
        }),
        segment,
        change,
        previousDate: change === null ? null : previousDate,
        lifts,
        contributors,
        drivers: [...accumulated.values()]
          .filter((row) => Math.abs(row.contribution) > 0.0001)
          .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution)),
      };
    })
    .filter((point) => cohort.some((lift) => at(lift, point.date)));
  const strength = allStrength.filter(
    (point) => point.date >= weightData.start,
  );
  const baselineDate = allStrength[0]?.date;
  const latestStrength = allStrength.at(-1) ?? null;
  const fresh =
    latestStrength && age(weightData.today, latestStrength.date) <= 28;
  const strengthChange =
    fresh && allStrength.some((point) => point.change !== null)
      ? latestStrength.index - 100
      : null;
  const strengthAverageChange =
    strengthChange !== null ? latestStrength!.averageIndex - 100 : null;
  const activeLifts = cohort.filter(
    (lift) =>
      at(lift, weightData.today) &&
      lift.values.filter(
        (point) =>
          point.date <= weightData.today &&
          age(weightData.today, point.date) <= 28,
      ).length >= 2,
  );
  const coverage = regions.map((name) => ({
    name,
    lifts: activeLifts.filter((lift) => lift.region === name).length,
  }));
  const missingRegions = coverage
    .filter((group) => !group.lifts)
    .map((group) => group.name);
  const trendStart = allStrength.find(
    (point) =>
      point.date >= addDays(weightData.today, -27) &&
      point.segment === latestStrength?.segment,
  );
  const recentStrengthChange =
    fresh &&
    trendStart &&
    latestStrength.date !== trendStart.date &&
    trendStart.segment === latestStrength.segment
      ? (latestStrength.index / trendStart.index - 1) * 100
      : null;
  const confidence = !fresh
    ? "No recent comparisons"
    : !activeLifts.length || recentStrengthChange === null
      ? "Building baseline"
      : missingRegions.length
        ? "Limited coverage"
        : "Supported trend";
  const allWeights = dailyBodyweights(state.measurements, weightData.today);
  // Compare the weight line with the strength baseline's week, not an unrelated
  // first-ever weigh-in. Fall back explicitly when that week has no weight log.
  const referenceWeights = baselineDate
    ? allWeights.filter(
        (point) =>
          point.date <= baselineDate && point.date >= addDays(baselineDate, -6),
      )
    : [];
  const weightBaseline = referenceWeights.length
    ? referenceWeights.reduce((sum, point) => sum + point.weight, 0) /
      referenceWeights.length
    : (allWeights[0]?.weight ?? null);
  const weightBaselineDate = referenceWeights.length
    ? baselineDate
    : allWeights[0]?.date;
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
  const baselineWeight = averageAt(trendStart?.date),
    endingWeight = averageAt(weightData.today);
  const comparisonWeightChange =
    trendStart &&
    fresh &&
    age(weightData.today, trendStart.date) >= 14 &&
    baselineWeight.value !== null &&
    endingWeight.value !== null
      ? (endingWeight.value / baselineWeight.value - 1) * 100
      : null;
  const enoughStrength =
    !missingRegions.length && recentStrengthChange !== null;
  const headline = !enoughStrength
    ? "Building your overall strength baseline"
    : recentStrengthChange >= 3
      ? comparisonWeightChange !== null && comparisonWeightChange <= -0.5
        ? "Getting stronger while getting lighter"
        : comparisonWeightChange !== null && comparisonWeightChange >= 0.5
          ? "Getting stronger; weight is also trending up"
          : "Your overall strength is improving"
      : recentStrengthChange <= -3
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
    waitingLifts: candidates
      .filter((lift) => lift.values.length < 2)
      .map((lift) => ({
        id: lift.id,
        name: lift.name,
        days: lift.values.length,
      })),
    coverage,
    missingRegions,
    confidence,
    activeLifts: activeLifts.length,
    injuryEvents,
    today: weightData.today,
    start: weightData.start,
    days: weightData.days,
    latest: weightData.latest,
    weights: weightData.weights,
    average: weightData.average,
    averageDays: weightData.averageDays,
    weightBaseline,
    weightBaselineDate,
    weightBaselineDays: referenceWeights.length || (allWeights.length ? 1 : 0),
    weightChange:
      weightBaseline !== null && allWeights.length >= 2
        ? (allWeights.at(-1)!.weight / weightBaseline - 1) * 100
        : null,
    strength,
    latestStrength,
    strengthChange,
    strengthAverageChange,
    recentStrengthChange,
    cohort,
    baselineDate,
    baselineWeight,
    endingWeight,
    comparisonWeightChange,
    headline,
    enoughStrength,
  };
}
