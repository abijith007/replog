import type { Draft, Workout } from "./model";
import { sameState } from "./sync-merge";

/** A finished session can acknowledge an old offline draft without reviving it. */
export function draftAlreadySaved(draft: Draft, workout: Workout) {
  if (
    draft.id !== workout.id ||
    draft.name !== workout.name ||
    (draft.notes && draft.notes !== workout.notes)
  )
    return false;
  return draft.exercises.every((entry) => {
    const saved = workout.exercises.find(
      (e) => e.exerciseId === entry.exerciseId,
    );
    if (entry.notes && entry.notes !== saved?.notes) return false;
    return entry.sets.every((row) => {
      const fields = row.done
        ? (["weight", "reps", "duration", "distance", "kind"] as const)
        : (["weight", "reps", "duration"] as const).filter(
            (key) => row.entered?.[key],
          );
      if (!fields.length) return true;
      const match = saved?.sets.find((s) => s.id === row.id && s.done);
      return !!match && fields.every((key) => sameState(row[key], match[key]));
    });
  });
}

/** A shared start clock AND set identity indicates copied saves, never just two sessions on a date. */
export function repeatedWorkoutSaves(workouts: Workout[]) {
  const buckets = new Map<number, Workout[]>();
  for (const workout of workouts) {
    const time = Date.parse(workout.startedAt);
    if (!Number.isFinite(time)) continue;
    const bucket = buckets.get(time) ?? [];
    bucket.push(workout);
    buckets.set(time, bucket);
  }
  const groups: Workout[][] = [];
  for (const bucket of buckets.values()) {
    if (bucket.length < 2) continue;
    const sets = new Map<string, number>();
    const parent = bucket.map((_, index) => index);
    const root = (index: number): number =>
      parent[index] === index ? index : (parent[index] = root(parent[index]));
    bucket.forEach((workout, index) => {
      for (const row of workout.exercises.flatMap((e) => e.sets)) {
        const previous = sets.get(row.id);
        if (previous !== undefined) parent[root(index)] = root(previous);
        else if (previous === undefined) sets.set(row.id, index);
      }
    });
    const connected = new Map<number, Workout[]>();
    bucket.forEach((workout, index) => {
      const key = root(index),
        list = connected.get(key) ?? [];
      list.push(workout);
      connected.set(key, list);
    });
    groups.push(
      ...[...connected.values()].filter(
        (list) => list.length > 1 && !list.every((w) => w.separateSession),
      ),
    );
  }
  return groups.map((workouts) => ({
    key: `Repeated save: ${workouts
      .map((w) => w.id)
      .sort()
      .join("|")}`,
    workouts,
  }));
}
