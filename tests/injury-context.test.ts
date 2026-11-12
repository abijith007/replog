import { it, expect } from "vitest";
import { initialState, EXERCISES } from "../src/lib/exercises";
import { stateSchema, type Workout, type AppState } from "../src/lib/model";
import {
  makeDraft,
  previousSets,
  progression,
  volume,
} from "../src/lib/training";
import {
  performanceEligible,
  preserveInjuryContext,
} from "../src/lib/workout-context";
import { periodAnalysis, workoutRecords } from "../src/lib/training-overview";
import { trainingInsights } from "../src/lib/insights";
import { overallBodyweightStrength } from "../src/lib/overall-strength";
import { editWorkoutDraft, saveWorkoutEdit } from "../src/lib/workout-history";
import {
  createManualDraft,
  finalizeManualWorkout,
} from "../src/lib/manual-workouts";
import { progressionPlan, goalProgress } from "../src/lib/training-upgrades";
// Fictional fixtures: no account records or personal medical notes are used here.
const now = new Date("2025-06-15T20:00:00Z");
const injury = {
  area: "Synthetic test area",
  notes: "Synthetic note for persistence testing",
  cutShort: true,
  excludeFromPerformance: true,
};
function fixture() {
  const state = initialState();
  const exercise = (weight: number) => ({
    exerciseId: "bench",
    notes: "",
    sets: [
      {
        id: crypto.randomUUID(),
        weight,
        reps: 8,
        done: true,
        kind: "normal" as const,
        rpe: null,
      },
    ],
  });
  const workout = (date: string, weight: number): Workout => ({
    id: crypto.randomUUID(),
    name: "Upper",
    routineId: null,
    startedAt: `${date}T14:00:00Z`,
    completedAt: `${date}T15:00:00Z`,
    duration: 3600,
    notes: "",
    exercises: [exercise(weight)],
  });
  const first = workout("2025-06-06", 60),
    second = workout("2025-06-13", 65),
    limited = { ...workout("2025-06-15", 10), injury };
  state.workouts = [first, second, limited];
  return { state, first, second, limited };
}
it("keeps actual activity, attendance and working sets while excluding limited sessions from strength and rep patterns", () => {
  const { state, second, limited } = fixture();
  expect(stateSchema.parse(state).workouts.at(-1)?.injury).toEqual(injury);
  const raw = periodAnalysis(state, EXERCISES, 28, now);
  expect(raw.current.workouts).toBe(3);
  expect(raw.current.volume).toBe(1080);
  expect(raw.muscles.find((m) => m.muscle === "Chest")?.current).toBe(3);
  expect(previousSets(state.workouts, "bench")[0].weight).toBe(65);
  const movement = trainingInsights(state, EXERCISES, now).movements.find(
    (m) => m.exercise.id === "bench",
  )!;
  expect(movement.snapshots).toHaveLength(2);
  const graph = overallBodyweightStrength(state, EXERCISES, 28, now);
  expect(graph.strength.map((point) => point.date)).toEqual([
    "2025-06-06",
    "2025-06-13",
  ]);
  expect(graph.strengthChange).toBeCloseTo((65 / 60 - 1) * 100);
  expect(graph.waitingLifts).toEqual([]);
  expect(graph.injuryEvents).toEqual([
    { workoutId: limited.id, date: "2025-06-15", name: limited.name, injury },
  ]);
  expect(
    overallBodyweightStrength(
      state,
      EXERCISES,
      7,
      new Date("2025-06-14T20:00:00Z"),
    ).injuryEvents,
  ).toEqual([]);
  expect(
    workoutRecords(
      {
        ...limited,
        exercises: [
          {
            ...limited.exercises[0],
            sets: [{ ...limited.exercises[0].sets[0], weight: 100 }],
          },
        ],
      },
      state.workouts,
    ),
  ).toEqual([]);
  expect(
    goalProgress(
      {
        id: "weekly",
        kind: "weekly",
        sessions: 3,
        createdAt: now.toISOString(),
      },
      state,
      now,
    ).value,
  ).toBe(1);
  expect(volume(limited)).toBe(80);
  expect(second.exercises[0].sets[0].weight).toBe(65);
});
it("pauses automatic load targets after a pain-limited session instead of using the reduced result or suggesting a fresh increase", () => {
  const { state, second } = fixture();
  const target = {
    exerciseId: "bench",
    sets: 1,
    repMin: 6,
    repMax: 8,
    rest: 0,
    notes: "",
  };
  expect(progression(state.workouts, target, 2.5).label).toBe(
    "Pain-limited last session",
  );
  expect(
    progressionPlan(state, { ...second.exercises[0], target }, now).rows,
  ).toEqual([]);
  state.workouts.at(-1)!.injury = { ...injury, excludeFromPerformance: false };
  expect(performanceEligible(state.workouts.at(-1)!)).toBe(true);
});
it("preserves injury context through manual completion and saved-workout edits, and explicit null clears it", () => {
  const { state, limited } = fixture();
  const draft = editWorkoutDraft(limited);
  expect(draft.injury).toEqual(injury);
  const saved = saveWorkoutEdit(state, limited.id, draft, now);
  expect(saved.workouts.at(-1)?.injury).toEqual(injury);
  const cleared = saveWorkoutEdit(
    saved,
    limited.id,
    { ...draft, injury: null },
    now,
  );
  expect(cleared.workouts.at(-1)?.injury).toBeNull();
  const manual = createManualDraft(state, { date: "2025-06-14" }, now);
  manual.finishedAt = "17:00";
  manual.injury = injury;
  manual.exercises = [structuredClone(limited.exercises[0])];
  expect(finalizeManualWorkout(state, manual, now).injury).toEqual(injury);
});
it("protects injury notes omitted by an older cached client without blocking explicit removal or resurrecting deleted sessions", () => {
  const { state, limited } = fixture();
  const old = structuredClone(state);
  delete old.workouts.at(-1)!.injury;
  expect(preserveInjuryContext(old, state).workouts.at(-1)?.injury).toEqual(
    injury,
  );
  old.workouts.at(-1)!.injury = null;
  expect(preserveInjuryContext(old, state).workouts.at(-1)?.injury).toBeNull();
  old.workouts = old.workouts.filter((w) => w.id !== limited.id);
  expect(preserveInjuryContext(old, state).workouts).toHaveLength(2);
  const live = { ...state, draft: { ...makeDraft(state), injury } };
  const incoming: AppState = structuredClone(live);
  delete incoming.draft!.injury;
  expect(preserveInjuryContext(incoming, live).draft?.injury).toEqual(injury);
});
