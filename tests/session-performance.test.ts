import { describe, expect, it } from "vitest";
import { initialState, EXERCISES } from "../src/lib/exercises";
import type { Workout, SetEntry } from "../src/lib/model";
import {
  sessionPerformance,
  workCapacityTrend,
  weeklyWorkCapacity,
} from "../src/lib/session-performance";

const now = new Date("2026-11-10T22:00:00Z");
let id = 0;
function session(
  day: number,
  entries: Record<string, [number, number][]>,
  extra: Partial<Workout> = {},
): Workout {
  return {
    id: `session-${id++}`,
    routineId: null,
    name: "Test training",
    notes: "",
    duration: 3600,
    startedAt: `2026-11-${String(day).padStart(2, "0")}T10:00:00Z`,
    completedAt: `2026-11-${String(day).padStart(2, "0")}T11:00:00Z`,
    exercises: Object.entries(entries).map(([exerciseId, rows]) => ({
      exerciseId,
      notes: "",
      sets: rows.map(([weight, reps]): SetEntry => ({
        id: `set-${id++}`,
        weight,
        reps,
        done: true,
        kind: "normal",
        rpe: null,
      })),
    })),
    ...extra,
  };
}
describe("session performance and work capacity", () => {
  it("recognises more top-load sets and reps immediately without calling it a higher best-set strength estimate", () => {
    const state = initialState();
    state.workouts = [
      session(3, {
        bench: [
          [80, 10],
          [100, 8],
        ],
      }),
      session(10, {
        bench: [
          [100, 8],
          [100, 8],
          [100, 8],
        ],
      }),
    ];
    const before = structuredClone(state),
      rows = sessionPerformance(state, EXERCISES, now),
      latest = rows[0];
    expect(latest.sharedLoad).toEqual({
      weight: 100,
      previous: { sets: 1, reps: 8 },
      current: { sets: 3, reps: 24 },
    });
    expect(latest.current.volume).toBe(2400);
    expect(latest.volumeChange).toBeCloseTo(50);
    expect(latest.matchedWorkChange).toBeCloseTo(0);
    expect(latest.bestSetChange).toBeCloseTo(0);
    expect(workCapacityTrend(rows, 28, now).change).toBeCloseTo(50);
    expect(state).toEqual(before);
  });
  it("shows more reps at the same top load even when total volume stays equal", () => {
    const state = initialState();
    state.workouts = [
      session(3, {
        bench: [
          [80, 10],
          [100, 8],
        ],
      }),
      session(10, {
        bench: [
          [100, 8],
          [100, 8],
        ],
      }),
    ];
    const latest = sessionPerformance(state, EXERCISES, now)[0];
    expect(latest.sharedLoad?.current.reps).toBe(16);
    expect(latest.sharedLoad?.previous.reps).toBe(8);
    expect(latest.volumeChange).toBeCloseTo(0);
    expect(latest.improved).toBe(true);
  });
  it("keeps a new movement or a different gym from creating a comparison or increasing the index", () => {
    const state = initialState();
    state.workouts = [
      session(3, { bench: [[100, 8]] }),
      session(6, { bench: [[110, 8]], row: [[500, 10]] }),
      session(10, { bench: [[800, 8]] }, { gymId: "different-gym" }),
    ];
    const records = sessionPerformance(state, EXERCISES, now);
    expect(records[0].previous).toBeNull();
    expect(
      records.find((row) => row.exerciseId === "row")!.previous,
    ).toBeNull();
    expect(workCapacityTrend(records, 28, now).change).toBeCloseTo(10);
  });
  it("excludes pain-limited, sample, future, lighter-week and warm-up work while including high-rep working sets", () => {
    const state = initialState();
    const current = session(10, { bench: [[100, 20]] });
    current.exercises[0].sets.push({
      ...current.exercises[0].sets[0],
      id: "warmup",
      weight: 500,
      kind: "warmup",
    });
    state.workouts = [
      session(1, { bench: [[100, 10]] }),
      current,
      session(4, { bench: [[500, 10]] }, { sample: true }),
      session(
        5,
        { bench: [[500, 10]] },
        {
          injury: {
            area: "Test",
            notes: "Test",
            cutShort: true,
            excludeFromPerformance: true,
          },
        },
      ),
      session(
        6,
        { bench: [[10, 10]] },
        {
          programContext: {
            id: "light",
            name: "Light",
            week: 1,
            label: "Light",
            loadPercent: 50,
            setsPercent: 50,
          },
        },
      ),
      session(11, { bench: [[500, 10]] }),
    ];
    const rows = sessionPerformance(state, EXERCISES, now);
    expect(rows).toHaveLength(2);
    expect(rows[0].current.volume).toBe(2000);
    expect(workCapacityTrend(rows, 28, now).change).toBeCloseTo(100);
  });
  it("recalculates edits and keeps baseline percentages stable when the chart range changes", () => {
    const state = initialState();
    state.workouts = [
      session(1, { bench: [[100, 10]] }),
      session(5, { bench: [[100, 15]] }),
      session(10, { bench: [[100, 20]] }),
    ];
    let rows = sessionPerformance(state, EXERCISES, now);
    expect(workCapacityTrend(rows, 28, now).change).toBeCloseTo(100);
    expect(workCapacityTrend(rows, 7, now).change).toBeCloseTo(100);
    state.workouts.at(-1)!.exercises[0].sets[0].reps = 15;
    rows = sessionPerformance(state, EXERCISES, now);
    expect(workCapacityTrend(rows, 7, now).change).toBeCloseTo(50);
  });
});

