import { describe, it, expect } from "vitest";
import { EXERCISES, initialState } from "../src/lib/exercises";
import {
  createWorkoutExercise,
  makeDraft,
  volume,
  workSets,
  demoState,
} from "../src/lib/training";
import {
  createManualDraft,
  finalizeManualWorkout,
} from "../src/lib/manual-workouts";
import { commitEnteredSet } from "../src/lib/session-tools";
import { stateSchema, type Workout } from "../src/lib/model";
import { toDisplayDistance, toKmDistance } from "../src/lib/units";
import { shareRoutine, importSharedRoutine } from "../src/lib/routine-sharing";
import { trainingInsights } from "../src/lib/insights";
const now = new Date(2026, 9, 22, 12);
describe("cardio alongside strength", () => {
  it("includes common indoor and outdoor cardio activities with time/distance tracking", () => {
    for (const id of [
      "treadmill",
      "running",
      "walking",
      "cycling",
      "rowing-cardio",
      "elliptical",
      "stair-climber",
      "jump-rope",
    ]) {
      expect(EXERCISES.find((e) => e.id === id)).toMatchObject({
        tracking: "cardio",
        muscle: "Cardio",
      });
    }
  });
  it("never invents a completed duration from a planned time target", () => {
    const s = initialState(),
      e = createWorkoutExercise(s, "treadmill", {
        sets: 2,
        repMin: 1,
        repMax: 1,
        rest: 0,
        duration: 1200,
      });
    expect(e.tracking).toBe("cardio");
    expect(e.sets).toHaveLength(2);
    expect(
      e.sets.every(
        (row) =>
          row.duration === 0 && !row.done && row.weight === 0 && row.reps === 0,
      ),
    ).toBe(true);
    expect(e.target?.duration).toBe(1200);
  });
  it("auto-logs an entered time without weight/reps, and keeps rest off", () => {
    const s = initialState(),
      d = makeDraft(s);
    d.exercises = [createWorkoutExercise(s, "treadmill")];
    d.exercises[0].sets[0].duration = 1500;
    const next = commitEnteredSet(
      d,
      "treadmill",
      d.exercises[0].sets[0].id,
      "duration",
      true,
      true,
    );
    expect(next.exercises[0].sets[0].done).toBe(true);
    expect(next.restEndsAt).toBe(0);
  });
  it("counts cardio as real workout history without adding lifting volume or muscle sets", () => {
    const s = initialState(),
      e = createWorkoutExercise(s, "treadmill");
    e.sets[0] = { ...e.sets[0], duration: 1800, distance: 5, done: true };
    const w: Workout = {
      id: "cardio",
      name: "Run",
      routineId: null,
      startedAt: new Date(2026, 9, 21, 9).toISOString(),
      completedAt: new Date(2026, 9, 21, 10).toISOString(),
      duration: 3600,
      notes: "",
      exercises: [e],
    };
    s.workouts = [w];
    expect(stateSchema.safeParse(s).success).toBe(true);
    expect(volume(w)).toBe(0);
    expect(workSets(w)).toEqual([]);
    const insights = trainingInsights(s, EXERCISES, now);
    expect(insights.history).toHaveLength(1);
    expect(insights.movements).toEqual([]);
    expect(insights.coverage).toEqual({});
  });
  it("validates manual cardio durations without requiring reps and rejects empty intervals", () => {
    const s = initialState();
    s.routines[0].exercises = [
      {
        exerciseId: "treadmill",
        sets: 1,
        repMin: 1,
        repMax: 1,
        rest: 0,
        duration: 1200,
        notes: "",
      },
    ];
    const d = createManualDraft(
      s,
      { routineId: "upper-a", date: "2026-10-21" },
      now,
    );
    expect(() => finalizeManualWorkout(s, d, now)).toThrow(/time/);
    d.exercises[0].sets[0].duration = 1500;
    const w = finalizeManualWorkout(s, d, now);
    expect(w.exercises[0]).toMatchObject({
      tracking: "cardio",
      sets: [{ duration: 1500, reps: 0, weight: 0, done: true }],
    });
  });
  it("converts distance without changing stored kilometers or mixing in kg/lbs", () => {
    expect(toKmDistance(toDisplayDistance(5, "mi"), "mi")).toBeCloseTo(5, 12);
    expect(toDisplayDistance(5, "mi")).toBeCloseTo(3.10685596, 7);
  });
  it("shares cardio time targets and imports the correct builtin identity", () => {
    const s = initialState();
    s.routines[0].exercises = [
      {
        exerciseId: "treadmill",
        sets: 2,
        repMin: 1,
        repMax: 1,
        rest: 0,
        duration: 600,
        notes: "",
      },
    ];
    const file = shareRoutine(s, "upper-a");
    expect(file.exercises[0].definition.tracking).toBe("cardio");
    const next = importSharedRoutine(initialState(), file);
    expect(next.routines.at(-1)?.exercises[0]).toMatchObject({
      exerciseId: "treadmill",
      duration: 600,
    });
  });
  it("keeps cardio samples valid without using them as personal evidence", () => {
    const s = initialState();
    s.routines[0].exercises = [
      {
        exerciseId: "treadmill",
        sets: 1,
        repMin: 1,
        repMax: 1,
        rest: 0,
        notes: "",
      },
    ];
    const sample = demoState(s);
    expect(stateSchema.safeParse(sample).success).toBe(true);
    expect(trainingInsights(sample, EXERCISES, new Date()).history).toEqual([]);
  });
});
