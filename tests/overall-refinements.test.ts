import { pairedTrend } from "../src/lib/paired-trend";
import { describe, it, expect, vi, afterEach } from "vitest";
import { initialState, EXERCISES } from "../src/lib/exercises";
import type { Workout } from "../src/lib/model";
import { stateSchema } from "../src/lib/model";
import { overallBodyweightStrength } from "../src/lib/overall-strength";
import { bodyweightStrength } from "../src/lib/bodyweight-strength";
import { sessionPerformance } from "../src/lib/session-performance";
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
import { editWorkoutDraft, saveWorkoutEdit } from "../src/lib/workout-history";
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
  it("keeps chart baselines stable while exploring dates and skips stale weight comparisons", () => {
    const state = initialState();
    state.workouts = [
      session("2026-10-01", { bench: 50 }),
      session("2026-10-04", { bench: 55 }),
      session("2026-10-20", { bench: 55 }),
    ];
    state.measurements = [weight("2026-10-01",80), weight("2026-10-04",78)];
    const series = overallBodyweightStrength(state, EXERCISES, 84, now);
    const selected = pairedTrend(series, "2026-10-04");
    expect(selected.lines).toEqual(pairedTrend(series).lines);
    expect(selected.strengthChange).toBeCloseTo(10);
    expect(selected.weightChange).toBeCloseTo(-2.5);
    expect(selected.relative).toBeCloseTo((1.1 / 0.975 - 1) * 100);
    expect(pairedTrend(series).relative).toBeNull();
    expect(pairedTrend(series, "2026-10-01").lifts).toEqual([]);
  });
  it("uses one strength-set rule across charts and comparisons while keeping drop-set work", () => {
    const state = initialState();
    state.workouts = [
      session("2026-10-01", { bench: 50 }),
      session("2026-10-04", { bench: 50 }),
    ];
    const drop = {
      ...state.workouts[1].exercises[0].sets[0],
      id: "drop",
      kind: "drop" as const,
      weight: 100,
    };
    state.workouts[1].exercises[0].sets.push(drop);
    const overall = overallBodyweightStrength(state, EXERCISES, 84, now);
    expect(overall.strengthChange).toBeCloseTo(0);
    expect(overall.strengthAverageChange).toBeCloseTo(0);
    expect(
      bodyweightStrength(state, EXERCISES, "bench", 84, now).strengthChange,
    ).toBeCloseTo(0);
    const sessionResult = sessionPerformance(state, EXERCISES, now)[0];
    expect(sessionResult.bestSetChange).toBeCloseTo(0);
    expect(sessionResult.current.volume).toBe(900);
    expect(sessionResult.volumeChange).toBeCloseTo(200);
    expect(overall.strength.at(-1)!.averageCoverage[0].observations).toBe(2);
    expect(overall.strength.at(-1)!.averageCoverage[0].dates).toEqual([
      "2026-10-01",
      "2026-10-04",
    ]);
  });
  it("averages three recorded dates equally and keeps the recorded result visible", () => {
    const state = initialState();
    state.workouts = [100, 100, 110, 112].map((load, index) =>
      session(`2026-10-${String(index + 1).padStart(2, "0")}`, { bench: load }),
    );
    const data = overallBodyweightStrength(state, EXERCISES, 84, now);
    expect(data.strength[2].index).toBeCloseTo(110);
    expect(data.strength[2].averageIndex).toBeCloseTo(103.333333);
    expect(data.strengthChange).toBeCloseTo(12);
    expect(data.strengthAverageChange).toBeCloseTo(7.333333);
    const early = overallBodyweightStrength(
      state,
      EXERCISES,
      84,
      new Date(2026, 9, 3, 20),
    );
    expect(early.strength).toEqual(data.strength.slice(0, 3));
    state.workouts.at(-1)!.exercises[0].sets.push({
      ...state.workouts.at(-1)!.exercises[0].sets[0],
      id: "extra-set",
    });
    expect(
      overallBodyweightStrength(state, EXERCISES, 84, now)
        .strengthAverageChange,
    ).toBeCloseTo(7.333333);
    state.workouts.push(session("2026-10-29", { bench: 120 }));
    const later = overallBodyweightStrength(state, EXERCISES, 84, now);
    expect(later.cohort[0].averages.at(-1)?.observations).toBe(3);
    expect(later.strengthAverageChange).toBeCloseTo(14);
  });
  it("averages each lift before combining and does not reuse untrained days as observations", () => {
    const state = initialState();
    state.workouts = [
      session("2026-10-01", { bench: 100, row: 100 }),
      session("2026-10-02", { row: 110 }),
      session("2026-10-04", { row: 120 }),
      session("2026-10-07", { bench: 110 }),
    ];
    const data = overallBodyweightStrength(state, EXERCISES, 84, now);
    expect(data.strengthChange).toBeCloseTo(15);
    expect(data.strengthAverageChange).toBeCloseTo(7.5);
    expect(
      data.cohort
        .find((lift) => lift.id === "bench")!
        .averages.map((point) => point.observations),
    ).toEqual([1, 2]);
    expect(
      overallBodyweightStrength(state, EXERCISES, 14, now)
        .strengthAverageChange,
    ).toBe(data.strengthAverageChange);
    state.workouts.push(session("2026-11-10", { bench: 120 }));
    const restarted = overallBodyweightStrength(
      state,
      EXERCISES,
      84,
      new Date(2026, 10, 10, 20),
    );
    expect(
      restarted.cohort.find((lift) => lift.id === "bench")!.averages.at(-1)
        ?.observations,
    ).toBe(1);
    expect(restarted.strength.at(-1)!.segment).toBeGreaterThan(0);
  });
  const balanced = () => {
    const state = initialState();
    state.workouts = [1, 4, 7, 10, 13, 16].map((day, i) =>
      session(
        `2026-10-${String(day).padStart(2, "0")}`,
        i < 3
          ? { bench: 50, row: 100, squat: 100 }
          : { bench: 55, row: 120, squat: 110 },
      ),
    );
    state.measurements = [
      weight("2026-09-28", 80),
      weight("2026-09-29", 80),
      weight("2026-09-30", 80),
      weight("2026-10-24", 79),
      weight("2026-10-26", 79),
      weight("2026-10-29", 79),
    ];
    return state;
  };
  it("uses raw best sets, balanced regions and a stable first-session baseline across filters", () => {
    const state = balanced(),
      before = structuredClone(state);
    const data = overallBodyweightStrength(state, EXERCISES, 84, now);
    expect(data.baselineDate).toBe("2026-10-01");
    expect(data.strength.map((p) => p.index)).toEqual([
      100,
      100,
      100,
      expect.any(Number),
      expect.any(Number),
      expect.any(Number),
    ]);
    expect(data.strengthChange).toBeCloseTo(13.333333);
    for (const point of data.strength) {
      expect(
        point.contributors.reduce((sum, row) => sum + row.contribution, 0),
      ).toBeCloseTo(point.change ?? 0);
      expect(
        point.drivers.reduce((sum, row) => sum + row.contribution, 0),
      ).toBeCloseTo(point.index - 100);
    }
    expect(
      data.strength.some((point) =>
        point.contributors.some(
          (row) => row.name === "Barbell Row" && row.change > 0,
        ),
      ),
    ).toBe(true);
    expect(data.comparisonWeightChange).toBeCloseTo(-1.25);
    expect(data.confidence).toBe("Supported trend");
    expect(data.headline).toBe("Getting stronger while getting lighter");
    const cropped = overallBodyweightStrength(state, EXERCISES, 14, now);
    expect(cropped.baselineDate).toBe(data.baselineDate);
    expect(cropped.strengthChange).toBe(data.strengthChange);
    expect(cropped.headline).toBe(data.headline);
    expect(cropped.strength).toEqual(
      data.strength.filter((p) => p.date >= cropped.start),
    );
    expect(state).toEqual(before);
  });
  it("anchors chart weight to the strength baseline week instead of an unrelated older weigh-in", () => {
    const state = balanced();
    state.measurements.unshift(weight("2026-08-01", 100));
    const data = overallBodyweightStrength(state, EXERCISES, 28, now);
    expect(data.weightBaselineDate).toBe(data.baselineDate);
    expect(data.weightBaselineDays).toBe(3);
    expect(data.weightBaseline).toBe(80);
    expect(data.weightChange).toBeCloseTo(-1.25);
    const cropped = overallBodyweightStrength(state, EXERCISES, 14, now);
    expect(cropped.weightBaseline).toBe(data.weightBaseline);
    expect(cropped.weightChange).toBe(data.weightChange);
    state.measurements = [weight("2026-10-20", 80), weight("2026-10-29", 79)];
    const separate = overallBodyweightStrength(state, EXERCISES, 28, now);
    expect(separate.baselineDate).toBe("2026-10-01");
    expect(separate.weightBaselineDate).toBe("2026-10-20");
    expect(separate.weightBaselineDays).toBe(1);
  });
  it("shows an exceptional recorded set immediately without inflating it for extra sets or weight loss", () => {
    const state = balanced();
    state.workouts = state.workouts.slice(0, 3);
    const outlier = session("2026-10-10", { bench: 500, row: 100, squat: 100 });
    outlier.exercises[0].sets.push({
      ...outlier.exercises[0].sets[0],
      id: "extra",
    });
    state.workouts.push(outlier);
    const data = overallBodyweightStrength(state, EXERCISES, 84, now);
    expect(data.strengthChange).toBeCloseTo(300);
    expect(data.strength.at(-1)!.lifts[0].change).toBeCloseTo(900);
    outlier.exercises[0].sets.pop();
    state.measurements = [];
    expect(
      overallBodyweightStrength(state, EXERCISES, 84, now).strengthChange,
    ).toBeCloseTo(300);
  });
  it("withholds an overall verdict when legs or comparable observations are missing", () => {
    const state = balanced();
    state.workouts.forEach(
      (w) =>
        (w.exercises = w.exercises.filter((e) => e.exerciseId !== "squat")),
    );
    const data = overallBodyweightStrength(state, EXERCISES, 84, now);
    expect(data.confidence).toBe("Limited coverage");
    expect(data.missingRegions).toEqual(["Legs"]);
    expect(data.enoughStrength).toBe(false);
    state.workouts = state.workouts.slice(0, 2);
    const early = overallBodyweightStrength(state, EXERCISES, 84, now);
    expect(early.strength).toHaveLength(2);
    expect(early.strengthChange).toBe(0);
    expect(early.enoughStrength).toBe(false);
  });
  it("recalculates corrected history, without using future observations in older points", () => {
    const state = balanced();
    const early = overallBodyweightStrength(
      state,
      EXERCISES,
      84,
      new Date(2026, 9, 10, 20),
    );
    const data = overallBodyweightStrength(state, EXERCISES, 84, now);
    expect(data.strength.filter((p) => p.date <= "2026-10-10")).toEqual(
      early.strength,
    );
    for (const workout of state.workouts.slice(3)) {
      const draft = editWorkoutDraft(workout);
      draft.exercises.forEach(
        (e) => (e.sets[0].weight = e.exerciseId === "bench" ? 50 : 100),
      );
      Object.assign(state, saveWorkoutEdit(state, workout.id, draft, now));
    }
    expect(
      overallBodyweightStrength(state, EXERCISES, 84, now).strengthChange,
    ).toBeCloseTo(0);
  });
  it("excludes pain-limited, sample, future, warm-up and over-12-rep results", () => {
    const state = balanced();
    const expected = overallBodyweightStrength(state, EXERCISES, 84, now);
    const limited = session("2026-10-20", { bench: 1, row: 1, squat: 1 });
    limited.injury = {
      area: "Test",
      notes: "Test context",
      cutShort: true,
      excludeFromPerformance: true,
    };
    const highReps = session("2026-10-22", { bench: 500 });
    highReps.exercises[0].sets[0].reps = 13;
    const warmup = session("2026-10-23", { bench: 500 });
    warmup.exercises[0].sets[0].kind = "warmup";
    state.workouts.push(
      limited,
      highReps,
      warmup,
      { ...session("2026-10-21", { bench: 500 }), sample: true },
      session("2026-10-30", { bench: 500 }),
    );
    const data = overallBodyweightStrength(state, EXERCISES, 84, now);
    expect(data.strengthChange).toBe(expected.strengthChange);
    expect(data.strengthAverageChange).toBe(expected.strengthAverageChange);
    expect(data.injuryEvents).toHaveLength(1);
  });
  it("breaks stale comparisons and does not inflate the index when a new lift joins", () => {
    const state = balanced();
    state.workouts.push(
      ...[18, 21, 24].map((day) =>
        session(`2026-10-${day}`, { deadlift: 400 }),
      ),
    );
    expect(
      overallBodyweightStrength(state, EXERCISES, 84, now).strengthChange,
    ).toBeCloseTo(13.333333);
    const stale = overallBodyweightStrength(
      state,
      EXERCISES,
      84,
      new Date(2026, 11, 1),
    );
    expect(stale.strengthChange).toBeNull();
    expect(stale.enoughStrength).toBe(false);
    expect(stale.confidence).toBe("No recent comparisons");
    expect(stale.baselineDate).toBe("2026-10-01");
  });
  it("uses the second session immediately and keeps different gyms separate", () => {
    const state = initialState();
    const first = session("2026-10-01", { bench: 50 });
    first.gymId = "gym-a";
    const otherGym = session("2026-10-04", { bench: 100 });
    otherGym.gymId = "gym-b";
    const second = session("2026-10-07", { bench: 55 });
    second.gymId = "gym-a";
    state.workouts = [first, otherGym, second];
    const data = overallBodyweightStrength(state, EXERCISES, 84, now);
    expect(data.strength.map((point) => point.index)).toEqual([
      100,
      100,
      expect.any(Number),
    ]);
    const lift = data.strength.at(-1)!.lifts[0];
    expect(lift.previous?.weight).toBe(50);
    expect(lift.current.weight).toBe(55);
    expect(lift.change).toBeCloseTo(10);
    expect(data.strength.at(-1)!.contributors[0].change).toBeCloseTo(10);
    state.workouts = [first, second];
    expect(
      overallBodyweightStrength(state, EXERCISES, 84, now).strengthChange,
    ).toBeCloseTo(10);
    second.exercises[0].sets[0].reps = 12;
    expect(
      overallBodyweightStrength(state, EXERCISES, 84, now).strengthChange,
    ).toBeCloseTo(28.333333);
  });
  it("requires three weigh-in days in both windows and treats small strength changes as steady", () => {
    const state = balanced();
    state.workouts
      .slice(3)
      .forEach((w) =>
        w.exercises.forEach(
          (e) => (e.sets[0].weight = e.exerciseId === "bench" ? 50.5 : 101),
        ),
      );
    let data = overallBodyweightStrength(state, EXERCISES, 84, now);
    expect(data.headline).toBe("Getting lighter while maintaining strength");
    state.measurements = state.measurements.slice(-1);
    data = overallBodyweightStrength(state, EXERCISES, 84, now);
    expect(data.comparisonWeightChange).toBeNull();
    expect(data.headline).toBe("Your overall strength is holding steady");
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
