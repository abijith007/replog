import { progressionIncrement } from "./exercise-preferences";
import type { AppState, Exercise, Workout } from "./model";
import { insightHistory, trainingInsights } from "./insights";
import { addDays } from "./planning";
import { localDate, progression } from "./training";

export type FocusPeriod = 7 | 28 | 56 | 84 | 365;
export type FocusFinding = {
  id: string;
  kind: "review" | "progress" | "coverage" | "rhythm" | "steps" | "baseline";
  title: string;
  detail: string;
  next: string;
  evidence: Workout[];
  basis: string;
  priority: number;
  routineId?: string;
  weight?: number;
  suggestedWeight?: number;
};
const regular = (w: Workout) =>
  !w.programContext ||
  (w.programContext.loadPercent === 100 &&
    w.programContext.setsPercent === 100);
const usable = (row: Workout["exercises"][number]["sets"][number]) =>
  row.done && row.kind !== "warmup" && row.reps > 0;

/** Descriptive log signals and next actions, not estimates of fatigue or recovery. */
export function trainingFocus(
  state: AppState,
  exercises: Exercise[],
  days: FocusPeriod = 28,
  now = new Date(),
) {
  const today = localDate(now),
    from = addDays(today, 1 - days),
    priorFrom = addDays(from, -days);
  const history = insightHistory(state, now);
  const current = history.filter((w) => localDate(w.startedAt) >= from);
  const previous = history.filter(
    (w) => localDate(w.startedAt) >= priorFrom && localDate(w.startedAt) < from,
  );
  const distinct = (rows: Workout[]) =>
    new Set(rows.map((w) => localDate(w.startedAt))).size;
  const trainingDays = distinct(current),
    previousDays = distinct(previous);
  const lookup = new Map(exercises.map((e) => [e.id, e]));
  const coverage = new Map<Exercise["muscle"], number>();
  let sets = 0,
    cardioMinutes = 0;
  for (const w of current)
    for (const exercise of w.exercises) {
      if (exercise.tracking === "cardio") {
        cardioMinutes += exercise.sets
          .filter((s) => s.done && s.kind !== "warmup")
          .reduce((sum, s) => sum + (s.duration ?? 0) / 60, 0);
        continue;
      }
      const count = exercise.sets.filter(usable).length;
      sets += count;
      const muscle = lookup.get(exercise.exerciseId)?.muscle;
      if (muscle && count)
        coverage.set(muscle, (coverage.get(muscle) ?? 0) + count);
    }
  const planned = state.routines.map((routine) => ({
    routine,
    muscles: [
      ...new Set(
        routine.exercises
          .map((e) => lookup.get(e.exerciseId))
          .filter((e) => e && e.tracking !== "cardio")
          .map((e) => e!.muscle),
      ),
    ],
  }));
  const expected = new Set(planned.flatMap((p) => p.muscles));
  const movements = trainingInsights(
    { ...state, workouts: current.filter(regular) },
    exercises,
    now,
  ).movements;
  const findings: FocusFinding[] = [];
  const wins: {
    id: string;
    title: string;
    detail: string;
    weight?: number;
    evidence: Workout[];
  }[] = [];
  for (const m of movements) {
    const latest = m.entries[0];
    if (localDate(latest.workout.startedAt) < addDays(today, -13)) continue;
    const routine =
      state.routines.find(
        (r) =>
          r.id === latest.workout.routineId &&
          r.exercises.some((e) => e.exerciseId === m.exercise.id),
      ) ??
      state.routines.find((r) =>
        r.exercises.some((e) => e.exerciseId === m.exercise.id),
      );
    const target = routine?.exercises.find(
      (e) => e.exerciseId === m.exercise.id,
    );
    const advice = target
      ? progression(
          current.filter(regular),
          target,
          progressionIncrement(state, m.exercise.id),
        )
      : null;
    const evidence = m.entries.slice(0, 3).map((e) => e.workout);
    if (advice?.mode === "increase" && m.pattern !== "declining") {
      findings.push({
        id: `progress-${m.exercise.id}`,
        kind: "progress",
        priority: 75,
        title: `${m.exercise.name}: your rep target is met`,
        detail: `All ${m.sets} working sets in the latest session reached your saved upper target of ${target!.repMax} reps.`,
        next: "Review the next load using your saved increment; adjust it to suit the session.",
        basis: "Latest recorded sets + your routine target",
        evidence: [latest.workout],
        routineId: routine!.id,
        weight: m.weight,
        suggestedWeight: advice.weight,
      });
    } else if (m.pattern === "repeating") {
      findings.push({
        id: `repeat-${m.exercise.id}`,
        kind: "review",
        priority: 80,
        title: `${m.exercise.name} is repeating`,
        detail: `Total reps stayed at ${m.totals[0]} across three days with the same load and ${m.sets} working sets.`,
        next: "Review your rep target and session notes before changing the load.",
        basis: "3 comparable training days",
        evidence,
        routineId: routine?.id,
        weight: m.weight,
      });
    } else if (m.pattern === "declining") {
      findings.push({
        id: `decline-${m.exercise.id}`,
        kind: "review",
        priority: 90,
        title: `Review ${m.exercise.name} before adding load`,
        detail: `Total reps moved from ${m.totals[2]} to ${m.totals[1]} to ${m.totals[0]} at the same load and set count.`,
        next: "Check those session notes and your next target. The logs alone do not explain the change.",
        basis: "3 comparable training days",
        evidence,
        routineId: routine?.id,
        weight: m.weight,
      });
    }
    if (m.pattern === "building")
      wins.push({
        id: `reps-${m.exercise.id}`,
        title: `${m.exercise.name}: +${m.totals[0] - m.totals[2]} total reps`,
        detail: `Same load and ${m.sets} working sets across three comparable days.`,
        weight: m.weight,
        evidence,
      });
  }
  // Do not call a single split workout an imbalance; wait for several days across a week.
  const enoughCoverage =
    trainingDays >= 4 &&
    coverage.size >= 2 &&
    current.some((w) => localDate(w.startedAt) <= addDays(today, -7));
  if (enoughCoverage) {
    const missing = planned
      .map((p) => ({
        ...p,
        missing: p.muscles.filter((m) => !coverage.has(m)),
      }))
      .filter((p) => p.missing.length)
      .sort(
        (a, b) =>
          b.missing.length - a.missing.length ||
          a.routine.name.localeCompare(b.routine.name),
      )[0];
    if (missing)
      findings.push({
        id: "planned-coverage",
        kind: "coverage",
        priority: 60,
        title: `Make room for ${missing.routine.name}`,
        detail: `${missing.missing.join(", ")} appear in this saved routine, but have no primary-muscle working sets logged in the last ${days} days.`,
        next: "Review that routine and decide where it fits in your next training days.",
        basis: `${trainingDays} logged training days · primary muscle tags`,
        evidence: [],
        routineId: missing.routine.id,
      });
  }
  const weeks = Array.from({ length: Math.ceil(days / 7) }, (_, i) => {
    const start = addDays(from, i * 7),
      end = addDays(
        start,
        Math.min(
          6,
          Math.round(
            (Date.parse(today + "T12:00:00") -
              Date.parse(start + "T12:00:00")) /
              86400000,
          ),
        ),
      );
    const rows = current.filter(
      (w) => localDate(w.startedAt) >= start && localDate(w.startedAt) <= end,
    );
    return {
      from: start,
      through: end,
      days: distinct(rows),
      sets: rows.reduce(
        (sum, w) =>
          sum +
          w.exercises
            .filter((e) => e.tracking !== "cardio")
            .reduce((sum, e) => sum + e.sets.filter(usable).length, 0),
        0,
      ),
    };
  });
  if (
    trainingDays >= 3 &&
    current.every((w) => localDate(w.startedAt) < addDays(today, -6))
  )
    findings.push({
      id: "rhythm",
      kind: "rhythm",
      priority: 95,
      title: "Your last seven days have no workout logs",
      detail: `You logged ${trainingDays} training days earlier in this ${days}-day window.`,
      next: "Check your calendar for the next session, or log a workout you already completed.",
      basis: "Completed workout dates only",
      evidence: current.slice(0, 3),
    });
  const goal = state.settings.dailyStepGoal;
  const stepDays = (state.dailySteps ?? []).filter(
    (d) => d.date >= from && d.date <= today,
  );
  const atGoal = goal ? stepDays.filter((d) => d.steps >= goal).length : 0;
  if (goal && stepDays.length >= 7 && atGoal / stepDays.length < 0.5)
    findings.push({
      id: "step-goal",
      kind: "steps",
      priority: 55,
      title: "Your step goal could use some attention",
      detail: `${atGoal} of ${stepDays.length} logged days meet your current ${goal.toLocaleString("en-US")}-step goal.`,
      next: "Open step insights to see which days are easiest to build on, or review the goal.",
      basis: "Logged days only; missing days are not zero",
      evidence: [],
    });
  if (!findings.length && current.length) {
    const latest = current[0];
    const logged = latest.exercises
      .map((e) => ({
        ...e,
        sets: e.sets.filter(
          (s) =>
            s.done &&
            s.kind !== "warmup" &&
            (e.tracking === "cardio" ? (s.duration ?? 0) > 0 : s.reps > 0),
        ),
      }))
      .filter((e) => e.sets.length);
    const count = logged.reduce((sum, e) => sum + e.sets.length, 0);
    findings.push({
      id: "baseline",
      kind: "baseline",
      priority: 10,
      title: `${latest.name}: your next comparison point`,
      detail: `Your latest session has ${count} logged working entries across ${logged.length} movements.`,
      next: "Use this session as a reference next time. Three comparable training days can reveal rep trends.",
      basis: `${trainingDays} training day${trainingDays === 1 ? "" : "s"} in this period`,
      evidence: [latest],
      routineId: state.routines.some((r) => r.id === latest.routineId)
        ? (latest.routineId ?? undefined)
        : undefined,
    });
  }
  findings.sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id));
  if (previousDays >= 3 && trainingDays > previousDays)
    wins.push({
      id: "rhythm-win",
      title: `${trainingDays - previousDays} more training days logged`,
      detail: `${trainingDays} days this period versus ${previousDays} in the preceding ${days} days.`,
      evidence: [],
    });
  return {
    from,
    through: today,
    days,
    workouts: current.length,
    trainingDays,
    previousDays,
    sets,
    cardioMinutes,
    weeks,
    priorities: findings.slice(0, 3),
    wins: wins.slice(0, 3),
    coverage: [...new Set([...expected, ...coverage.keys()])]
      .map((muscle) => ({
        muscle,
        sets: coverage.get(muscle) ?? 0,
        planned: expected.has(muscle),
      }))
      .sort((a, b) => b.sets - a.sets || a.muscle.localeCompare(b.muscle)),
    stepDays: stepDays.length,
    history: current,
  };
}
