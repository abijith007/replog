import { describe, expect, it } from "vitest";
import { initialState, EXERCISES } from "../src/lib/exercises";
import { stateSchema, type Workout } from "../src/lib/model";
import { makeDraft, validateReferences } from "../src/lib/training";
import {
  applyFiveDaySplit,
  routineFromWorkout,
  sessionTarget,
  swapWorkoutExercise,
} from "../src/lib/flexible-routines";
const stateWithDraft = () => {
  const state = initialState();
  state.draft = makeDraft(state, "upper-a");
  return state;
};
const ownHistory = (): Workout => ({
  id: "machine-history",
  routineId: null,
  name: "Previous machine",
  startedAt: "2026-10-20T12:00:00.000Z",
  completedAt: "2026-10-20T13:00:00.000Z",
  duration: 3600,
  notes: "",
  exercises: [
    {
      exerciseId: "chest-machine",
      notes: "",
      sets: [1, 2, 3].map((n) => ({
        id: `m-${n}`,
        weight: 25,
        reps: 12,
        done: true,
        rpe: 8,
        kind: "normal",
      })),
    },
  ],
});
describe("flexible weekly exercise lineups", () => {
  it("creates five empty named templates without inventing the users exercises or deleting existing routines", () => {
    const state = initialState(),
      next = applyFiveDaySplit(state, new Date(2026, 9, 21, 12));
    expect(
      next.routines.slice(0, 5).map((r) => [r.name, r.days, r.exercises]),
    ).toEqual([
      ["Push", [2], []],
      ["Pull", [3], []],
      ["Legs", [5], []],
      ["Upper", [6], []],
      ["Lower", [0], []],
    ]);
    expect(next.routines.slice(5).map((r) => r.exercises)).toEqual(
      state.routines.map((r) => r.exercises),
    );
    expect(next.routines.slice(5).every((r) => !r.days.length)).toBe(true);
    expect(next.planning!.restDays).toEqual([1, 4]);
    expect(next.settings.weeklyGoal).toBe(5);
    expect(stateSchema.safeParse(next).success).toBe(true);
  });
  it("preserves the identities and actual exercises of existing matching routines and is safe to apply again", () => {
    const state = stateWithDraft();
    state.routines[0].name = " Push ";
    state.workouts = [ownHistory()];
    state.measurements = [
      { id: "weight", date: "2026-10-21", weight: 75, note: "" },
    ];
    const next = applyFiveDaySplit(state),
      again = applyFiveDaySplit(next);
    expect(next.routines[0].id).toBe(state.routines[0].id);
    expect(next.routines[0].exercises).toBe(state.routines[0].exercises);
    expect(again.routines.length).toBe(next.routines.length);
    expect(next.draft).toBe(state.draft);
    expect(next.workouts).toBe(state.workouts);
    expect(next.measurements).toBe(state.measurements);
  });
  it("swaps one session slot using the new movements own load history and the slots prescription", () => {
    const state = stateWithDraft();
    state.workouts = [ownHistory()];
    state.draft!.exercises[0].unit = "lb";
    state.draft!.notes = "same workout";
    state.draft!.plannedSessionId = "upper-a@2026-10-21";
    const before = structuredClone(state),
      next = swapWorkoutExercise(state, state.draft!, 0, "chest-machine");
    expect(next.exercises[0]).toMatchObject({
      exerciseId: "chest-machine",
      unit: "lb",
      target: { sets: 3, repMin: 6, repMax: 8, rest: 120 },
    });
    expect(
      next.exercises[0].sets.every(
        (s) => s.weight === 27.5 && s.reps === 0 && !s.done,
      ),
    ).toBe(true);
    expect(next.id).toBe(state.draft!.id);
    expect(next.plannedSessionId).toBe(state.draft!.plannedSessionId);
    expect(state).toEqual(before);
  });
  it("does not copy a bench load to a new movement without history", () => {
    const state = stateWithDraft();
    state.draft!.exercises[0].sets[0].weight = 100;
    const next = swapWorkoutExercise(state, state.draft!, 0, "chest-machine");
    expect(next.exercises[0].sets.every((s) => s.weight === 0)).toBe(true);
  });
  it("retains completed sets on their real movement and inserts the replacement after them", () => {
    const state = stateWithDraft();
    const original = state.draft!.exercises[0];
    original.sets[0] = { ...original.sets[0], done: true, weight: 60, reps: 8 };
    const next = swapWorkoutExercise(state, state.draft!, 0, "chest-machine");
    expect(next.exercises[0].exerciseId).toBe("bench");
    expect(next.exercises[0].sets).toEqual([original.sets[0]]);
    expect(next.exercises[1].exerciseId).toBe("chest-machine");
    expect(next.exercises[1].sets.every((s) => !s.done)).toBe(true);
    expect(next.exercises[2]).toBe(state.draft!.exercises[1]);
    expect(
      validateReferences(
        { ...state, draft: next },
        EXERCISES.map((e) => e.id),
      ),
    ).toBe(true);
  });
  it("refuses duplicates and unknown exercises without modifying the draft", () => {
    const state = stateWithDraft();
    expect(() => swapWorkoutExercise(state, state.draft!, 0, "row")).toThrow(
      "already",
    );
    expect(() =>
      swapWorkoutExercise(state, state.draft!, 0, "missing"),
    ).toThrow("library");
    expect(swapWorkoutExercise(state, state.draft!, 0, "bench")).toBe(
      state.draft,
    );
  });
  it("keeps the original rest target even if the routine is edited while the draft is active", () => {
    const state = stateWithDraft();
    state.routines[0].exercises[0].rest = 30;
    expect(
      sessionTarget(state, state.draft!, state.draft!.exercises[0])?.rest,
    ).toBe(120);
  });
  it("offers the actual logged lineup for review with the same routine identity and schedule", () => {
    const state = stateWithDraft();
    const draft = swapWorkoutExercise(state, state.draft!, 0, "chest-machine");
    const workout = {
      ...draft,
      exercises: [
        {
          ...draft.exercises[0],
          sets: draft.exercises[0].sets.map((s) => ({ ...s, done: true })),
        },
      ],
      completedAt: draft.startedAt,
      duration: 100,
    };
    const next = routineFromWorkout(state, workout)!;
    expect(next.id).toBe("upper-a");
    expect(next.days).toEqual(state.routines[0].days);
    expect(next.exercises[0]).toMatchObject({
      exerciseId: "chest-machine",
      repMin: 6,
      repMax: 8,
      rest: 120,
    });
    expect(state.routines[0].exercises[0].exerciseId).toBe("bench");
  });
  it("round trips swapped targets in backups and keeps old backups readable", () => {
    const state = stateWithDraft();
    state.draft = swapWorkoutExercise(state, state.draft!, 0, "chest-machine");
    expect(stateSchema.parse(JSON.parse(JSON.stringify(state)))).toEqual(state);
    expect(stateSchema.safeParse(initialState()).success).toBe(true);
  });
  it("allows a named empty routine to start as an empty linked session", () => {
    const state = applyFiveDaySplit(initialState());
    const draft = makeDraft(state, state.routines[0].id);
    expect(draft.name).toBe("Push");
    expect(draft.routineId).toBe(state.routines[0].id);
    expect(draft.exercises).toEqual([]);
  });
});
