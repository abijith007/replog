import { performanceEligible } from "./workout-context";
import { isTimedHold } from "./exercise-tracking";
import type { AppState, Exercise, Workout, WorkoutExercise } from "./model";
import { muscleGroups } from "./model";
import { addDays } from "./planning";
import { localDate, volume, weekStart } from "./training";
import { insightHistory } from "./insights";

export type TrainingPeriod = 7 | 28 | 84 | 365;
export type TrainingMetric = "duration" | "volume" | "sets" | "reps";
const sets = (e: WorkoutExercise) =>
  e.sets.filter(
    (s) =>
      s.done &&
      s.kind !== "warmup" &&
      (e.tracking === "cardio" || isTimedHold(e)
        ? (s.duration ?? 0) > 0
        : s.reps > 0),
  );

/** Drill into the same completed working sets counted by the muscle charts. */
export function muscleExerciseLogs(
  history: Workout[],
  exercises: Exercise[],
  muscle: Exercise["muscle"],
) {
  const lookup = new Map(exercises.map((exercise) => [exercise.id, exercise]));
  return [...history]
    .filter((workout) => !workout.sample)
    .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))
    .flatMap((workout) =>
      workout.exercises.flatMap((entry) => {
        const exercise = lookup.get(entry.exerciseId);
        const working = sets(entry);
        return exercise?.muscle === muscle &&
          entry.tracking !== "cardio" &&
          working.length
          ? [
              {
                workoutId: workout.id,
                performedAt: workout.startedAt,
                sessionName: workout.name,
                exercise,
                entry,
                sets: working,
              },
            ]
          : [];
      }),
    );
}
const best = (e: WorkoutExercise[]) =>
  e
    .filter((x) => x.tracking !== "cardio" && !isTimedHold(x))
    .flatMap(sets)
    .sort((a, b) => b.weight - a.weight || b.reps - a.reps)[0];

/** Count movements with a new heaviest working load, or more reps at the prior heaviest load. First logs establish a baseline. */
export function workoutRecords(workout: Workout, history: Workout[]) {
  if (workout.sample || !performanceEligible(workout)) return [];
  const prior = history.filter(
    (w) =>
      !w.sample &&
      performanceEligible(w) &&
      w.id !== workout.id &&
      Date.parse(w.startedAt) < Date.parse(workout.startedAt) &&
      Date.parse(w.completedAt) <= Date.parse(workout.completedAt),
  );
  return [...new Set(workout.exercises.map((e) => e.exerciseId))].flatMap(
    (exerciseId) => {
      const current = best(
        workout.exercises.filter((e) => e.exerciseId === exerciseId),
      );
      const previous = best(
        prior.flatMap((w) =>
          w.exercises.filter((e) => e.exerciseId === exerciseId),
        ),
      );
      return current &&
        previous &&
        (current.weight > previous.weight ||
          (current.weight === previous.weight && current.reps > previous.reps))
        ? [
            {
              exerciseId,
              current,
              previous,
              kind:
                current.weight > previous.weight
                  ? ("load" as const)
                  : ("reps" as const),
            },
          ]
        : [];
    },
  );
}

