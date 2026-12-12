import { performanceEligible } from "./workout-context";
import type { SetEntry, Workout, WorkoutExercise } from "./model";

/** Use the last recorded set, even if an earlier row was filled in last. */
export function latestRecordedSet(exercise: WorkoutExercise) {
  const logged = exercise.sets.filter(
    (row) => row.done && row.reps > 0 && Number.isFinite(row.weight),
  );
  const lastRecorded = logged.reduce<SetEntry | undefined>(
    (last, row) =>
      row.recordedAt !== undefined && row.recordedAt >= (last?.recordedAt ?? -1)
        ? row
        : last,
    undefined,
  );
  return (
    lastRecorded ??
    logged.find((row) => row.id === exercise.weightAnchorSetId) ??
    logged.at(-1)
  );
}

export function recentRecordedSet(
  workouts: Workout[],
  exerciseId: string,
  before: number,
  excludeId: string,
) {
  const cutoff = Math.min(before, Date.now());
  let mostRecent: SetEntry | undefined;
  let mostRecentTime = -Infinity;
  for (const workout of workouts) {
    const completedAt = Date.parse(workout.completedAt);
    if (
      workout.sample ||
      workout.id === excludeId ||
      !(completedAt <= cutoff && completedAt > mostRecentTime)
    )
      continue;
    const exercise = workout.exercises.find(
      (entry) => entry.exerciseId === exerciseId,
    );
    const row = exercise && latestRecordedSet(exercise);
    if (row) {
      mostRecent = row;
      mostRecentTime = completedAt;
    }
  }
  return mostRecent;
}

export function repPickerChoices({
  value,
  suggestion,
  anchorReps,
  expanded,
  max,
  nearbyRadius = 5,
}: {
  value: number | null;
  suggestion: number;
  anchorReps?: number;
  expanded: boolean;
  max: number;
  nearbyRadius?: number;
}) {
  const nearby = !expanded && anchorReps !== undefined;
  const start = nearby ? Math.max(1, anchorReps - nearbyRadius) : 1;
  const end = Math.min(max, nearby ? anchorReps + nearbyRadius : 30);
  return [
    ...new Set(
      [
        ...Array.from(
          { length: Math.max(0, end - start + 1) },
          (_, i) => start + i,
        ),
        ...(anchorReps !== undefined ? [anchorReps] : [suggestion]),
        ...(value === null ? [] : [value]),
      ].filter((n) => Number.isInteger(n) && n >= 1 && n <= max),
    ),
  ].sort((a, b) => a - b);
}

/** Explicit weight edits win, including when an earlier set is edited later. */
export function latestEnteredWeight(exercise: WorkoutExercise) {
  const entered = (row: WorkoutExercise["sets"][number]) =>
    (row.entered
      ? row.entered.weight
      : row.done || (row.weight > 0 && row.reps > 0)) &&
    Number.isFinite(row.weight) &&
    row.weight >= 0;
  const anchor =
    exercise.sets.find(
      (row) => row.id === exercise.weightAnchorSetId && entered(row),
    ) ?? [...exercise.sets].reverse().find(entered);
  return anchor?.weight;
}

/** Recent completed working loads for this movement, in canonical kilograms. */
export function recentExerciseWeights(
  workouts: Workout[],
  exerciseId: string,
  now = Date.now(),
) {
  return [...workouts]
    .filter(
      (w) =>
        !w.sample &&
        performanceEligible(w) &&
        w.completedAt &&
        Date.parse(w.completedAt) <= now &&
        w.exercises.some((e) => e.exerciseId === exerciseId),
    )
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt))
    .slice(0, 6)
    .flatMap((w) =>
      w.exercises
        .filter((e) => e.exerciseId === exerciseId && e.tracking !== "cardio")
        .flatMap((e) =>
          e.sets
            .filter(
              (s) =>
                s.done &&
                s.kind !== "warmup" &&
                Number.isFinite(s.weight) &&
                s.weight >= 0 &&
                s.weight <= 2000 &&
                s.reps > 0,
            )
            .map((s) => s.weight),
        ),
    );
}

