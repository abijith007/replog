import { describe, expect, it } from "vitest";
import { initialState } from "../src/lib/exercises";
import { makeDraft, localDate } from "../src/lib/training";
import {
  editWorkoutDraft,
  correctWorkoutExercise,
  saveWorkoutEdit,
} from "../src/lib/workout-history";
import {
  swapManualExercise,
  createManualDraft,
} from "../src/lib/manual-workouts";
import type { Workout } from "../src/lib/model";
function fixture() {
  const state = initialState();
  state.customExercises.push({
    id: "iso-bench",
    name: "Iso-Lateral Bench Press",
    muscle: "Chest",
    equipment: "Machine",
    instructions: "",
    custom: true,
  });
  state.customExercises.push({
    id: "timed-hold",
    name: "Timed hold",
    muscle: "Core",
    equipment: "Bodyweight",
    instructions: "",
    timed: true,
    custom: true,
  });
  const original: Workout = {
    ...makeDraft(state, state.routines[0].id),
    startedAt: "2026-10-30T15:00:00Z",
    completedAt: "2026-10-30T15:45:00Z",
    duration: 2700,
    unit: "lb",
    plannedSessionId: "saved-occurrence",
    exercises: [
      {
        exerciseId: "bench",
        unit: "lb",
        notes: "Actual performed movement",
        supersetId: "pair",
        target: { sets: 3, repMin: 6, repMax: 8, rest: 120 },
        sets: [50, 70, 90].map((weight, i) => ({
          id: `saved-${i}`,
          weight,
          reps: 8 - i,
          kind: i === 0 ? "warmup" : "normal",
          done: true,
          rpe: null,
        })),
      },
    ],
  };
  state.workouts = [original];
  state.draft = makeDraft(state, state.routines[1].id);
  return { state, original };
}
describe("saved-workout exercise corrections", () => {
  it("preserves every recorded field and set identity when correcting an exercise label", () => {
    const { state, original } = fixture(),
      snapshot = structuredClone(state);
    const next = correctWorkoutExercise(state, original, 0, "iso-bench");
    expect(next).toEqual({
      ...original,
      exercises: [{ ...original.exercises[0], exerciseId: "iso-bench" }],
    });
    expect(state).toEqual(snapshot);
    expect(next.exercises[0].sets).not.toBe(original.exercises[0].sets);
  });
  it("saves an existing or newly created library movement without resetting weight, reps, dates or other drafts", () => {
    const { state, original } = fixture(),
      draft = editWorkoutDraft(original);
    const corrected = correctWorkoutExercise(state, draft, 0, "iso-bench");
    const saved = saveWorkoutEdit(
      state,
      original.id,
      corrected,
      new Date("2026-10-31T20:00:00Z"),
    );
    expect(saved.workouts).toHaveLength(1);
    expect(saved.workouts[0]).toMatchObject({
      id: original.id,
      startedAt: original.startedAt,
      completedAt: original.completedAt,
      duration: original.duration,
      unit: original.unit,
      plannedSessionId: original.plannedSessionId,
    });
    expect(saved.workouts[0].exercises[0].sets).toEqual(
      original.exercises[0].sets,
    );
    expect(saved.draft).toEqual(state.draft);
    expect(saved.routines).toEqual(state.routines);
    expect(saved.customExercises).toEqual(state.customExercises);
  });
  it("rejects duplicate, unknown or incompatible tracking formats without losing recorded sets", () => {
    const { state, original } = fixture(),
      snapshot = structuredClone(original);
    original.exercises.push({
      ...structuredClone(original.exercises[0]),
      exerciseId: "iso-bench",
    });
    expect(() =>
      correctWorkoutExercise(state, original, 0, "iso-bench"),
    ).toThrow("already");
    original.exercises.pop();
    expect(() => correctWorkoutExercise(state, original, 0, "missing")).toThrow(
      "library",
    );
    expect(() =>
      correctWorkoutExercise(state, original, 0, "treadmill"),
    ).toThrow("different measurements");
    expect(() =>
      correctWorkoutExercise(state, original, 0, "timed-hold"),
    ).toThrow("different measurements");
    expect(original).toEqual(snapshot);
    expect(correctWorkoutExercise(state, original, 0, "bench")).toBe(original);
  });
  it("keeps actual live/manual replacement behavior separate from correcting saved history", () => {
    const { state } = fixture();
    const draft = createManualDraft(
      state,
      { routineId: state.routines[0].id, date: localDate("2026-10-30") },
      new Date("2026-10-30T16:00:00Z"),
    );
    draft.exercises[0].sets[0].weight = 80;
    const swapped = swapManualExercise(state, draft, 0, "iso-bench");
    expect(swapped.exercises[0].sets[0].weight).toBe(0);
    expect(swapped.exercises[0].sets[0].reps).toBe(0);
  });
});
