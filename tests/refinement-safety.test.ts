import { expect, it } from "vitest";
import { initialState } from "../src/lib/exercises";
import { makeDraft } from "../src/lib/training";
import { undoWorkoutCorrection } from "../src/lib/workout-history";
import { pendingSyncSummary } from "../src/lib/sync-summary";
import { workoutHighlight } from "../src/lib/workout-highlight";

function fixture() {
  const state = initialState();
  const workout = {
    ...makeDraft(state),
    startedAt: "2025-06-15T15:00:00Z",
    completedAt: "2025-06-15T16:00:00Z",
    duration: 3600,
  };
  state.workouts = [workout];
  return { state, workout };
}

it("undo restores only the corrected workout and refuses to overwrite newer changes", () => {
  const { state, workout } = fixture();
  const after = { ...workout, notes: "Correction" };
  const current = {
    ...state,
    workouts: [after],
    dailySteps: [{ date: "2025-06-15", steps: 8000 }],
  };
  const restored = undoWorkoutCorrection(current, workout, after);
  expect(restored.workouts).toEqual([workout]);
  expect(restored.dailySteps).toEqual(current.dailySteps);
  expect(() =>
    undoWorkoutCorrection(
      { ...current, workouts: [{ ...after, notes: "Newer edit" }] },
      workout,
      after,
    ),
  ).toThrow(/newer changes/);
  expect(() =>
    undoWorkoutCorrection({ ...current, workouts: [] }, workout, after),
  ).toThrow();
  const flagged = {
    ...after,
    injury: {
      area: "Synthetic test area",
      notes: "",
      cutShort: true,
      excludeFromPerformance: true,
    },
  };
  expect(
    undoWorkoutCorrection({ ...state, workouts: [flagged] }, workout, flagged)
      .workouts[0].injury,
  ).toBeNull();
});

it("sync counts changed records including deletions without counting individual keystrokes", () => {
  const { state } = fixture();
  const next = structuredClone(state);
  next.workouts[0].name = "Updated name";
  next.workouts[0].notes = "Multiple fields in one record";
  next.routines.splice(0, 1);
  next.dailySteps = [{ date: "2025-06-15", steps: 8000 }];
  expect(pendingSyncSummary(state, next)).toEqual([
    { label: "Workouts", count: 1 },
    { label: "Routines", count: 1 },
    { label: "Step entries", count: 1 },
  ]);
  expect(pendingSyncSummary(state, state)).toEqual([]);
  expect(pendingSyncSummary(undefined, next)).toBeNull();
});

it("a shortened or pain-limited session gets context instead of a performance celebration", () => {
  const { state, workout } = fixture();
  workout.injury = {
    area: "Synthetic test area",
    notes: "Synthetic note for display testing",
    cutShort: true,
    excludeFromPerformance: true,
  };
  expect(workoutHighlight(workout, state.workouts)).toMatchObject({
    kind: "limited",
    title: "Session cut short",
    detail: "Synthetic test area",
  });
});
