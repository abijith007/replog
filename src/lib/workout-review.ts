import type { Exercise, Workout, SetEntry } from "./model";
import { matchesExercise } from "./exercise-search";
import { exerciseLoadLabel } from "./exercise-load";
import { localDate } from "./training";

export function matchesWorkoutHistory(
  workout: Workout,
  exercises: Exercise[],
  query: string,
) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const text = [
    workout.name,
    workout.notes,
    workout.injury?.area,
    workout.injury?.notes,
    localDate(workout.startedAt),
  ]
    .join(" ")
    .toLowerCase();
  return (
    text.includes(q) ||
    workout.exercises.some((entry) => {
      const definition = exercises.find(
        (exercise) => exercise.id === entry.exerciseId,
      );
      return Boolean(definition && matchesExercise(definition, query));
    })
  );
}

export type WorkoutReviewChange = {
  label: string;
  before: string;
  after: string;
};
export function sameRecordedSet(previous: SetEntry, next: SetEntry) {
  return (
    Math.abs(previous.weight - next.weight) < 1e-7 &&
    previous.reps === next.reps &&
    (previous.duration ?? 0) === (next.duration ?? 0) &&
    (previous.distance ?? 0) === (next.distance ?? 0) &&
    previous.kind === next.kind &&
    previous.rpe === next.rpe
  );
}

export function workoutReview(
  before: Workout,
  after: Workout,
  exercises: Exercise[],
): WorkoutReviewChange[] {
  const changes: WorkoutReviewChange[] = [];
  const add = (label: string, a: string, b: string) => {
    if (a !== b)
      changes.push({ label, before: a || "None", after: b || "None" });
  };
  const name = (id: string) =>
    exercises.find((e) => e.id === id)?.name ?? "Exercise";
  const unit = after.unit ?? before.unit ?? "kg";
  const format = (set: SetEntry, exerciseId: string, cardio: boolean) => {
    if (cardio) return `${set.duration ?? 0} sec · ${set.distance ?? 0} km`;
    const definition = exercises.find((e) => e.id === exerciseId);
    const entry =
      after.exercises.find((e) => e.exerciseId === exerciseId) ??
      before.exercises.find((e) => e.exerciseId === exerciseId);
    const timed = definition?.timed || (entry?.target?.duration ?? 0) > 0;
    const result = timed ? `${set.duration ?? set.reps} sec` : String(set.reps);
    return `${exerciseLoadLabel(set.weight, entry?.unit ?? unit, definition)} × ${result}${set.kind !== "normal" ? ` · ${set.kind}` : ""}${!timed && set.duration ? ` · ${set.duration} sec` : ""}${set.rpe ? ` · RPE ${set.rpe}` : ""}`;
  };
  add("Workout name", before.name, after.name);
  if (
    before.completedAt !== after.completedAt ||
    before.startedAt !== after.startedAt
  )
    add(
      "Date & time",
      `${new Date(before.completedAt).toLocaleString()} · start ${new Date(before.startedAt).toLocaleTimeString()}`,
      `${new Date(after.completedAt).toLocaleString()} · start ${new Date(after.startedAt).toLocaleTimeString()}`,
    );
  add(
    "Duration",
    before.durationRecorded === false
      ? "Not recorded"
      : `${Math.round(before.duration / 60)} min`,
    after.durationRecorded === false
      ? "Not recorded"
      : `${Math.round(after.duration / 60)} min`,
  );
  add("Display units", before.unit ?? "Default", after.unit ?? "Default");
  add("Session notes", before.notes, after.notes);
  const injury = (w: Workout) =>
    w.injury
      ? `${w.injury.area || "Pain noted"}${w.injury.cutShort ? " · cut short" : ""}${w.injury.excludeFromPerformance ? " · excluded from performance" : ""}${w.injury.recoveredOn ? ` · recovered ${w.injury.recoveredOn}` : ""}${w.injury.notes ? ` · ${w.injury.notes}` : ""}`
      : "None";
  add("Injury / pain", injury(before), injury(after));
  const matched = new Set<number>();
  after.exercises.forEach((entry, index) => {
    let oldIndex = before.exercises.findIndex(
      (old, i) => !matched.has(i) && old.exerciseId === entry.exerciseId,
    );
    if (oldIndex < 0)
      oldIndex = before.exercises.findIndex(
        (old, i) =>
          !matched.has(i) &&
          old.sets.some((s) => entry.sets.some((n) => n.id === s.id)),
      );
    const old = before.exercises[oldIndex];
    if (!old) {
      changes.push({
        label: name(entry.exerciseId),
        before: "Not in workout",
        after: `${entry.sets.length} sets added`,
      });
      entry.sets.forEach((s, i) =>
        changes.push({
          label: `${name(entry.exerciseId)} · Set ${i + 1}`,
          before: "Not recorded",
          after: format(s, entry.exerciseId, entry.tracking === "cardio"),
        }),
      );
      return;
    }
    matched.add(oldIndex);
    add("Exercise", name(old.exerciseId), name(entry.exerciseId));
    add(
      `${name(entry.exerciseId)} · Display units`,
      old.unit ?? before.unit ?? "Default",
      entry.unit ?? after.unit ?? "Default",
    );
    add(`${name(entry.exerciseId)} · Notes`, old.notes, entry.notes);
    if (oldIndex !== index)
      add(
        `${name(entry.exerciseId)} · Position`,
        String(oldIndex + 1),
        String(index + 1),
      );
    entry.sets.forEach((s, i) => {
      const previous = old.sets.find((row) => row.id === s.id);
      const label = `${name(entry.exerciseId)} · Set ${i + 1}`;
      if (!previous || !sameRecordedSet(previous, s))
        changes.push({
          label,
          before: previous
            ? format(previous, old.exerciseId, old.tracking === "cardio")
            : "Not recorded",
          after: format(s, entry.exerciseId, entry.tracking === "cardio"),
        });
    });
    old.sets
      .filter((s) => !entry.sets.some((n) => n.id === s.id))
      .forEach((s) =>
        changes.push({
          label: `${name(old.exerciseId)} · Set ${old.sets.indexOf(s) + 1}`,
          before: format(s, old.exerciseId, old.tracking === "cardio"),
          after: "Removed",
        }),
      );
  });
  before.exercises.forEach((entry, i) => {
    if (!matched.has(i))
      changes.push({
        label: name(entry.exerciseId),
        before: `${entry.sets.length} recorded sets`,
        after: "Removed from workout",
      });
  });
  return changes;
}