describe("weekly work baselines", () => {
  it("compares Sunday–Tuesday with the previous Sunday–Tuesday, not a complete week, and recalculates edits", () => {
    const state = initialState();
    state.workouts = [
      session(3, { bench: [[100, 10]] }),
      session(6, { bench: [[100, 100]] }),
      session(10, { bench: [[100, 15]] }),
    ];
    const before = structuredClone(state);
    let data = weeklyWorkCapacity(state, EXERCISES, 28, now).current;
    expect([
      data.start,
      data.end,
      data.baselineStart,
      data.baselineEnd,
    ]).toEqual(["2026-11-08", "2026-11-10", "2026-11-01", "2026-11-03"]);
    expect(data.current.volume).toBe(1500);
    expect(data.baseline.volume).toBe(1000);
    expect(data.change).toBeCloseTo(50);
    expect(data.sameMix).toBe(true);
    expect(weeklyWorkCapacity(state, EXERCISES, 7, now).current).toEqual(data);
    expect(state).toEqual(before);
    state.workouts.at(-1)!.exercises[0].sets[0].reps = 12;
    data = weeklyWorkCapacity(state, EXERCISES, 28, now).current;
    expect(data.change).toBeCloseTo(20);
  });
  it("pauses percentage comparisons around pain-limited and lighter weeks while retaining actual light-week work", () => {
    const state = initialState();
    state.workouts = [
      session(
        3,
        { bench: [[100, 10]] },
        {
          injury: {
            area: "Shoulder",
            notes: "",
            cutShort: true,
            excludeFromPerformance: true,
          },
        },
      ),
      session(
        10,
        { bench: [[50, 10]] },
        {
          programContext: {
            id: "light",
            name: "Light",
            week: 1,
            label: "Light",
            loadPercent: 50,
            setsPercent: 100,
          },
        },
      ),
      session(9, { bench: [[500, 10]] }, { sample: true }),
      session(11, { bench: [[500, 10]] }),
    ];
    const data = weeklyWorkCapacity(state, EXERCISES, 28, now).current;
    expect(data.current.volume).toBe(500);
    expect(data.baseline.volume).toBe(0);
    expect(data.baseline.excluded).toBe(1);
    expect(data.current.lighter).toBe(1);
    expect(data.change).toBeNull();
  });
  it("starts a new zero-work week on Sunday without calling missing logs a decline or manufacturing a baseline", () => {
    const state = initialState();
    state.workouts = [session(7, { bench: [[100, 10]] })];
    const data = weeklyWorkCapacity(
      state,
      EXERCISES,
      7,
      new Date("2026-11-08T22:00:00Z"),
    );
    expect(data.current.start).toBe("2026-11-08");
    expect(data.current.end).toBe("2026-11-08");
    expect(data.current.current.volume).toBe(0);
    expect(data.current.baseline.volume).toBe(0);
    expect(data.current.change).toBeNull();
    expect(
      data.weeks.find((week) => week.start === "2026-11-01")!.current.volume,
    ).toBe(1000);
  });
});
