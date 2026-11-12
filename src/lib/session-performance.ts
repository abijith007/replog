import type { AppState, Exercise, SetEntry, Workout } from "./model";
import { comparableStrength } from "./bodyweight-strength";
import { insightHistory } from "./insights";
import { performanceEligible } from "./workout-context";
import { isTimedHold } from "./exercise-tracking";
import { e1rm, localDate, weekStart } from "./training";
import { addDays } from "./planning";
import { qualifiesForStrength } from "./strength-sets";

const sameLoad = (a: number, b: number) => Math.abs(a - b) < 0.025;
const change = (current: number, previous: number) =>
  (current / previous - 1) * 100;
const routineKey = (workout: Workout) =>
  `${workout.routineId ?? `manual:${workout.name.trim().toLowerCase()}`}:${workout.variationId ?? "base"}:${workout.gymId ?? "unspecified"}`;
function summarise(sets: SetEntry[]) {
  const topWeight = Math.max(...sets.map((set) => set.weight));
  const top = sets.filter((set) => sameLoad(set.weight, topWeight));
  return {
    sets: sets.length,
    reps: sets.reduce((sum, set) => sum + set.reps, 0),
    volume: sets.reduce((sum, set) => sum + set.weight * set.reps, 0),
    topWeight,
    topSets: top.length,
    topReps: top.reduce((sum, set) => sum + set.reps, 0),
    bestEstimate: Math.max(
      0,
      ...sets
        .filter(qualifiesForStrength)
        .map((set) => e1rm(set.weight, set.reps)),
    ),
  };
}

/** Actual session work complements the strength estimate; volume is not a 1RM measure.
 * Exercise and gym identities must match. No workout data is persisted or rewritten.
 */
export function sessionPerformance(
  state: AppState,
  exercises: Exercise[],
  now = new Date(),
  options: { includeLighterWeeks?: boolean } = {},
) {
  const lookup = new Map(
    exercises
      .filter(comparableStrength)
      .map((exercise) => [exercise.id, exercise]),
  );
  const prior = new Map<
    string,
    {
      workoutId: string;
      date: string;
      completedAt: string;
      sets: SetEntry[];
      summary: ReturnType<typeof summarise>;
    }
  >();
  const records = [];
  for (const workout of insightHistory(state, now)
    .filter(performanceEligible)
    .slice()
    .reverse()) {
    if (
      !options.includeLighterWeeks &&
      ((workout.programContext?.loadPercent ?? 100) < 100 ||
        (workout.programContext?.setsPercent ?? 100) < 100)
    )
      continue;
    for (const movement of workout.exercises) {
      const exercise = lookup.get(movement.exerciseId);
      if (!exercise || movement.tracking === "cardio" || isTimedHold(movement))
        continue;
      const sets = movement.sets.filter(
        (set) =>
          set.done &&
          set.kind !== "warmup" &&
          set.weight > 0 &&
          set.reps > 0 &&
          Number.isFinite(set.weight * set.reps),
      );
      if (!sets.length) continue;
      const current = summarise(sets),
        date = localDate(workout.startedAt);
      const key = `${exercise.id}:${routineKey(workout)}`;
      const candidate = prior.get(key);
      // Long gaps and lighter program weeks describe different workloads.
      const gap = candidate
        ? (Date.parse(workout.startedAt) - Date.parse(candidate.completedAt)) /
          86400000
        : null;
      const previous =
        candidate &&
        candidate.workoutId !== workout.id &&
        gap !== null &&
        gap >= 0 &&
        gap <= 90
          ? candidate
          : null;
      const commonLoad = previous
        ? sets
            .map((set) => set.weight)
            .filter((load) =>
              previous.sets.some((set) => sameLoad(set.weight, load)),
            )
            .sort((a, b) => b - a)[0]
        : undefined;
      const atLoad = (rows: SetEntry[], load: number) => {
        const matched = rows.filter((set) => sameLoad(set.weight, load));
        return {
          sets: matched.length,
          reps: matched.reduce((sum, set) => sum + set.reps, 0),
        };
      };
      const sharedLoad =
        commonLoad === undefined || !previous
          ? null
          : {
              weight: commonLoad,
              current: atLoad(sets, commonLoad),
              previous: atLoad(previous.sets, commonLoad),
            };
      const matchedSets = previous
        ? Math.min(sets.length, previous.sets.length)
        : 0;
      const matchedVolume = (rows: SetEntry[]) =>
        rows
          .slice()
          .sort((a, b) => b.weight - a.weight || b.reps - a.reps)
          .slice(0, matchedSets)
          .reduce((sum, set) => sum + set.weight * set.reps, 0);
      const loadChange = previous
        ? change(current.topWeight, previous.summary.topWeight)
        : null;
      const volumeChange = previous
        ? change(current.volume, previous.summary.volume)
        : null;
      const matchedWorkChange = previous
        ? change(matchedVolume(sets), matchedVolume(previous.sets))
        : null;
      const bestSetChange =
        previous?.summary.bestEstimate && current.bestEstimate
          ? change(current.bestEstimate, previous.summary.bestEstimate)
          : null;
      const improved = Boolean(
        previous &&
        ((loadChange ?? 0) > 0.1 ||
          (sharedLoad && sharedLoad.current.reps > sharedLoad.previous.reps) ||
          (volumeChange ?? 0) > 0.1),
      );
      records.push({
        workoutId: workout.id,
        workoutName: workout.name,
        routineKey: routineKey(workout),
        startedAt: workout.startedAt,
        comparisonKey: key,
        date,
        exerciseId: exercise.id,
        name: exercise.name,
        muscle: exercise.muscle,
        current,
        previous: previous
          ? { date: previous.date, ...previous.summary }
          : null,
        sharedLoad,
        loadChange,
        volumeChange,
        matchedSets,
        matchedWorkChange,
        bestSetChange,
        improved,
      });
      prior.set(key, {
        workoutId: workout.id,
        date,
        completedAt: workout.completedAt,
        sets,
        summary: current,
      });
    }
  }
  return records.reverse();
}