/** A short, exercise-specific list; the full supported range remains available. */
export function weightPickerChoices({
  value,
  suggestion,
  history = [],
  unit,
  max,
  expanded = false,
  anchorWeight,
  increment,
}: {
  value: number | null;
  suggestion: number;
  history?: number[];
  unit?: string;
  max: number;
  expanded?: boolean;
  anchorWeight?: number;
  increment?: number;
}) {
  const step =
    increment && Number.isFinite(increment) && increment > 0
      ? increment
      : unit === "lb"
        ? 5
        : 2.5;
  const valid = (n: number) => Number.isFinite(n) && n >= 0 && n <= max;
  const recent = history.filter(valid);
  if (increment && Number.isFinite(increment) && increment > 0) {
    const anchor =
      anchorWeight !== undefined && valid(anchorWeight)
        ? anchorWeight
        : value !== null && valid(value)
          ? value
          : suggestion > 0 && valid(suggestion)
            ? suggestion
            : ([...recent].sort((a, b) => a - b)[
                Math.floor(recent.length / 2)
              ] ?? 0);
    let low = Math.max(
      0,
      anchor - (anchorWeight !== undefined ? 15 : step * 5),
    );
    let high = Math.min(
      max,
      anchor +
        (anchorWeight !== undefined ? (unit === "lb" ? 50 : 25) : step * 5),
    );
    if (expanded) {
      low = 0;
      high = max;
    }
    let first = Math.ceil((low - anchor) / step - 1e-8);
    let last = Math.floor((high - anchor) / step + 1e-8);
    // Keep native phone menus responsive; custom entry always accepts the full range.
    if (last - first > 1000) {
      first = Math.max(first, Math.floor(-500));
      last = Math.min(last, first + 1000);
      first = Math.max(Math.ceil(-anchor / step), last - 1000);
    }
    return [
      ...new Set(
        [
          ...Array.from(
            { length: Math.max(0, last - first + 1) },
            (_, i) => anchor + (first + i) * step,
          ),
          anchor,
          ...(value !== null && valid(value) ? [value] : []),
          ...recent.filter((n) => n >= low && n <= high).slice(0, 3),
        ]
          .filter(valid)
          .map((n) => Number(n.toFixed(2))),
      ),
    ].sort((a, b) => a - b);
  }
  if (!expanded && anchorWeight !== undefined && valid(anchorWeight)) {
    const anchorLoad = Number(anchorWeight.toFixed(2));
    const low = Math.max(0, anchorLoad - 15);
    const high = Math.min(max, anchorLoad + (unit === "lb" ? 50 : 25));
    const start = Math.ceil(low / step);
    const end = Math.floor(high / step);
    return [
      ...new Set(
        [
          ...Array.from(
            { length: Math.max(0, end - start + 1) },
            (_, i) => (start + i) * step,
          ),
          anchorWeight,
          ...recent.filter((n) => n >= low && n <= high).slice(0, 3),
          ...(value !== null && valid(value) ? [value] : []),
        ].map((n) => Number(n.toFixed(2))),
      ),
    ].sort((a, b) => a - b);
  }
  const ordered = [...recent].sort((a, b) => a - b);
  const median = ordered[Math.floor(ordered.length / 2)] ?? 0;
  const anchor =
    value !== null && valid(value)
      ? value
      : suggestion > 0 && valid(suggestion)
        ? suggestion
        : median;
  let start = Math.max(0, Math.round(anchor / step) - 5);
  let end = Math.min(Math.floor(max / step), start + 10);
  if (ordered.length) {
    const low =
      Math.floor(ordered[Math.floor((ordered.length - 1) * 0.1)] / step) - 1;
    const high =
      Math.ceil(ordered[Math.ceil((ordered.length - 1) * 0.9)] / step) + 1;
    if (high - low <= 12 && anchor >= low * step && anchor <= high * step) {
      start = Math.max(0, Math.min(low, Math.floor(anchor / step) - 1));
      end = Math.min(
        Math.floor(max / step),
        Math.max(high, Math.ceil(anchor / step) + 1),
      );
    }
  }
  if (expanded) {
    start = 0;
    end = Math.floor(max / step);
  }
  return [
    ...new Set(
      [
        ...Array.from(
          { length: end - start + 1 },
          (_, i) => (start + i) * step,
        ),
        ...recent
          .filter((n) => n >= start * step && n <= end * step)
          .slice(0, 3),
        suggestion,
        ...(value === null ? [] : [value]),
      ]
        .filter(valid)
        .map((n) => Number(n.toFixed(2))),
    ),
  ].sort((a, b) => a - b);
}
