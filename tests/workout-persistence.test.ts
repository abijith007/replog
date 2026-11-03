import { describe, it, expect } from "vitest";
import { initialState } from "../src/lib/exercises";
import { makeDraft } from "../src/lib/training";
import {
  createManualDraft,
  finalizeManualWorkout,
} from "../src/lib/manual-workouts";
import { stateSchema, type Workout } from "../src/lib/model";
import {
  changeWorkoutDraft,
  commitCompletedWorkout,
  recoverWorkoutIdentities,
} from "../src/lib/workout-persistence";
const now = new Date("2026-10-28T12:00:00Z");
function fixture() {
  const state = initialState();
  state.draft = makeDraft(state, state.routines[0].id);
  state.draft.startedAt = "2026-10-28T11:00:00Z";
  state.draft.exercises = state.draft.exercises.slice(0, 1);
  state.draft.exercises[0].sets.forEach((row) => {
    row.weight = 60;
    row.reps = 8;
    row.done = true;
  });
  const workout: Workout = {
    ...structuredClone(state.draft),
    completedAt: now.toISOString(),
    duration: 3600,
  };
  return { state, workout };
}
describe("workout completion identities", () => {
  it("commits a session once and ignores late callbacks after finish, discard or replacement", () => {
    const { state, workout } = fixture();
    const stale = structuredClone(state.draft!);
    const saved = commitCompletedWorkout(state, workout, "draft");
    expect(saved.workouts).toEqual([workout]);
    expect(saved.draft).toBeNull();
    expect(
      commitCompletedWorkout(
        saved,
        { ...workout, duration: 3601, completedAt: "2026-10-28T12:00:01Z" },
        "draft",
      ),
    ).toBe(saved);
    expect(changeWorkoutDraft(saved, "draft", stale)).toBe(saved);
    const discarded = { ...state, draft: null };
    expect(changeWorkoutDraft(discarded, "draft", stale)).toBe(discarded);
    const next = { ...saved, draft: makeDraft(saved, saved.routines[0].id) };
    expect(changeWorkoutDraft(next, "draft", stale)).toBe(next);
    expect(commitCompletedWorkout(next, workout, "draft")).toBe(next);
    expect(stateSchema.safeParse(saved).success).toBe(true);
  });
  it("still allows several different sessions on the same date", () => {
    const { state, workout } = fixture();
    const saved = commitCompletedWorkout(state, workout, "draft");
    const second = {
      ...saved,
      draft: { ...structuredClone(state.draft!), id: "evening-session" },
    };
    const result = commitCompletedWorkout(
      second,
      { ...workout, id: "evening-session" },
      "draft",
    );
    expect(result.workouts).toHaveLength(2);
    expect(stateSchema.safeParse(result).success).toBe(true);
  });
  it("makes manual completion idempotent without overwriting live logging", () => {
    const { state } = fixture();
    state.manualDraft = createManualDraft(
      state,
      { routineId: state.routines[0].id },
      new Date(now.getTime() - 60000),
    );
    state.manualDraft.exercises = state.manualDraft.exercises.slice(0, 1);
    state.manualDraft.exercises[0].sets.forEach((row) => {
      row.weight = 50;
      row.reps = 10;
    });
    const workout = finalizeManualWorkout(state, state.manualDraft, now);
    const saved = commitCompletedWorkout(state, workout, "manualDraft");
    expect(commitCompletedWorkout(saved, workout, "manualDraft")).toBe(saved);
    expect(changeWorkoutDraft(saved, "manualDraft", state.manualDraft)).toBe(
      saved,
    );
    expect(saved.draft).toEqual(state.draft);
    expect(saved.workouts).toHaveLength(1);
  });
  it("does not overwrite differing saved entries with a reused session ID", () => {
    const { state, workout } = fixture();
    state.workouts = [workout];
    const different = structuredClone(workout);
    different.exercises[0].sets[0].reps = 9;
    expect(() => commitCompletedWorkout(state, different, "draft")).toThrow(
      "different entries",
    );
    expect(state.draft).not.toBeNull();
    expect(state.workouts[0].exercises[0].sets[0].reps).toBe(8);
  });
});
describe("older device duplicate recovery", () => {
  it("collapses a repeated live finish while preserving all other pending data", () => {
    const { state, workout } = fixture();
    state.workouts = [
      workout,
      {
        ...structuredClone(workout),
        completedAt: "2026-10-28T12:00:02Z",
        duration: 3602,
      },
    ];
    state.dailySteps = [{ date: "2026-10-28", steps: 12000 }];
    const recovered = recoverWorkoutIdentities(state);
    expect(recovered.workouts).toEqual([workout]);
    expect(recovered.dailySteps).toBe(state.dailySteps);
    expect(recovered.draft).toBe(state.draft);
    expect(recovered.routines).toBe(state.routines);
    expect(state.workouts).toHaveLength(2);
    expect(stateSchema.safeParse(recovered).success).toBe(true);
    expect(recoverWorkoutIdentities(recovered)).toBe(recovered);
  });
  it("keeps different sets as distinct recovered copies instead of throwing any away", () => {
    const { state, workout } = fixture();
    const variant = structuredClone(workout);
    variant.exercises[0].sets[0].reps = 9;
    state.workouts = [workout, variant, structuredClone(variant)];
    const recovered = recoverWorkoutIdentities(state);
    expect(recovered.workouts).toHaveLength(2);
    expect(recovered.workouts[0]).toEqual(workout);
    expect(recovered.workouts[1].id).not.toBe(workout.id);
    expect({ ...recovered.workouts[1], id: workout.id }).toEqual(variant);
    expect(stateSchema.safeParse(recovered).success).toBe(true);
    expect(recoverWorkoutIdentities(structuredClone(state)).workouts).toEqual(
      recovered.workouts,
    );
  });
});
