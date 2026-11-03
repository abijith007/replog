import { describe, expect, it } from "vitest";
import { EXERCISES, initialState } from "../src/lib/exercises";
import {
  stateSchema,
  type Workout,
  type WorkoutExercise,
} from "../src/lib/model";
import {
  insightHistory,
  sessionSuggestion,
  startSuggestedSession,
  suggestedSession,
  trainingInsights,
} from "../src/lib/insights";
import { applyFiveDaySplit } from "../src/lib/flexible-routines";
import { createManualDraft } from "../src/lib/manual-workouts";
import { makeDraft } from "../src/lib/training";
import {
  buildPlan,
  changeSession,
  nextPlannedSession,
} from "../src/lib/planning";
const now = new Date(2026, 9, 22, 12);
function entry(id = "bench", reps = 8, weight = 60): WorkoutExercise {
  return {
    exerciseId: id,
    notes: "Actual session note",
    target: { sets: 3, repMin: 6, repMax: 8, rest: 90 },
    sets: Array.from({ length: 3 }, () => ({
      id: crypto.randomUUID(),
      weight,
      reps,
      rpe: 8,
      kind: "normal",
      done: true,
    })),
  };
}
function workout(
  day: number,
  reps = 8,
  options: Partial<Workout> = {},
): Workout {
  return {
    id: crypto.randomUUID(),
    name: "Upper",
    routineId: "upper-a",
    startedAt: new Date(2026, 9, day, 9).toISOString(),
    completedAt: new Date(2026, 9, day, 10).toISOString(),
    duration: 3600,
    notes: "",
    exercises: [entry("bench", reps)],
    ...options,
  };
}
const movement = (s: ReturnType<typeof initialState>) =>
  trainingInsights(s, EXERCISES, now).movements.find(
    (m) => m.exercise.id === "bench",
  );
