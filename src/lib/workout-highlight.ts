import type { Workout } from "./model";
import { todayWorkoutSummary } from "./today-workout";
import { localDate, weekStart } from "./training";

/** One headline, with pain/shortened context taking precedence over performance. */
export function workoutHighlight(workout: Workout, history: Workout[]) {
  if (workout.injury)
    return {
      kind: "limited" as const,
      title: workout.injury.cutShort ? "Session cut short" : "Pain noted",
      detail: workout.injury.area || "Context saved with this workout",
    };
  if (workout.sample)
    return {
      kind: "sample" as const,
      title: "Sample workout",
      detail: "Excluded from your progress",
    };
  if (
    (workout.programContext?.loadPercent ?? 100) < 100 ||
    (workout.programContext?.setsPercent ?? 100) < 100
  )
    return {
      kind: "consistent" as const,
      title: "Planned lighter session",
      detail: "Training recorded",
    };
  const end = new Date(workout.completedAt);
  const previous = history.filter(
    (w) =>
      w.id !== workout.id &&
      localDate(w.completedAt) < localDate(end) &&
      w.routineId === workout.routineId &&
      w.variationId === workout.variationId &&
      w.gymId === workout.gymId &&
      (workout.routineId !== null ||
        w.name.trim().toLowerCase() === workout.name.trim().toLowerCase()) &&
      (w.programContext?.loadPercent ?? 100) === 100 &&
      (w.programContext?.setsPercent ?? 100) === 100,
  );
  const improvement = todayWorkoutSummary([...previous, workout], end)
    ?.improvements[0];
  if (improvement)
    return {
      kind: "improved" as const,
      title: "Progress from last time",
      improvement,
    };
  const start = weekStart(end);
  const sessions = new Set(
    [...history, workout]
      .filter(
        (w) =>
          !w.sample &&
          Date.parse(w.completedAt) >= start.getTime() &&
          Date.parse(w.completedAt) <= end.getTime(),
      )
      .map((w) => w.id),
  ).size;
  return {
    kind: "consistent" as const,
    title:
      sessions === 1
        ? "First session this week"
        : `${sessions} sessions this week`,
    detail: "Training recorded",
  };
}
