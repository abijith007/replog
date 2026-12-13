import { describe, it, expect } from "vitest";
import { initialState, EXERCISES } from "../src/lib/exercises";
import { makeDraft, validateReferences } from "../src/lib/training";
import { createManualDraft } from "../src/lib/manual-workouts";
import {
  addExerciseToLibrary,
  createSessionExercise,
} from "../src/lib/custom-exercises";
import { stateSchema, type Exercise } from "../src/lib/model";
const movement = (): Exercise => ({
  id: "v-squat-custom",
  name: "V-Squat",
  muscle: "Quads",
  equipment: "Machine",
  instructions: "Use your usual setup.",
  custom: true,
});
describe("creating exercises from a workout picker", () => {
  it("saves the library identity and live workout reference together without changing the routine", () => {
    const state = initialState();
    state.draft = makeDraft(state, "upper-a");
    const original = structuredClone(state);
    const next = createSessionExercise(state, movement(), "live", "add");
    expect(state).toEqual(original);
    expect(next.customExercises).toEqual([movement()]);
    expect(next.draft!.exercises.at(-1)!.exerciseId).toBe("v-squat-custom");
    expect(
      next
        .draft!.exercises.at(-1)!
        .sets.every((s) => s.weight === 0 && !s.done),
    ).toBe(true);
    expect(next.routines).toBe(state.routines);
    expect(
      validateReferences(
        next,
        EXERCISES.map((e) => e.id),
      ),
    ).toBe(true);
    expect(stateSchema.safeParse(next).success).toBe(true);
  });
  it("replaces the logged slot when creating a custom movement after confirmation", () => {
    const state = initialState();
    state.draft = makeDraft(state, "lower-a");
    state.draft.exercises[0].sets[0] = {
      ...state.draft.exercises[0].sets[0],
      weight: 80,
      reps: 6,
      done: true,
    };
    expect(() => createSessionExercise(state, movement(), "live", 0)).toThrow(
      "Confirm",
    );
    const next = createSessionExercise(state, movement(), "live", 0, true);
    expect(next.draft!.exercises).toHaveLength(state.draft.exercises.length);
    expect(next.draft!.exercises[0].exerciseId).toBe("v-squat-custom");
    expect(next.draft!.exercises[1]).toBe(state.draft.exercises[1]);
    expect(
      next.draft!.exercises[0].sets.every(
        (set) => !set.done && set.weight === 0,
      ),
    ).toBe(true);
  });
  it("adds to a manual entry without replacing its date, entered sets or live workout", () => {
    const state = initialState();
    state.draft = makeDraft(state, "upper-a");
    state.manualDraft = createManualDraft(state, {
      date: "2026-10-20",
      routineId: "lower-a",
    });
    state.manualDraft.durationMinutes = 45;
    const next = createSessionExercise(state, movement(), "manual", "add");
    expect(next.draft).toBe(state.draft);
    expect(next.manualDraft!.performedOn).toBe("2026-10-20");
    expect(next.manualDraft!.durationMinutes).toBe(45);
    expect(next.manualDraft!.exercises.at(-1)!.exerciseId).toBe(
      "v-squat-custom",
    );
    expect(stateSchema.safeParse(next).success).toBe(true);
  });
  it("replaces one unsaved manual slot with a new movement using the same number of sets", () => {
    const state = initialState();
    state.manualDraft = createManualDraft(state, { routineId: "lower-a" });
    state.manualDraft.exercises[0].sets =
      state.manualDraft.exercises[0].sets.slice(0, 1);
    const next = createSessionExercise(state, movement(), "manual", 0);
    expect(next.manualDraft!.exercises).toHaveLength(
      state.manualDraft.exercises.length,
    );
    expect(next.manualDraft!.exercises[0].sets).toHaveLength(1);
    expect(next.manualDraft!.exercises[0].exerciseId).toBe("v-squat-custom");
  });
  it("prevents duplicate names, including case and whitespace, without changing existing data", () => {
    const state = addExerciseToLibrary(initialState(), movement());
    expect(() =>
      addExerciseToLibrary(state, {
        ...movement(),
        id: "another",
        name: " v-squat ",
      }),
    ).toThrow("name already");
    expect(() =>
      addExerciseToLibrary(state, {
        ...movement(),
        id: "another",
        name: "Bench Press",
      }),
    ).toThrow("name already");
    expect(state.customExercises).toHaveLength(1);
  });
  it("does not create an orphan library item if there is no open workout", () => {
    const state = initialState();
    expect(() =>
      createSessionExercise(state, movement(), "live", "add"),
    ).toThrow("Open a workout");
    expect(state.customExercises).toEqual([]);
  });
  it("backs up the new exercise and session references together", () => {
    const state = initialState();
    state.draft = makeDraft(state, "lower-a");
    const next = createSessionExercise(state, movement(), "live", "add");
    expect(stateSchema.parse(JSON.parse(JSON.stringify(next)))).toEqual(next);
  });
});
