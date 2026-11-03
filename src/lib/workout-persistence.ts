import type { AppState, Draft, ManualDraft, Workout } from "./model";
import { workoutSchema } from "./model";
import { sameState } from "./sync-merge";

type Slot = "draft" | "manualDraft";

/** Late blur/effect callbacks must never revive a finished or discarded session. */
export function changeWorkoutDraft(
  state: AppState,
  slot: Slot,
  draft: Draft | ManualDraft,
): AppState {
  if (
    state[slot]?.id !== draft.id ||
    state.workouts.some((w) => w.id === draft.id)
  )
    return state;
  return { ...state, [slot]: draft };
}

/** Repeated finish callbacks are idempotent; different session IDs remain separate. */
export function commitCompletedWorkout(
  state: AppState,
  workout: Workout,
  slot: Slot,
): AppState {
  const existing = state.workouts.find((w) => w.id === workout.id);
  if (existing) {
    if (state[slot]?.id !== workout.id) return state;
    if (!sameWorkoutContent(existing, workout))
      throw new Error(
        "This session is already in History with different entries. Your draft is kept; edit the saved workout in History.",
      );
    return { ...state, [slot]: null };
  }
  if (state[slot]?.id !== workout.id) return state;
  if (state.deletedWorkouts?.some((entry) => entry.workout.id === workout.id))
    throw new Error(
      "This session was deleted. Start a new workout to log another session.",
    );
  if (state.workouts.length >= 5000)
    throw new Error(
      "Your workout history is full. Export a backup before removing old entries.",
    );
  return {
    ...state,
    workouts: [...state.workouts, workoutSchema.parse(workout)],
    [slot]: null,
  };
}

export function sameWorkoutContent(left: Workout, right: Workout) {
  if (sameState(left, right)) return true;
  // A repeated live Finish changes its completion clock, but not its entered work.
  if (left.entryMode === "manual" || right.entryMode === "manual") return false;
  const content = ({
    completedAt: _end,
    duration: _duration,
    ...rest
  }: Workout) => rest;
  return sameState(content(left), content(right));
}

function recoveryId(workout: Workout) {
  const canonical = (value: unknown): unknown =>
    Array.isArray(value)
      ? value.map(canonical)
      : value && typeof value === "object"
        ? Object.fromEntries(
            Object.entries(value)
              .filter(([, v]) => v !== undefined)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([k, v]) => [k, canonical(v)]),
          )
        : value;
  const { completedAt, duration, ...content } = workout;
  const text = JSON.stringify(
    canonical(workout.entryMode === "manual" ? workout : content),
  );
  let a = 2166136261,
    b = 3339675911;
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 16777619);
    b = Math.imul(b ^ text.charCodeAt(i), 2246822519);
  }
  return `recovered-${(a >>> 0).toString(16)}-${(b >>> 0).toString(16)}`;
}

/** Repair old device copies without throwing away other pending records. */
export function recoverWorkoutIdentities(state: AppState): AppState {
  if (!Array.isArray(state.workouts)) return state;
  const seen = new Map<string, Workout[]>();
  const reserved = new Set([
    ...state.workouts.map((w) => w.id),
    ...(state.deletedWorkouts ?? []).map((entry) => entry.workout.id),
  ]);
  const workouts: Workout[] = [];
  let changed = false;
  for (const workout of state.workouts) {
    const previous = seen.get(workout.id) ?? [];
    if (!previous.length) {
      seen.set(workout.id, [workout]);
      workouts.push(workout);
      continue;
    }
    changed = true;
    if (previous.some((copy) => sameWorkoutContent(copy, workout))) continue;
    // Different entries are kept intact as a separate recovered copy, never overwritten.
    const stable = recoveryId(workout);
    // Retrying recovery on another device must not create another random identity.
    if (
      [
        ...state.workouts,
        ...(state.deletedWorkouts ?? []).map((entry) => entry.workout),
      ].some(
        (copy) =>
          copy.id === stable &&
          sameWorkoutContent({ ...copy, id: workout.id }, workout),
      )
    )
      continue;
    let id = stable,
      suffix = 1;
    while (reserved.has(id)) id = `${stable}-${suffix++}`;
    reserved.add(id);
    previous.push(workout);
    workouts.push({ ...workout, id });
  }
  return changed ? { ...state, workouts } : state;
}
