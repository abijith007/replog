import type { AppState, Exercise } from "./model";
import { insightHistory } from "./insights";
import { progression } from "./training";
import { progressionIncrement } from "./exercise-preferences";
import { toDisplay, getWorkoutUnit, unitLabel } from "./units";
import { comparableStrength } from "./bodyweight-strength";
type HomeFocus = {
  title: string;
  detail: string;
  kind: "baseline" | "review" | "load" | "reps";
};

/** One actionable target for the upcoming routine, derived from its own logs.
 * Pain notes take priority; a note is not treated as evidence of recovery.
 */
export function homeTrainingFocus(
  state: AppState,
  exercises: Exercise[],
  routineId?: string,
  now = new Date(),
  variationId?: string,
): HomeFocus {
  const routine = state.routines.find((row) => row.id === routineId);
  if (!routine)
    return {
      title: "Choose your next routine",
      detail: "Your logged sets will shape the next target.",
      kind: "baseline" as const,
    };
  const variation = routine.variations?.find((row) => row.id === variationId);
  const routineName = variation?.name ?? routine.name;
  const history = insightHistory(state, now);
  const targets = (variation?.exercises ?? routine.exercises).flatMap(
    (target) => {
      const exercise = exercises.find((row) => row.id === target.exerciseId);
      return exercise && comparableStrength(exercise)
        ? [{ target, exercise }]
        : [];
    },
  );
  const pain = history.find(
    (workout) =>
      workout.injury &&
      Date.parse(now.toISOString()) - Date.parse(workout.startedAt) <=
        28 * 86400000 &&
      targets.some(
        ({ exercise }) =>
          workout.exercises.some((entry) => entry.exerciseId === exercise.id) ||
          (/shoulder/i.test(workout.injury!.area) &&
            ["Chest", "Shoulders", "Triceps"].includes(exercise.muscle)) ||
          (/knee|hip|leg/i.test(workout.injury!.area) &&
            ["Quads", "Hamstrings", "Glutes", "Calves"].includes(
              exercise.muscle,
            )),
      ),
  );
  if (pain)
    return {
      title: `${routineName}: review your pain note first`,
      detail: `${pain.injury!.area || "Pain"} noted ${new Date(pain.startedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}. Load-increase targets are paused here.`,
      kind: "review" as const,
    };
  const regular = history.filter(
    (workout) =>
      workout.routineId === routine.id &&
      workout.variationId === variationId &&
      workout.gymId === state.settings.activeGymId &&
      !workout.injury &&
      (workout.programContext?.loadPercent ?? 100) === 100 &&
      (workout.programContext?.setsPercent ?? 100) === 100,
  );
  const unit = getWorkoutUnit(state.settings);
  const load = (weight: number) =>
    `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(toDisplay(weight, unit))} ${unitLabel(unit)}`;
  const options = targets.flatMap<HomeFocus>(({ target, exercise }) => {
    const previous = regular.find((workout) =>
      workout.exercises.some((entry) => entry.exerciseId === exercise.id),
    );
    const sets =
      previous?.exercises
        .find((entry) => entry.exerciseId === exercise.id)
        ?.sets.filter(
          (set) =>
            set.done && set.kind === "normal" && set.weight > 0 && set.reps > 0,
        ) ?? [];
    if (!sets.length) return [];
    const advice = progression(
      regular,
      target,
      progressionIncrement(state, exercise.id),
    );
    if (advice.mode === "increase")
      return [
        {
          title: `${exercise.name}: next step ${load(advice.weight)}`,
          detail: `${routineName} · ${sets.length} sets reached ${target.repMax} reps at ${load(sets[0].weight)}. Review this load when you start.`,
          kind: "load" as const,
        },
      ];
    const set = sets.find(
      (row) => row.reps >= target.repMin && row.reps < target.repMax,
    );
    return set
      ? [
          {
            title: `${exercise.name}: aim for ${set.reps + 1} reps at ${load(set.weight)}`,
            detail: `${routineName} · Last time ${set.reps} reps at this load. One more controlled rep is the next target.`,
            kind: "reps" as const,
          },
        ]
      : [];
  });
  return (
    options.find((option) => option.kind === "load") ??
    options[0] ?? {
      title: `${routineName}: build a repeatable baseline`,
      detail:
        "Log your working weights and reps to get a specific next-session target.",
      kind: "baseline" as const,
    }
  );
}
