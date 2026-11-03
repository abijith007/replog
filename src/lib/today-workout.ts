import { performanceEligible } from "./workout-context";
import type { Workout, WorkoutExercise } from "./model";
import { localDate, volume, workSets } from "./training";

const liftingSets = (e: WorkoutExercise) =>
  e.tracking === "cardio"
    ? []
    : e.sets.filter(
        (s) => s.done && s.kind !== "warmup" && s.reps > 0 && s.weight >= 0,
      );
const best = (sets: ReturnType<typeof liftingSets>) =>
  [...sets].sort((a, b) => b.weight - a.weight || b.reps - a.reps)[0];

/** A completed-day recap. Dates use local finish time, including overnight workouts. */
export function todayWorkoutSummary(workouts: Workout[], now = new Date()) {
  const today = localDate(now);
  const history = workouts
    .filter(
      (w) =>
        !w.sample &&
        Date.parse(w.startedAt) <= now.getTime() &&
        Date.parse(w.completedAt) <= now.getTime(),
    )
    .sort(
      (a, b) =>
        Date.parse(b.completedAt) - Date.parse(a.completedAt) ||
        b.id.localeCompare(a.id),
    );
  const sessions = history.filter((w) => localDate(w.completedAt) === today);
  if (!sessions.length) return null;
  const prior = history.filter((w) => localDate(w.completedAt) < today);
  const entries = sessions.flatMap((w) => w.exercises);
  const exerciseIds = [
    ...new Set(
      entries
        .filter(
          (e) =>
            liftingSets(e).length ||
            (e.tracking === "cardio" &&
              e.sets.some((s) => s.done && (s.duration ?? 0) > 0)),
        )
        .map((e) => e.exerciseId),
    ),
  ];
  const improvements = exerciseIds.flatMap((exerciseId) => {
    const sets = sessions
      .filter(performanceEligible)
      .flatMap((w) => w.exercises)
      .filter((e) => e.exerciseId === exerciseId)
      .flatMap(liftingSets);
    const previousWorkout = prior
      .filter(performanceEligible)
      .find((w) =>
        w.exercises.some(
          (e) => e.exerciseId === exerciseId && liftingSets(e).length,
        ),
      );
    const previous =
      previousWorkout &&
      best(
        previousWorkout.exercises
          .filter((e) => e.exerciseId === exerciseId)
          .flatMap(liftingSets),
      );
    if (!previous) return [];
    // Only describe an improvement when neither load nor reps went down.
    const current = best(
      sets.filter(
        (s) =>
          s.weight >= previous.weight &&
          s.reps >= previous.reps &&
          (s.weight > previous.weight || s.reps > previous.reps),
      ),
    );
    return current ? [{ exerciseId, current, previous }] : [];
  });
  const cardio = entries
    .filter((e) => e.tracking === "cardio")
    .flatMap((e) => e.sets.filter((s) => s.done && (s.duration ?? 0) > 0));
  return {
    sessions,
    latest: sessions[0],
    exercises: exerciseIds.length,
    sets: sessions.reduce((n, w) => n + workSets(w).length, 0),
    volume: sessions.reduce((n, w) => n + volume(w), 0),
    duration: sessions.every((w) => w.durationRecorded !== false)
      ? sessions.reduce((n, w) => n + w.duration, 0)
      : null,
    cardioMinutes: cardio.reduce((n, s) => n + (s.duration ?? 0), 0) / 60,
    improvements,
  };
}
