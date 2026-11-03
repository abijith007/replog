import { describe, it, expect, vi, afterEach } from "vitest";
import { initialState, EXERCISES } from "../src/lib/exercises";
import type { Workout } from "../src/lib/model";
import { stateSchema } from "../src/lib/model";
import { overallBodyweightStrength } from "../src/lib/overall-strength";
import {
  saveRoutineVersion,
  restoreRoutineLineup,
} from "../src/lib/routine-history";
import { mergeTrainingStates } from "../src/lib/sync-merge";
import { recentExerciseIds } from "../src/lib/recent-exercises";
import {
  shortWorkout,
  estimatedWorkoutMinutes,
} from "../src/lib/short-workout";
import { makeDraft, validateReferences } from "../src/lib/training";
import { exerciseLoadLabel } from "../src/lib/exercise-load";
const now = new Date(2026, 9, 29, 20);
const session = (date: string, loads: Record<string, number>): Workout => ({
  id: crypto.randomUUID(),
  routineId: null,
  name: "Session",
  notes: "",
  startedAt: new Date(`${date}T10:00:00`).toISOString(),
  completedAt: new Date(`${date}T11:00:00`).toISOString(),
  duration: 3600,
  exercises: Object.entries(loads).map(([exerciseId, weight]) => ({
    exerciseId,
    notes: "",
    sets: [
      {
        id: crypto.randomUUID(),
        weight,
        reps: 6,
        done: true,
        kind: "normal",
        rpe: null,
      },
    ],
  })),
});
const weight = (date: string, value: number) => ({
  id: crypto.randomUUID(),
  date,
  weight: value,
  note: "",
});
afterEach(() => vi.useRealTimers());
describe("overall strength and weight", () => {
  it("averages matched lift percentage changes instead of combining unlike loads", () => {
    const state = initialState();
    state.workouts = [
      session("2026-10-01", { bench: 50, row: 100 }),
      session("2026-10-15", { bench: 55, row: 120 }),
    ];
    const before = structuredClone(state);
    const data = overallBodyweightStrength(state, EXERCISES, 84, now);
    expect(data.cohort).toHaveLength(2);
    expect(data.strength[0].index).toBeCloseTo(100);
    expect(data.strengthChange).toBeCloseTo(15);
    expect(data.headline).toBe("Your overall strength is improving");
    expect(state).toEqual(before);
  });
  it("does not count extra sets, sample workouts, a one-off heavy exercise or falling bodyweight as stronger", () => {
    const state = initialState();
    const last = session("2026-10-15", { bench: 50, row: 100 });
    last.exercises[0].sets.push({
      ...last.exercises[0].sets[0],
      id: "extra-set",
    });
    state.workouts = [
      session("2026-10-01", { bench: 50, row: 100 }),
      last,
      session("2026-10-20", { squat: 300 }),
      { ...session("2026-10-22", { bench: 500, row: 500 }), sample: true },
      session("2026-10-30", { bench: 500, row: 500 }),
    ];
    state.measurements = [
      weight("2026-09-26", 80),
      weight("2026-09-28", 80),
      weight("2026-10-01", 80),
      weight("2026-10-10", 79),
      weight("2026-10-12", 79),
      weight("2026-10-15", 79),
    ];
    const data = overallBodyweightStrength(state, EXERCISES, 84, now);
    expect(data.cohort.map((lift) => lift.id).sort()).toEqual(["bench", "row"]);
    expect(data.strengthChange).toBeCloseTo(0);
    expect(data.comparisonWeightChange).toBeCloseTo(-1.25);
    expect(data.headline).toBe("Getting lighter while maintaining strength");
  });
  it("only reports stronger and lighter when both matched signals have enough observations", () => {
    const state = initialState();
    state.workouts = [
      session("2026-10-01", { bench: 50, row: 100 }),
      session("2026-10-15", { bench: 55, row: 110 }),
    ];
    state.measurements = [
      weight("2026-09-26", 80),
      weight("2026-09-28", 80),
      weight("2026-10-01", 80),
      weight("2026-10-10", 79),
      weight("2026-10-12", 79),
      weight("2026-10-15", 79),
    ];
    expect(overallBodyweightStrength(state, EXERCISES, 84, now).headline).toBe(
      "Getting stronger while getting lighter",
    );
    state.measurements = state.measurements.slice(-1);
    expect(
      overallBodyweightStrength(state, EXERCISES, 84, now)
        .comparisonWeightChange,
    ).toBeNull();
    expect(
      overallBodyweightStrength(state, EXERCISES, 84, now).headline,
    ).not.toContain("lighter");
  });
  it("keeps a fixed basket, waits for shared observations and excludes long-stale estimates", () => {
    const state = initialState();
    state.workouts = [
      session("2026-09-01", { bench: 50 }),
      session("2026-09-15", { bench: 55 }),
      session("2026-10-01", { row: 100 }),
      session("2026-10-15", { row: 110 }),
    ];
    const data = overallBodyweightStrength(state, EXERCISES, 84, now);
    expect(data.cohort.map((lift) => lift.id)).toEqual(["row"]);
    expect(data.enoughStrength).toBe(false);
    expect(data.strengthChange).toBeCloseTo(10);
    expect(data.headline).toBe("Building your overall strength baseline");
    expect(
      overallBodyweightStrength(state, EXERCISES, 7, now).strength,
    ).toEqual([]);
  });
});
describe("routine history and short sessions", () => {
  it("restores a saved lineup with notes while keeping the current calendar, workouts and live draft", () => {
    const state = initialState();
    const original = structuredClone(state.routines[0]);
    state.draft = makeDraft(state, original.id);
    state.workouts = [session("2026-10-01", { bench: 50 })];
    const next = saveRoutineVersion(state, {
      ...original,
      exercises: original.exercises.slice(0, 1),
    });
    next.routines[0].days = [5];
    next.routines[0].variations = [
      {
        id: "keep-variation",
        name: "Current variation",
        exercises: structuredClone(next.routines[0].exercises),
      },
    ];
    const restored = restoreRoutineLineup(next, next.routineRevisions![0].id);
    expect(restored.routines[0].exercises).toEqual(original.exercises);
    expect(restored.routines[0].days).toEqual([5]);
    expect(restored.routines[0].variations).toEqual(
      next.routines[0].variations,
    );
    expect(restored.draft).toEqual(state.draft);
    expect(restored.workouts).toEqual(state.workouts);
    expect(restored.routineRevisions).toHaveLength(2);
    expect(stateSchema.safeParse(restored).success).toBe(true);
    expect(
      validateReferences(
        restored,
        EXERCISES.map((e) => e.id),
      ),
    ).toBe(true);
    expect(saveRoutineVersion(state, state.routines[0])).toBe(state);
  });
  it("merges independent offline routine versions and caps retained snapshots", () => {
    const base = initialState();
    const a = saveRoutineVersion(base, {
      ...base.routines[0],
      description: "Phone",
    });
    const b = saveRoutineVersion(base, {
      ...base.routines[1],
      description: "Laptop",
    });
    const merged = mergeTrainingStates(base, a, b);
    expect(merged.conflicts).toEqual([]);
    expect(merged.state.routineRevisions).toHaveLength(2);
    let state = initialState();
    for (let i = 0; i < 15; i++)
      state = saveRoutineVersion(state, {
        ...state.routines[0],
        description: `Edit ${i}`,
      });
    expect(state.routineRevisions).toHaveLength(10);
    state.routines[0].exercises = Array.from({ length: 40 }, (_, i) => ({
      ...state.routines[0].exercises[0],
      exerciseId: `large-${i}`,
      notes: "x".repeat(3000),
    }));
    for (let i = 0; i < 10; i++)
      state = saveRoutineVersion(state, {
        ...state.routines[0],
        description: `Large edit ${i}`,
      });
    expect(
      new TextEncoder().encode(JSON.stringify(state.routineRevisions)).length,
    ).toBeLessThan(513 * 1024);
  });
  it("trims blank accessories while preserving entered sets, anchors and the saved routine", () => {
    const state = initialState();
    const draft = makeDraft(state, state.routines[0].id);
    const ids = [
      "bench",
      "row",
      "lat-pull",
      "incline-db",
      "db-shoulder",
      "hammer",
      "db-wrist-curl",
    ];
    draft.exercises = ids.map((exerciseId) => ({
      ...structuredClone(draft.exercises[0]),
      exerciseId,
      sets: Array.from({ length: 4 }, () => ({
        ...structuredClone(draft.exercises[0].sets[0]),
        id: crypto.randomUUID(),
        reps: 0,
        done: false,
        entered: { weight: false, reps: false },
      })),
    }));
    const entered = draft.exercises.at(-1)!.sets[0];
    entered.weight = 10;
    entered.entered = { weight: true, reps: false };
    const legacy = draft.exercises.at(-1)!.sets[1];
    legacy.weight = 20;
    legacy.entered = undefined;
    const before = structuredClone(draft),
      routine = structuredClone(state.routines);
    const shortened = shortWorkout(draft, 30);
    expect(
      shortened.exercises.slice(0, 2).map((row) => row.exerciseId),
    ).toEqual(ids.slice(0, 2));
    expect(
      shortened.exercises
        .flatMap((e) => e.sets)
        .find((row) => row.id === entered.id),
    ).toEqual(entered);
    expect(
      shortened.exercises
        .flatMap((exercise) => exercise.sets)
        .find((row) => row.id === legacy.id),
    ).toEqual(legacy);
    expect(estimatedWorkoutMinutes(shortened)).toBeLessThan(
      estimatedWorkoutMinutes(draft),
    );
    expect(draft).toEqual(before);
    expect(state.routines).toEqual(routine);
    expect(
      shortened.exercises.flatMap((e) => e.sets).every((row) => !row.done),
    ).toBe(true);
  });
});
it("ranks real completed recent movements without samples or future entries", () => {
  const rows = [
    session("2026-10-01", { bench: 50, row: 100 }),
    session("2026-10-20", { hammer: 10, bench: 55 }),
    { ...session("2026-10-22", { squat: 300 }), sample: true },
    session("2026-10-30", { squat: 400 }),
  ];
  expect(recentExerciseIds(rows, now.getTime())).toEqual([
    "hammer",
    "bench",
    "row",
  ]);
});
it("labels dumbbell loads per dumbbell without converting or doubling their recorded values", () => {
  expect(
    exerciseLoadLabel(20, "kg", {
      equipment: "Dumbbell",
      tracking: "strength",
    }),
  ).toBe("20 kg each");
  expect(
    exerciseLoadLabel(20, "kg", { equipment: "Barbell", tracking: "strength" }),
  ).toBe("20 kg");
});