export type SessionPerformance = ReturnType<typeof sessionPerformance>[number];

/** Latest routine against its previous regular, pain-free occurrence, even when
 * weekdays shift. New/swapped movements never manufacture a gain in matched work.
 */
export function routineWorkComparison(
  state: AppState,
  exercises: Exercise[],
  now = new Date(),
) {
  const history = insightHistory(state, now),
    current = history[0];
  if (!current) return null;
  const lighter = (workout: Workout) =>
    (workout.programContext?.loadPercent ?? 100) < 100 ||
    (workout.programContext?.setsPercent ?? 100) < 100;
  const previous = history.find(
    (workout) =>
      workout.id !== current.id &&
      routineKey(workout) === routineKey(current) &&
      performanceEligible(workout) &&
      !lighter(workout) &&
      Date.parse(workout.completedAt) <= Date.parse(current.startedAt) &&
      Date.parse(current.startedAt) - Date.parse(workout.completedAt) <=
        90 * 86400000,
  );
  const paused = !performanceEligible(current) || lighter(current);
  const all = sessionPerformance(state, exercises, now);
  const currentRows = all.filter((row) => row.workoutId === current.id);
  const previousRows = all.filter((row) => row.workoutId === previous?.id);
  const matched = currentRows.filter((row) =>
    previousRows.some((prior) => prior.exerciseId === row.exerciseId),
  );
  const matchedCurrent = matched.reduce(
    (sum, row) => sum + row.current.volume,
    0,
  );
  const matchedPrevious = previousRows
    .filter((row) =>
      matched.some((entry) => entry.exerciseId === row.exerciseId),
    )
    .reduce((sum, row) => sum + row.current.volume, 0);
  return {
    current,
    previous: previous ?? null,
    rows: matched,
    paused,
    currentVolume: matchedCurrent,
    previousVolume: matchedPrevious,
    matched: matched.length,
    total: currentRows.length,
    change:
      !paused && matchedPrevious > 0
        ? change(matchedCurrent, matchedPrevious)
        : null,
  };
}

/** Calendar-week training dose, in actual kg × reps, not a capacity or strength score.
 * The unfinished week is compared only with the same weekdays of the previous week.
 * All eligible weighted work counts, including planned light weeks; those comparisons
 * and pain-limited weeks are labelled rather than presented as performance gains.
 */
