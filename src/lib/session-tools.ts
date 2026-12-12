import { performanceEligible } from "./workout-context";
import { isTimedHold } from "./exercise-tracking";
import {
  type AppState,
  type Draft,
  type Exercise,
  type SetEntry,
  type WorkoutExercise,
  uid,
  equipmentTypes,
} from "./model";
import { EXERCISES } from "./exercises";
import { insightHistory } from "./insights";

export function availableEquipment(state: AppState) {
  return state.settings.equipment ?? [...equipmentTypes];
}
const groups: Record<string, Exercise["muscle"][]> = {
  push: ["Chest", "Shoulders", "Triceps"],
  pull: ["Back", "Biceps", "Forearms"],
  legs: ["Quads", "Hamstrings", "Glutes", "Calves"],
  lower: ["Quads", "Hamstrings", "Glutes", "Calves"],
  upper: ["Chest", "Back", "Shoulders", "Biceps", "Triceps", "Forearms"],
};
export function exerciseSuggestions(
  state: AppState,
  draft: Draft,
  now = new Date(),
) {
  const library = [...EXERCISES, ...state.customExercises],
    routine = state.routines.find((r) => r.id === draft.routineId);
  const templateExercises =
    routine?.variations?.find((v) => v.id === draft.variationId)?.exercises ??
    routine?.exercises;
  const history = insightHistory(state, now).filter(performanceEligible),
    sameRoutine = history.filter(
      (w) => !!draft.routineId && w.routineId === draft.routineId,
    );
  const muscles = Object.entries(groups).find(([key]) =>
    new RegExp(`\\b${key}\\b`, "i").test(routine?.name ?? draft.name),
  )?.[1] ?? [
    ...new Set(
      templateExercises?.flatMap(
        (e) => library.find((x) => x.id === e.exerciseId)?.muscle ?? [],
      ) ?? [],
    ),
  ];
  const excluded = new Set([
      ...draft.exercises.map((e) => e.exerciseId),
      ...(draft.dismissedSuggestions ?? []),
    ]),
    equipment = availableEquipment(state);
  const ranked = library
    .filter(
      (e) =>
        !excluded.has(e.id) &&
        equipment.includes(e.equipment) &&
        (muscles.length
          ? muscles.includes(e.muscle)
          : sameRoutine.some((w) =>
              w.exercises.some((x) => x.exerciseId === e.id),
            )),
    )
    .map((exercise, index) => {
      const last = sameRoutine.find((w) =>
        w.exercises.some(
          (e) =>
            e.exerciseId === exercise.id &&
            e.sets.some((s) => s.done && s.kind !== "warmup" && s.reps > 0),
        ),
      );
      const template = templateExercises?.find(
        (e) => e.exerciseId === exercise.id,
      );
      const known = history.some((w) =>
        w.exercises.some((e) => e.exerciseId === exercise.id),
      );
      return {
        exercise,
        target: template,
        reason: last
          ? `From your ${routine?.name ?? "routine"} history`
          : template
            ? "From your saved routine"
            : known
              ? "A movement you have logged"
              : "Matches this routine's muscle groups",
        score: last
          ? 1000 + Date.parse(last.startedAt) / 1e12
          : template
            ? 500
            : known
              ? 100
              : 0,
        index,
      };
    })
    .sort((a, b) => b.score - a.score || a.index - b.index);
  const selected = ranked.filter((item) => item.score >= 100).slice(0, 4);
  const remaining = ranked.filter((item) => !selected.includes(item));
  while (selected.length < 4 && remaining.length) {
    const represented = new Set(selected.map((item) => item.exercise.muscle));
    const diverse = remaining.findIndex(
      (item) => !represented.has(item.exercise.muscle),
    );
    selected.push(remaining.splice(diverse < 0 ? 0 : diverse, 1)[0]);
  }
  return selected;
}
export function linkSuperset(
  draft: Draft,
  firstId: string,
  secondId: string,
): Draft {
  if (firstId === secondId) return draft;
  const first = draft.exercises.find((e) => e.exerciseId === firstId),
    second = draft.exercises.find((e) => e.exerciseId === secondId);
  if (!first || !second) return draft;
  if (first.tracking === "cardio" || second.tracking === "cardio")
    throw new Error(
      "Supersets group strength movements. Log cardio separately.",
    );
  const group = first.supersetId ?? second.supersetId ?? uid(),
    combined = new Set(
      draft.exercises
        .filter(
          (e) =>
            (first.supersetId && e.supersetId === first.supersetId) ||
            (second.supersetId && e.supersetId === second.supersetId),
        )
        .map((e) => e.exerciseId),
    );
  combined.add(firstId);
  combined.add(secondId);
  if (combined.size > 6)
    throw new Error("Keep a superset to six exercises or fewer.");
  return {
    ...draft,
    exercises: draft.exercises.map((e) =>
      combined.has(e.exerciseId) ? { ...e, supersetId: group } : e,
    ),
  };
}
export function unlinkSuperset(draft: Draft, exerciseId: string): Draft {
  const group = draft.exercises.find(
    (e) => e.exerciseId === exerciseId,
  )?.supersetId;
  return {
    ...draft,
    exercises: draft.exercises.map((e) =>
      e.supersetId === group ? { ...e, supersetId: undefined } : e,
    ),
  };
}
export function supersetNext(
  draft: Draft,
  exercise: WorkoutExercise,
  setIndex: number,
) {
  if (!exercise.supersetId) return undefined;
  const group = draft.exercises.filter(
    (e) => e.supersetId === exercise.supersetId,
  );
  return group.length > 1
    ? group.find(
        (e) =>
          e.exerciseId !== exercise.exerciseId &&
          e.sets[setIndex] &&
          !e.sets[setIndex].done,
      )?.exerciseId
    : undefined;
}
export function commitEnteredSet(
  draft: Draft,
  exerciseId: string,
  setId: string,
  field: "weight" | "reps" | "duration",
  valid: boolean,
  auto: boolean,
  now = Date.now(),
  defaultRest = 90,
): Draft {
  const exercise = draft.exercises.find((e) => e.exerciseId === exerciseId),
    row = exercise?.sets.find((s) => s.id === setId);
  if (!exercise || !row) return draft;
  const entered = {
    weight: row.entered?.weight ?? false,
    reps: row.entered?.reps ?? false,
    duration: row.entered?.duration ?? false,
    [field]: valid,
  };
  const allowed =
    Number.isFinite(row.weight) &&
    row.weight >= 0 &&
    row.weight <= 2000 &&
    Number.isInteger(row.reps) &&
    (exercise.tracking === "cardio" || isTimedHold(exercise)
      ? (row.duration ?? 0) > 0
      : row.reps > 0) &&
    row.reps <= 999;
  const done = auto
    ? valid &&
      allowed &&
      (exercise.tracking === "cardio" || isTimedHold(exercise)
        ? !!entered.duration
        : entered.weight && entered.reps)
    : row.done;
  const recordedAt =
    auto && done
      ? Math.max(now, ...exercise.sets.map((set) => (set.recordedAt ?? -1) + 1))
      : row.recordedAt;
  const next = {
    ...draft,
    exercises: draft.exercises.map((e) =>
      e.exerciseId === exerciseId
        ? {
            ...e,
            ...(field === "weight"
              ? {
                  weightAnchorSetId: valid
                    ? setId
                    : e.weightAnchorSetId === setId
                      ? undefined
                      : e.weightAnchorSetId,
                }
              : {}),
            sets: e.sets.map((s) =>
              s.id === setId
                ? {
                    ...s,
                    entered,
                    done,
                    ...(recordedAt === undefined ? {} : { recordedAt }),
                  }
                : s,
            ),
          }
        : e,
    ),
  };
  const rest = exercise.target?.rest ?? defaultRest;
  const startRest =
    draft.autoRest &&
    auto &&
    done &&
    !row.done &&
    row.kind !== "warmup" &&
    exercise.tracking !== "cardio" &&
    !isTimedHold(exercise) &&
    rest > 0 &&
    !supersetNext(next, exercise, exercise.sets.indexOf(row)) &&
    next.exercises.some((entry) => entry.sets.some((set) => !set.done));
  next.restEndsAt = startRest
    ? now + rest * 1000
    : draft.autoRest
      ? (draft.restEndsAt ?? 0)
      : 0;
  next.pausedRest = 0;
  return next;
}
export function resetEntry(set: SetEntry): SetEntry {
  return {
    ...set,
    id: uid(),
    reps: 0,
    ...(set.duration !== undefined ? { duration: 0 } : {}),
    ...(set.distance !== undefined ? { distance: 0 } : {}),
    done: false,
    recordedAt: undefined,
    rpe: null,
    entered: { weight: false, reps: false },
  };
}

export function readyWorkoutDraft(draft: Draft): Draft {
  return {
    ...draft,
    restEndsAt: draft.autoRest ? (draft.restEndsAt ?? 0) : 0,
    pausedRest: 0,
    exercises: draft.exercises.map((exercise) => ({
      ...exercise,
      sets: exercise.sets.map((row) => {
        const filled =
          exercise.tracking === "cardio" || isTimedHold(exercise)
            ? (row.duration ?? 0) > 0
            : row.entered
              ? row.entered.weight && row.entered.reps && row.reps > 0
              : row.weight > 0 && row.reps > 0;
        const valid =
          Number.isFinite(row.weight) &&
          row.weight >= 0 &&
          row.weight <= 2000 &&
          Number.isInteger(row.reps) &&
          row.reps <= 999 &&
          (exercise.tracking === "cardio" || isTimedHold(exercise)
            ? (row.duration ?? 0) > 0 && (row.duration ?? 0) <= 86400
            : row.reps > 0);
        return { ...row, done: valid && (row.done || filled) };
      }),
    })),
  };
}
