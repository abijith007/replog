import { describe, it, expect } from "vitest";
import { initialState, EXERCISES } from "../src/lib/exercises";
import type { Workout } from "../src/lib/model";
import {
  bodyweightStrength,
  dailyBodyweights,
} from "../src/lib/bodyweight-strength";
const now = new Date(2026, 9, 28, 20);
const entry = (date: string, weight: number) => ({
  id: crypto.randomUUID(),
  date,
  weight,
  note: "",
});
function session(
  date: string,
  weight = 60,
  reps = 6,
  exerciseId = "bench",
): Workout {
  return {
    id: crypto.randomUUID(),
    name: "Session",
    routineId: "upper-a",
    startedAt: new Date(date + "T12:00:00").toISOString(),
    completedAt: new Date(date + "T13:00:00").toISOString(),
    duration: 3600,
    notes: "",
    exercises: [
      {
        exerciseId,
        notes: "",
        sets: [
          {
            id: crypto.randomUUID(),
            weight,
            reps,
            done: true,
            kind: "normal",
            rpe: null,
          },
        ],
      },
    ],
  };
}
describe("bodyweight alongside strength", () => {
  it("uses one daily mean per day in its seven-day average and excludes future weigh-ins", () => {
    const state = initialState();
    state.measurements = [
      entry("2026-10-27", 78),
      entry("2026-10-27", 80),
      entry("2026-10-28", 77),
      entry("2026-10-29", 100),
      entry("2026-10-21", 90),
    ];
    const before = structuredClone(state);
    const data = bodyweightStrength(state, EXERCISES, "bench", 84, now);
    expect(data.average).toBe(78);
    expect(data.averageDays).toBe(2);
    expect(data.latest?.weight).toBe(77);
    expect(state).toEqual(before);
    expect(
      dailyBodyweights(state.measurements, "2026-10-28").find(
        (point) => point.date === "2026-10-27",
      )?.weight,
    ).toBe(79);
  });
  it("reports absolute and relative strength separately while weight falls", () => {
    const state = initialState();
    state.measurements = [entry("2026-10-01", 80), entry("2026-10-25", 78)];
    state.workouts = [session("2026-10-01", 60), session("2026-10-25", 65)];
    const data = bodyweightStrength(state, EXERCISES, "bench", 84, now);
    expect(data.weightChange).toBeCloseTo(-2.5);
    expect(data.strengthChange).toBeCloseTo(8.33333);
    expect(data.latestStrength?.relative).toBeCloseTo(1);
    expect(data.relativeChange).toBeCloseTo(11.11111);
    state.workouts[1].exercises[0].sets[0].weight = 60;
    const unchanged = bodyweightStrength(state, EXERCISES, "bench", 84, now);
    expect(unchanged.strengthChange).toBe(0);
    expect(unchanged.relativeChange).toBeGreaterThan(0);
  });
  it("never pairs a lift with a future weigh-in and expires a weigh-in after fourteen days", () => {
    const state = initialState();
    state.measurements = [entry("2026-10-01", 80), entry("2026-10-20", 70)];
    state.workouts = [
      session("2026-10-15"),
      session("2026-10-16"),
      session("2026-10-19"),
    ];
    const data = bodyweightStrength(state, EXERCISES, "bench", 84, now);
    expect(data.strength.map((point) => point.bodyweight)).toEqual([
      80,
      null,
      null,
    ]);
    expect(data.latestStrength?.relative).toBeNull();
    expect(data.relativeChange).toBeNull();
  });
  it("excludes samples, unfinished sets, warm-ups, high-rep sets, cardio, bodyweight and timed movements", () => {
    const state = initialState();
    const sample = { ...session("2026-10-25", 200), sample: true };
    const warmup = session("2026-10-25", 190);
    warmup.exercises[0].sets[0].kind = "warmup";
    const unfinished = session("2026-10-25", 180);
    unfinished.exercises[0].sets[0].done = false;
    const hold = session("2026-10-25", 170);
    hold.exercises[0].target = {
      sets: 1,
      repMin: 1,
      repMax: 1,
      rest: 0,
      duration: 30,
    };
    const cardio = session("2026-10-25", 160);
    cardio.exercises[0].tracking = "cardio";
    state.workouts = [
      session("2026-10-25", 60),
      sample,
      warmup,
      unfinished,
      hold,
      cardio,
      session("2026-10-25", 150, 13),
      session("2026-10-25", 0),
      session("2026-10-25", 20, 6, "pullup"),
      session("2026-10-29", 500),
    ];
    const data = bodyweightStrength(state, EXERCISES, "bench", 84, now);
    expect(data.strength).toHaveLength(1);
    expect(data.strength[0].estimate).toBe(72);
    expect(data.options.map((exercise) => exercise.id)).toEqual(["bench"]);
    expect(data.strengthChange).toBeNull();
  });
  it("groups same-day sessions, uses exact singles and respects the period", () => {
    const state = initialState();
    state.workouts = [
      session("2026-06-01", 200),
      session("2026-10-01", 60, 1),
      session("2026-10-01", 65, 1),
      session("2026-10-25", 70, 1),
    ];
    const data = bodyweightStrength(state, EXERCISES, "bench", 28, now);
    expect(data.strength.map((point) => point.estimate)).toEqual([65, 70]);
    expect(data.strengthChange).toBeCloseTo(7.6923);
    expect(data.average).toBeNull();
    expect(data.latestStrength?.relative).toBeNull();
  });
  it("preserves canonical kg and dimensionless ratios across display units, edits and deletions", () => {
    const state = initialState();
    state.measurements = [entry("2026-10-25", 80)];
    state.workouts = [session("2026-10-25", 80, 1)];
    const before = bodyweightStrength(state, EXERCISES, "bench", 84, now);
    state.settings.bodyweightUnit = "lb";
    state.settings.reportUnit = "lb";
    expect(
      bodyweightStrength(state, EXERCISES, "bench", 84, now).latestStrength,
    ).toEqual(before.latestStrength);
    state.measurements[0].weight = 100;
    expect(
      bodyweightStrength(state, EXERCISES, "bench", 84, now).latestStrength
        ?.relative,
    ).toBe(0.8);
    state.measurements = [];
    expect(
      bodyweightStrength(state, EXERCISES, "bench", 84, now).latestStrength
        ?.relative,
    ).toBeNull();
  });
});