export function weeklyWorkCapacity(
  state: AppState,
  exercises: Exercise[],
  days = 28,
  now = new Date(),
) {
  const today = localDate(now),
    start = localDate(
      weekStart(new Date(addDays(today, 1 - days) + "T12:00:00")),
    ),
    currentStart = localDate(weekStart(now)),
    records = sessionPerformance(state, exercises, now, {
      includeLighterWeeks: true,
    }),
    history = insightHistory(state, now);
  const total = (from: string, to: string) => {
    const rows = records.filter((row) => row.date >= from && row.date <= to),
      workouts = history.filter((row) => {
        const date = localDate(row.startedAt);
        return date >= from && date <= to;
      });
    return {
      rows,
      volume: rows.reduce((sum, row) => sum + row.current.volume, 0),
      sets: rows.reduce((sum, row) => sum + row.current.sets, 0),
      reps: rows.reduce((sum, row) => sum + row.current.reps, 0),
      sessions: new Set(rows.map((row) => row.workoutId)).size,
      excluded: workouts.filter((row) => !performanceEligible(row)).length,
      lighter: workouts.filter(
        (row) =>
          performanceEligible(row) &&
          ((row.programContext?.loadPercent ?? 100) < 100 ||
            (row.programContext?.setsPercent ?? 100) < 100),
      ).length,
    };
  };
  const weeks = [];
  for (let date = start; date <= currentStart; date = addDays(date, 7)) {
    const end = date === currentStart ? today : addDays(date, 6),
      baselineStart = addDays(date, -7),
      baselineEnd = addDays(end, -7),
      current = total(date, end),
      baseline = total(baselineStart, baselineEnd),
      limited = current.excluded + baseline.excluded > 0,
      lighter = current.lighter + baseline.lighter > 0,
      currentKeys = new Set(current.rows.map((row) => row.comparisonKey)),
      baselineKeys = new Set(baseline.rows.map((row) => row.comparisonKey));
    weeks.push({
      start: date,
      end,
      baselineStart,
      baselineEnd,
      partial: date === currentStart && now.getDay() !== 6,
      current,
      baseline,
      limited,
      lighter,
      sameMix:
        currentKeys.size === baselineKeys.size &&
        [...currentKeys].every((key) => baselineKeys.has(key)),
      change:
        current.volume > 0 && baseline.volume > 0 && !limited && !lighter
          ? change(current.volume, baseline.volume)
          : null,
    });
  }
  // Empty weeks before the first log add no useful baseline to the chart.
  while (
    weeks.length > 1 &&
    !weeks[0].current.volume &&
    !weeks[0].current.excluded
  )
    weeks.shift();
  return { weeks, current: weeks.at(-1)!, records };
}

/** A separate index of matched exercise volume, never an estimated strength gain. */
export function workCapacityTrend(
  records: SessionPerformance[],
  days = 84,
  now = new Date(),
) {
  const today = localDate(now),
    start = addDays(today, 1 - days);
  const sessions = new Map<string, SessionPerformance[]>();
  for (const row of records
    .slice()
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt))) {
    sessions.set(row.workoutId, [...(sessions.get(row.workoutId) ?? []), row]);
  }
  const firstVolumes = new Map<string, number>();
  const dates = new Map<
    string,
    {
      date: string;
      index: number;
      segment: number;
      sessionChange: number | null;
      latestSession: SessionPerformance[];
      comparisons: SessionPerformance[];
    }
  >();
  let index = 100,
    segment = 0;
  for (const rows of sessions.values()) {
    for (const row of rows)
      if (!firstVolumes.has(row.comparisonKey))
        firstVolumes.set(row.comparisonKey, row.current.volume);
    const matched = rows.filter((row) => row.previous);
    if (dates.size && !matched.length) segment++;
    const group = (muscle: Exercise["muscle"]) =>
      ["Chest", "Shoulders", "Triceps"].includes(muscle)
        ? "Push"
        : ["Back", "Biceps", "Forearms"].includes(muscle)
          ? "Pull"
          : ["Quads", "Hamstrings", "Glutes", "Calves"].includes(muscle)
            ? "Legs"
            : "Core";
    const groups = [...new Set(matched.map((row) => group(row.muscle)))];
    let before = 0,
      after = 0;
    for (const name of groups) {
      const entries = matched.filter((row) => group(row.muscle) === name);
      before +=
        entries.reduce(
          (sum, row) =>
            sum + row.previous!.volume / firstVolumes.get(row.comparisonKey)!,
          0,
        ) / entries.length;
      after +=
        entries.reduce(
          (sum, row) =>
            sum + row.current.volume / firstVolumes.get(row.comparisonKey)!,
          0,
        ) / entries.length;
    }
    if (before) index *= after / before;
    const date = rows[0].date;
    dates.set(date, {
      date,
      index,
      segment,
      sessionChange: before ? (after / before - 1) * 100 : null,
      latestSession: rows,
      comparisons: [...(dates.get(date)?.comparisons ?? []), ...rows],
    });
  }
  const all = [...dates.values()].sort((a, b) => a.date.localeCompare(b.date));
  const latest = all.at(-1) ?? null;
  const hasComparison = records.some((row) => row.previous);
  return {
    points: all.filter((point) => point.date >= start),
    baselineDate: all[0]?.date,
    latest,
    change:
      latest && latest.date >= addDays(today, -27) && hasComparison
        ? latest.index - 100
        : null,
  };
}