describe("explainable training insights", () => {
  it("does not invent evidence or starting loads for a new account", () => {
    const s = initialState();
    expect(trainingInsights(s, EXERCISES, now).history).toEqual([]);
    expect(
      sessionSuggestion(s, "upper-a", "last-session", now)?.items[0]
        .progression,
    ).toMatchObject({ mode: "baseline", weight: 0 });
  });
  it("excludes samples, unfinished-only logs, future starts and future completions", () => {
    const s = initialState();
    const real = workout(20);
    const incomplete = workout(19);
    incomplete.exercises[0].sets.forEach((x) => (x.done = false));
    s.workouts = [
      real,
      workout(21, 8, { sample: true }),
      workout(23),
      workout(21, 8, { completedAt: new Date(2026, 9, 23).toISOString() }),
      incomplete,
    ];
    expect(insightHistory(s, now)).toEqual([real]);
  });
  it("detects reps building from three distinct days regardless of input order", () => {
    const s = initialState();
    s.workouts = [workout(15, 7), workout(8, 6), workout(21, 8)];
    expect(movement(s)).toMatchObject({
      pattern: "building",
      totals: [24, 21, 18],
      sets: 3,
      weight: 60,
    });
  });
  it("describes repeated reps without diagnosing a plateau", () => {
    const s = initialState();
    s.workouts = [workout(8), workout(15), workout(21)];
    expect(movement(s)?.pattern).toBe("repeating");
  });
  it("does not conflate varying loads, set counts, drops, warmups or unweighted movements", () => {
    for (const alter of [
      (e: WorkoutExercise) => {
        e.sets[0].weight = 50;
      },
      (e: WorkoutExercise) => {
        e.sets.pop();
      },
      (e: WorkoutExercise) => {
        e.sets[0].kind = "drop";
      },
      (e: WorkoutExercise) => {
        e.sets[0].kind = "warmup";
      },
      (e: WorkoutExercise) => {
        e.sets.forEach((x) => (x.weight = 0));
      },
    ]) {
      const s = initialState();
      s.workouts = [workout(21), workout(15), workout(8)];
      alter(s.workouts[1].exercises[0]);
      expect(movement(s)?.pattern).toBeNull();
    }
  });
  it("needs three recent training days and does not bridge an exercise swap", () => {
    const s = initialState();
    s.workouts = [
      workout(21),
      workout(21, 8, { startedAt: new Date(2026, 9, 21, 8).toISOString() }),
      workout(15),
      workout(8, 8, { exercises: [entry("incline-db")] }),
    ];
    expect(movement(s)?.pattern).toBeNull();
    s.workouts.push(
      workout(8, 8, {
        startedAt: new Date(2026, 0, 1).toISOString(),
        completedAt: new Date(2026, 0, 1, 10).toISOString(),
      }),
    );
    expect(movement(s)?.entries.length).toBe(2);
  });
  it("includes manual logs, excludes warmups from coverage and counts completed weeks in local time", () => {
    const s = initialState();
    const w = workout(12, 8, { entryMode: "manual" });
    w.exercises[0].sets.push({
      ...w.exercises[0].sets[0],
      id: crypto.randomUUID(),
      kind: "warmup",
    });
    s.workouts = [w, workout(21)];
    const i = trainingInsights(s, EXERCISES, now);
    expect(i.weeks.map((w) => w.count)).toEqual([0, 0, 0, 1]);
    expect(i.coverage.Chest).toBe(6);
  });
  it("keeps analysis and canonical loads identical when display preferences change", () => {
    const s = initialState();
    s.workouts = [workout(8), workout(15), workout(21)];
    const before = movement(s);
    s.settings.unit = "lb";
    s.settings.reportUnit = "lb";
    expect(movement(s)).toEqual(before);
    expect(
      sessionSuggestion(s, "upper-a", "routine", now)?.items[0].progression
        .weight,
    ).toBe(62.5);
  });
  it("shows early comparisons for varying loads without inventing a rep trend", () => {
    const s = initialState();
    const latest = workout(21),
      prior = workout(18);
    latest.exercises[0].sets.forEach((set, i) => {
      set.weight = 45 + i * 5;
      set.reps = 8;
    });
    prior.exercises[0].sets.forEach((set, i) => {
      set.weight = 35 + i * 5;
      set.reps = 6;
    });
    latest.exercises[0].sets.push({
      ...latest.exercises[0].sets[0],
      id: "warmup",
      kind: "warmup",
      weight: 10,
    });
    s.workouts = [prior, latest, workout(20, 8, { sample: true }), workout(23)];
    const insight = trainingInsights(s, EXERCISES, now);
    expect(movement(s)?.pattern).toBeNull();
    expect(movement(s)?.snapshots).toEqual([
      { workout: latest, sets: 3, reps: 24, minLoad: 45, maxLoad: 55 },
      { workout: prior, sets: 3, reps: 18, minLoad: 35, maxLoad: 45 },
    ]);
    expect(insight.activity).toMatchObject({
      workouts: 2,
      days: 2,
      sets: 6,
      muscles: 1,
      cardioMinutes: 0,
    });
  });
  it("shows lighter program sessions as actual history while excluding them from rep-pattern labels", () => {
    const s = initialState();
    const latest = workout(21);
    latest.programContext = {
      id: "lighter",
      name: "Lighter program",
      week: 1,
      label: "Lighter week",
      loadPercent: 80,
      setsPercent: 80,
    };
    s.workouts = [latest];
    expect(movement(s)).toMatchObject({
      pattern: null,
      entries: [],
      snapshots: [{ workout: latest, sets: 3, reps: 24 }],
    });
  });
  it("provides a zero-added-load bodyweight baseline and counts split sessions as one training day", () => {
    const s = initialState();
    const first = workout(21, 8, { exercises: [entry("pullup", 8, 0)] });
    const second = workout(21, 8, { exercises: [entry("bench")] });
    s.workouts = [first, second];
    const insight = trainingInsights(s, EXERCISES, now);
    expect(
      insight.movements.find((m) => m.exercise.id === "pullup"),
    ).toMatchObject({
      pattern: null,
      snapshots: [{ sets: 3, reps: 24, minLoad: 0, maxLoad: 0 }],
    });
    expect(insight.activity).toMatchObject({
      workouts: 2,
      days: 1,
      sets: 6,
      muscles: 2,
    });
  });
  it("honors Monday/Thursday rest and calendar moves rather than inventing a different split", () => {
    const s = applyFiveDaySplit(initialState(), now);
    const next = suggestedSession(s, now)!;
    expect(next.date).toBe("2026-10-23");
    expect(next.routine.name).toBe("Legs");
    const occurrence = nextPlannedSession(s, now)!;
    const moved = changeSession(s, occurrence, "2026-10-24");
    expect(suggestedSession(moved, now)?.routine.name).toBe("Legs");
  });
  it("rotates by oldest real routine log only when there is no calendar plan", () => {
    const s = initialState();
    s.routines = s.routines.slice(0, 2).map((r) => ({ ...r, days: [] }));
    s.workouts = [workout(21)];
    expect(suggestedSession(s, now)?.routine.id).toBe(s.routines[1].id);
  });
  it("reuses the latest actual lineup and frozen targets, with each movement's own load", () => {
    const s = initialState();
    s.workouts = [
      workout(15),
      workout(21, 8, { exercises: [entry("incline-db", 7, 18)] }),
    ];
    const before = structuredClone(s);
    const next = startSuggestedSession(s, "upper-a", "last-session", now);
    expect(next.draft?.exercises.map((e) => e.exerciseId)).toEqual([
      "incline-db",
    ]);
    expect(next.draft?.exercises[0].target).toEqual({
      sets: 3,
      repMin: 6,
      repMax: 8,
      rest: 90,
    });
    expect(
      next.draft?.exercises[0].sets.every(
        (x) => x.weight === 18 && !x.done && x.rpe === null,
      ),
    ).toBe(true);
    expect(next.draft?.notes).toBe("");
    expect(next.draft?.exercises[0].notes).toBe("");
    expect(s).toEqual(before);
    expect(next.routines).toEqual(before.routines);
    expect(stateSchema.safeParse(next).success).toBe(true);
  });
  it("can choose the saved template instead of last week's movements", () => {
    const s = initialState();
    s.workouts = [workout(21, 8, { exercises: [entry("incline-db")] })];
    expect(
      startSuggestedSession(s, "upper-a", "routine", now).draft?.exercises.map(
        (e) => e.exerciseId,
      ),
    ).toEqual(s.routines[0].exercises.map((e) => e.exerciseId));
  });
  it("never replaces a live draft and leaves a separate manual entry intact", () => {
    const s = initialState();
    s.manualDraft = createManualDraft(s);
    const next = startSuggestedSession(s, "upper-a", "routine", now);
    expect(next.manualDraft).toBe(s.manualDraft);
    s.draft = makeDraft(s, "lower-a");
    expect(startSuggestedSession(s, "upper-a", "last-session", now)).toBe(s);
  });
  it("links the reviewed calendar occurrence when deliberately starting early", () => {
    const s = applyFiveDaySplit(initialState(), now);
    const next = suggestedSession(s, now)!;
    const started = startSuggestedSession(s, next.routine.id, "routine", now);
    expect(started.draft?.plannedSessionId).toBe(next.plannedSessionId);
    expect(
      buildPlan(started, undefined, now).sessions.find(
        (p) => p.id === next.plannedSessionId,
      ),
    ).toMatchObject({ status: "active", date: "2026-10-22" });
    expect(started.routines).toEqual(s.routines);
  });
  it("links the selected occurrence when starting on its planned date", () => {
    const friday = new Date(2026, 9, 23, 10);
    const s = applyFiveDaySplit(initialState(), now);
    const next = suggestedSession(s, friday)!;
    expect(
      startSuggestedSession(s, next.routine.id, "routine", friday).draft
        ?.plannedSessionId,
    ).toBe(next.plannedSessionId);
  });
  it("does not use zero-rep-only movements as load evidence", () => {
    const s = initialState();
    s.workouts = [
      workout(21, 8, {
        exercises: [entry("bench", 0, 100), entry("row", 8, 40)],
      }),
    ];
    expect(
      sessionSuggestion(s, "upper-a", "routine", now)?.items[0].progression
        .mode,
    ).toBe("baseline");
  });
});
