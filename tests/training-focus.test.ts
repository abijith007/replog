import { describe, it, expect } from "vitest";
import { initialState, EXERCISES } from "../src/lib/exercises";
import type { Workout, WorkoutExercise } from "../src/lib/model";
import { trainingFocus } from "../src/lib/training-focus";
import { addDays } from "../src/lib/planning";
import { localDate } from "../src/lib/training";
const now = new Date(2026, 9, 23, 12);
function exercise(id = "bench", reps = 8, weight = 60): WorkoutExercise {
  return {
    exerciseId: id,
    notes: "Actual notes",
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
  ago: number,
  reps = 8,
  entries = [exercise("bench", reps)],
): Workout {
  const date = addDays(localDate(now), -ago);
  return {
    id: crypto.randomUUID(),
    name: "Push",
    routineId: "upper-a",
    startedAt: new Date(date + "T09:00:00").toISOString(),
    completedAt: new Date(date + "T10:00:00").toISOString(),
    duration: 3600,
    notes: "Actual notes",
    exercises: entries,
  };
}
function state() {
  const s = initialState();
  s.routines[0].exercises = [
    { exerciseId: "bench", sets: 3, repMin: 8, repMax: 12, rest: 0, notes: "" },
  ];
  return s;
}
const focus = (s: ReturnType<typeof initialState>, days: 28 | 56 | 84 = 28) =>
  trainingFocus(s, EXERCISES, days, now);
describe("actionable training focus", () => {
  it("keeps a new account empty and gives one real log a factual baseline", () => {
    const s = state();
    expect(focus(s).priorities).toEqual([]);
    s.workouts = [workout(1)];
    expect(focus(s)).toMatchObject({ trainingDays: 1, sets: 3 });
    expect(focus(s).priorities.map((f) => f.kind)).toEqual(["baseline"]);
  });
  it("ranks a consistent downward rep trend for review without inventing a cause", () => {
    const s = state();
    s.workouts = [workout(1, 6), workout(8, 7), workout(15, 8)];
    const finding = focus(s).priorities[0];
    expect(finding.id).toBe("decline-bench");
    expect(finding.evidence).toHaveLength(3);
    expect(finding.detail).toContain("24 to 21 to 18");
    expect(finding.suggestedWeight).toBeUndefined();
  });
  it("distinguishes repeating below the goal from meeting a saved rep target", () => {
    const s = state();
    s.workouts = [workout(1), workout(8), workout(15)];
    expect(focus(s).priorities[0].id).toBe("repeat-bench");
    s.workouts = [workout(1, 12), workout(8, 12), workout(15, 12)];
    expect(focus(s).priorities[0]).toMatchObject({
      id: "progress-bench",
      weight: 60,
      suggestedWeight: 62.5,
    });
    expect(focus(s).priorities.some((f) => f.id === "repeat-bench")).toBe(
      false,
    );
    s.workouts[0].exercises[0].sets[0].rpe = 10;
    expect(focus(s).priorities.some((f) => f.kind === "progress")).toBe(true);
  });
  it("prioritizes a downward trend even if the latest sets still meet a saved target", () => {
    const s = state();
    s.workouts = [workout(1, 12), workout(8, 13), workout(15, 14)];
    expect(focus(s).priorities[0].id).toBe("decline-bench");
    expect(focus(s).priorities[0].suggestedWeight).toBeUndefined();
  });
  it("celebrates actual rep gains without mixing different loads or set counts", () => {
    const s = state();
    s.workouts = [workout(1, 10), workout(8, 9), workout(15, 8)];
    expect(focus(s).wins[0].title).toContain("+6 total reps");
    s.workouts[1].exercises[0].sets[0].weight = 50;
    expect(focus(s).wins).toEqual([]);
    expect(focus(s).priorities.some((f) => f.id === "repeat-bench")).toBe(
      false,
    );
  });
  it("does not treat deloads, warmups, samples, unfinished sets or future entries as a trend", () => {
    for (const change of [
      (w: Workout) => {
        w.sample = true;
      },
      (w: Workout) => {
        w.programContext = {
          id: "p",
          name: "Lighter week",
          week: 2,
          label: "Easy",
          loadPercent: 70,
          setsPercent: 100,
        };
      },
      (w: Workout) => {
        w.exercises[0].sets[0].kind = "warmup";
      },
      (w: Workout) => {
        w.exercises[0].sets.forEach((s) => (s.done = false));
      },
      (w: Workout) => {
        w.completedAt = new Date(2026, 9, 24, 12).toISOString();
      },
    ]) {
      const s = state();
      s.workouts = [workout(1), workout(8), workout(15)];
      change(s.workouts[1]);
      expect(focus(s).priorities.some((f) => f.id === "repeat-bench")).toBe(
        false,
      );
    }
  });
  it("respects the selected window and distinct dates, including split manual logs", () => {
    const s = state();
    s.workouts = [workout(1), workout(35), workout(42)];
    expect(focus(s, 28).priorities[0].kind).toBe("baseline");
    expect(focus(s, 56).priorities[0].id).toBe("repeat-bench");
    s.workouts = [workout(1), workout(1), workout(8)];
    s.workouts[0].entryMode = "manual";
    expect(focus(s).trainingDays).toBe(2);
    expect(focus(s).priorities[0].kind).toBe("baseline");
  });
  it("highlights unlogged calf/forearm work only when it is in the plan and enough days exist", () => {
    const s = state();
    s.routines = [
      s.routines[0],
      {
        ...s.routines[0],
        id: "accessories",
        name: "Calves & forearms",
        exercises: ["calf", "db-wrist-curl"].map((exerciseId) => ({
          exerciseId,
          sets: 3,
          repMin: 10,
          repMax: 15,
          rest: 0,
          notes: "",
        })),
      },
    ];
    s.workouts = [1, 5, 9, 13].map((day) =>
      workout(day, 8, [exercise(), exercise("row")]),
    );
    const result = focus(s);
    expect(result.priorities.find((f) => f.kind === "coverage")).toMatchObject({
      routineId: "accessories",
    });
    expect(result.coverage.find((m) => m.muscle === "Calves")).toMatchObject({
      sets: 0,
      planned: true,
    });
    expect(result.coverage.find((m) => m.muscle === "Forearms")).toMatchObject({
      sets: 0,
      planned: true,
    });
    s.workouts.pop();
    expect(focus(s).priorities.some((f) => f.kind === "coverage")).toBe(false);
  });
  it("includes logged zero-step days but never substitutes zero for unlogged days", () => {
    const s = state();
    s.settings.dailyStepGoal = 10000;
    s.dailySteps = Array.from({ length: 7 }, (_, i) => ({
      date: addDays(localDate(now), -i),
      steps: i === 0 ? 12000 : 0,
    }));
    expect(
      focus(s).priorities.find((f) => f.kind === "steps")?.detail,
    ).toContain("1 of 7 logged days");
    s.dailySteps.pop();
    expect(focus(s).priorities.some((f) => f.kind === "steps")).toBe(false);
  });
  it("does not treat optional variations as mandatory muscle coverage", () => {
    const s = state();
    s.routines = [s.routines[0]];
    s.routines[0].variations = [
      {
        id: "optional",
        name: "Grip option",
        exercises: [
          {
            exerciseId: "db-wrist-curl",
            sets: 3,
            repMin: 10,
            repMax: 15,
            rest: 0,
            notes: "",
          },
        ],
      },
    ];
    s.workouts = [1, 5, 9, 13].map((day) =>
      workout(day, 8, [exercise(), exercise("row")]),
    );
    expect(focus(s).priorities.some((f) => f.kind === "coverage")).toBe(false);
    expect(focus(s).coverage.some((m) => m.muscle === "Forearms")).toBe(false);
  });
  it("separates cardio minutes and ignores unfinished movements in the baseline", () => {
    const s = state();
    const cardio = { ...exercise("run"), tracking: "cardio" as const };
    cardio.sets = [{ ...cardio.sets[0], duration: 1200, reps: 0, weight: 0 }];
    const unfinished = exercise("row");
    unfinished.sets.forEach((row) => {
      row.done = false;
    });
    s.workouts = [workout(1, 8, [exercise(), cardio, unfinished])];
    const result = focus(s);
    expect(result).toMatchObject({
      sets: 3,
      cardioMinutes: 20,
      trainingDays: 1,
    });
    expect(result.priorities[0].detail).toContain(
      "4 logged working entries across 2 movements",
    );
  });
  it("flags absent recent logs without claiming a skipped workout and uses exact consecutive weeks", () => {
    const s = state();
    s.workouts = [workout(8), workout(15), workout(22)];
    const result = focus(s);
    expect(result.priorities[0]).toMatchObject({
      kind: "rhythm",
      title: "Your last seven days have no workout logs",
    });
    expect(result.weeks.map((w) => w.days)).toEqual([1, 1, 1, 0]);
    expect(result.priorities[0].next).toContain(
      "log a workout you already completed",
    );
  });
  it("limits priorities to three and never changes stored data or canonical loads", () => {
    const s = state();
    s.workouts = [
      workout(1, 6, [exercise("bench", 6), exercise("row", 6)]),
      workout(8, 7, [exercise("bench", 7), exercise("row", 7)]),
      workout(15, 8, [exercise("bench", 8), exercise("row", 8)]),
      workout(20),
    ];
    const before = JSON.stringify(s),
      original = focus(s);
    expect(original.priorities.length).toBeLessThanOrEqual(3);
    expect(JSON.stringify(s)).toBe(before);
    s.settings.reportUnit = "lb";
    s.settings.unit = "lb";
    expect(focus(s)).toEqual(original);
  });
});