export function periodAnalysis(
  state: AppState,
  exercises: Exercise[],
  days: TrainingPeriod = 28,
  now = new Date(),
) {
  const through = localDate(now),
    from = addDays(through, 1 - days),
    priorFrom = addDays(from, -days);
  const history = insightHistory(state, now);
  const current = history.filter((w) => localDate(w.startedAt) >= from),
    previous = history.filter(
      (w) =>
        localDate(w.startedAt) >= priorFrom && localDate(w.startedAt) < from,
    );
  const totals = (rows: Workout[]) => ({
    workouts: rows.length,
    days: new Set(rows.map((w) => localDate(w.startedAt))).size,
    duration: rows
      .filter((w) => w.durationRecorded !== false)
      .reduce((n, w) => n + w.duration / 60, 0),
    durationLogs: rows.filter((w) => w.durationRecorded !== false).length,
    volume: rows.reduce((n, w) => n + volume(w), 0),
    sets: rows.reduce(
      (n, w) =>
        n +
        w.exercises.filter((e) => e.tracking !== "cardio").flatMap(sets).length,
      0,
    ),
    reps: rows.reduce(
      (n, w) =>
        n +
        w.exercises
          .filter((e) => e.tracking !== "cardio" && !isTimedHold(e))
          .flatMap(sets)
          .reduce((n, s) => n + s.reps, 0),
      0,
    ),
  });
  const lookup = new Map(exercises.map((e) => [e.id, e]));
  const coverage = (rows: Workout[]) => {
    const counts = new Map<Exercise["muscle"], number>();
    for (const w of rows)
      for (const e of w.exercises) {
        const muscle = lookup.get(e.exerciseId)?.muscle;
        if (muscle && e.tracking !== "cardio")
          counts.set(muscle, (counts.get(muscle) ?? 0) + sets(e).length);
      }
    return counts;
  };
  const currentMuscles = coverage(current),
    previousMuscles = coverage(previous);
  const planned = new Set(
    state.routines.flatMap((r) =>
      r.exercises.map((e) => lookup.get(e.exerciseId)?.muscle),
    ),
  );
  const muscles = muscleGroups
    .filter((m) => m !== "Cardio")
    .map((muscle) => ({
      muscle,
      current: currentMuscles.get(muscle) ?? 0,
      previous: previousMuscles.get(muscle) ?? 0,
      planned: planned.has(muscle),
    }));
  const missing = muscles
    .filter((m) => m.planned && !m.current)
    .sort((a, b) => b.previous - a.previous || a.muscle.localeCompare(b.muscle))
    .map((m) => m.muscle);
  const buckets: {
    from: string;
    through: string;
    label: string;
    duration: number;
    volume: number;
    sets: number;
    reps: number;
    workouts: number;
    durationLogs: number;
  }[] = [];
  for (let offset = 0; offset < days;) {
    const start = addDays(from, offset);
    let size = days === 7 ? 1 : 7;
    if (days === 365) {
      const d = new Date(start + "T12:00:00");
      const next = new Date(d.getFullYear(), d.getMonth() + 1, 1, 12);
      size = Math.round(
        (Date.UTC(next.getFullYear(), next.getMonth(), next.getDate()) -
          Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())) /
          86400000,
      );
    }
    const end = addDays(start, Math.min(size, days - offset) - 1);
    const rows = current.filter(
      (w) => localDate(w.startedAt) >= start && localDate(w.startedAt) <= end,
    );
    buckets.push({
      from: start,
      through: end,
      label: new Date(start + "T12:00:00").toLocaleDateString(
        undefined,
        days === 365
          ? { month: "short" }
          : days === 7
            ? { weekday: "short" }
            : { month: "short", day: "numeric" },
      ),
      ...totals(rows),
    });
    offset += size;
  }
  return {
    from,
    through,
    priorFrom,
    priorThrough: addDays(from, -1),
    current: totals(current),
    previous: totals(previous),
    buckets,
    muscles,
    missing,
    history: current,
  };
}

export function profileSummary(state: AppState, now = new Date()) {
  const history = insightHistory(state, now),
    weeks = new Set(
      history.map((w) => localDate(weekStart(new Date(w.startedAt)))),
    );
  const thisWeek = localDate(weekStart(now));
  let cursor = weeks.has(thisWeek) ? thisWeek : addDays(thisWeek, -7),
    streak = 0;
  while (weeks.has(cursor)) {
    streak++;
    cursor = addDays(cursor, -7);
  }
  return {
    workouts: history.length,
    trainingDays: new Set(history.map((w) => localDate(w.startedAt))).size,
    streak,
    history,
  };
}

/** Calendar week coverage stays independent of the activity chart period. */
export function weeklyMuscleAnalysis(
  state: AppState,
  exercises: Exercise[],
  now = new Date(),
) {
  const start = localDate(weekStart(now));
  return periodAnalysis(
    {
      ...state,
      workouts: state.workouts.filter(
        (workout) => localDate(workout.startedAt) >= start,
      ),
    },
    exercises,
    7,
    now,
  );
}
