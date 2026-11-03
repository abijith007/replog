import { performanceEligible } from "./workout-context";
import type { AppState, Exercise, Workout } from "./model";
import { dailyBodyweights, comparableStrength } from "./bodyweight-strength";
import { insightHistory } from "./insights";
import { addDays } from "./planning";
import { e1rm, localDate, weekStart } from "./training";
import { isTimedHold } from "./exercise-tracking";

export function weeklyCheckin(
  state: AppState,
  exercises: Exercise[],
  offset = 0,
  now = new Date(),
) {
  const today = localDate(now);
  const from = addDays(localDate(weekStart(now)), Math.min(0, offset) * 7);
  const through = [addDays(from, 6), today].sort()[0];
  const previousFrom = addDays(from, -7),
    previousThrough = addDays(through, -7);
  const history = insightHistory(state, now);
  const within = (date: string, start: string, end: string) =>
    date >= start && date <= end;
  const workouts = (start: string, end: string) =>
    history.filter((w) => within(localDate(w.startedAt), start, end));
  const current = workouts(from, through),
    previous = workouts(previousFrom, previousThrough);
  const weights = dailyBodyweights(state.measurements, today);
  const weightAverage = (start: string, end: string) => {
    const rows = weights.filter((row) => within(row.date, start, end));
    return {
      days: rows.length,
      value: rows.length
        ? rows.reduce((sum, row) => sum + row.weight, 0) / rows.length
        : null,
    };
  };
  const weight = weightAverage(from, through),
    previousWeight = weightAverage(previousFrom, previousThrough);
  const weightChange =
    weight.days >= 3 && previousWeight.days >= 3
      ? weight.value! - previousWeight.value!
      : null;
  const waistLatest = (start: string, end: string) =>
    [...(state.bodyMetrics ?? [])]
      .filter((row) => row.metric === "Waist" && within(row.date, start, end))
      .sort((a, b) => a.date.localeCompare(b.date))
      .at(-1) ?? null;
  const waist = waistLatest(from, through),
    previousWaist = waistLatest(previousFrom, previousThrough);
  const waistChange =
    waist && previousWaist ? waist.value - previousWaist.value : null;
  const stepAverage = (start: string, end: string) => {
    const rows = (state.dailySteps ?? []).filter((row) =>
      within(row.date, start, end),
    );
    return {
      days: rows.length,
      value: rows.length
        ? rows.reduce((sum, row) => sum + row.steps, 0) / rows.length
        : null,
    };
  };
  const steps = stepAverage(from, through),
    previousSteps = stepAverage(previousFrom, previousThrough);
  const lookup = new Map(
    exercises
      .filter(comparableStrength)
      .map((exercise) => [exercise.id, exercise]),
  );
  const strength = (sessions: Workout[]) => {
    const values = new Map<string, number>();
    for (const workout of sessions.filter(performanceEligible))
      for (const exercise of workout.exercises) {
        if (
          !lookup.has(exercise.exerciseId) ||
          exercise.tracking === "cardio" ||
          isTimedHold(exercise)
        )
          continue;
        const estimates = exercise.sets
          .filter(
            (row) =>
              row.done &&
              row.kind !== "warmup" &&
              row.weight > 0 &&
              row.reps >= 1 &&
              row.reps <= 12,
          )
          .map((row) => e1rm(row.weight, row.reps));
        if (estimates.length)
          values.set(
            exercise.exerciseId,
            Math.max(values.get(exercise.exerciseId) ?? 0, ...estimates),
          );
      }
    return values;
  };
  const currentStrength = strength(current),
    previousStrength = strength(previous);
  const lifts = [...currentStrength]
    .flatMap(([id, value]) => {
      const before = previousStrength.get(id);
      return before
        ? [
            {
              id,
              name: lookup.get(id)!.name,
              current: value,
              previous: before,
              change: (value / before - 1) * 100,
            },
          ]
        : [];
    })
    .sort((a, b) => b.change - a.change);
  const improved = lifts.filter((lift) => lift.change >= 1).length;
  const declined = lifts.filter((lift) => lift.change <= -1).length;
  const headline =
    weightChange !== null &&
    weightChange < -0.1 &&
    improved > 0 &&
    declined === 0
      ? "Weight trending down; estimated strength up."
      : improved > 0
        ? `${improved} lift${improved === 1 ? "" : "s"} improved this week.`
        : current.length
          ? `${current.length} session${current.length === 1 ? "" : "s"} recorded this week.`
          : "Build your weekly baseline.";
  const focus = !current.length
    ? "Complete a session to start this week’s review."
    : declined > 0
      ? "Review the lifts that dipped before changing their targets."
      : weight.days < 3 || previousWeight.days < 3
        ? "Log bodyweight on three days per week to reveal a steadier trend."
        : steps.days < 3
          ? "Log steps on more days to make your movement comparison useful."
          : "Keep comparing the same lifts and rep ranges next week.";
  return {
    from,
    through,
    previousFrom,
    previousThrough,
    partial: through < addDays(from, 6),
    current,
    previous,
    weight,
    previousWeight,
    weightChange,
    waist,
    previousWaist,
    waistChange,
    steps,
    previousSteps,
    lifts,
    improved,
    declined,
    headline,
    focus,
  };
}
