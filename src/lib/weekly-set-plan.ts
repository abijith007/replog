import type { AppState, Exercise } from "./model";
type Muscle = Exercise["muscle"];
import { buildPlan, planningFor, addDays } from "./planning";
import { localDate, weekStart } from "./training";
import { exercisePriority } from "./routine-priority";

export function weeklySetPlan(
  state: AppState,
  exercises: Exercise[],
  now = new Date(),
) {
  const from = localDate(weekStart(now)),
    through = addDays(from, 6),
    today = localDate(now);
  const lookup = new Map(exercises.map((e) => [e.id, e]));
  const totals = new Map<
    Muscle,
    {
      muscle: Muscle;
      planned: number;
      essential: number;
      optional: number;
      logged: number;
    }
  >();
  const row = (muscle: Muscle) => {
    if (!totals.has(muscle))
      totals.set(muscle, {
        muscle,
        planned: 0,
        essential: 0,
        optional: 0,
        logged: 0,
      });
    return totals.get(muscle)!;
  };
  const planState = state.planning
    ? state
    : { ...state, planning: { ...planningFor(state, now), startsOn: from } };
  for (const session of buildPlan(planState, through, now).sessions) {
    const date = session.date ?? session.skippedOn ?? session.requestedDate;
    if (session.removed || date < from || date > through) continue;
    const targets =
      session.routine.variations?.find((v) => v.id === session.variationId)
        ?.exercises ?? session.routine.exercises;
    targets.forEach((target, index) => {
      const exercise = lookup.get(target.exerciseId);
      if (
        !exercise ||
        exercise.tracking === "cardio" ||
        exercise.muscle === "Cardio"
      )
        return;
      const count = Math.max(
        1,
        Math.ceil(
          (target.sets * (session.programContext?.setsPercent ?? 100)) / 100,
        ),
      );
      const counts = row(exercise.muscle);
      counts.planned += count;
      counts[exercisePriority(target, exercise, index)] += count;
    });
  }
  let limited = 0;
  for (const workout of state.workouts) {
    const date = localDate(workout.startedAt);
    if (
      workout.sample ||
      date < from ||
      date > through ||
      date > today ||
      Date.parse(workout.completedAt) > now.getTime()
    )
      continue;
    if (workout.injury) limited++;
    for (const entry of workout.exercises) {
      const exercise = lookup.get(entry.exerciseId);
      if (
        !exercise ||
        entry.tracking === "cardio" ||
        exercise.muscle === "Cardio"
      )
        continue;
      row(exercise.muscle).logged += entry.sets.filter(
        (set) => set.done && set.kind !== "warmup",
      ).length;
    }
  }
  const rows = [...totals.values()].sort(
    (a, b) => b.planned - a.planned || a.muscle.localeCompare(b.muscle),
  );
  return {
    from,
    through,
    rows,
    planned: rows.reduce((n, r) => n + r.planned, 0),
    logged: rows.reduce((n, r) => n + r.logged, 0),
    limited,
  };
}
