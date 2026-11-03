import { it, expect } from "vitest";
import { initialState, EXERCISES } from "../src/lib/exercises";
import type { Workout } from "../src/lib/model";
import {
  periodAnalysis,
  muscleExerciseLogs,
  weeklyMuscleAnalysis,
  profileSummary,
  workoutRecords,
} from "../src/lib/training-overview";
import { trainingFocus } from "../src/lib/training-focus";
const now = new Date(2026, 9, 24, 15);
function workout(date: Date, weight = 60, reps = 8): Workout {
  return {
    id: crypto.randomUUID(),
    name: "Upper",
    routineId: null,
    notes: "",
    startedAt: date.toISOString(),
    completedAt: new Date(date.getTime() + 1800000).toISOString(),
    duration: 1800,
    exercises: [
      {
        exerciseId: "bench",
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
it("compares exact equal local-day windows and excludes samples, future and incomplete sets", () => {
  const s = initialState(),
    today = workout(new Date(2026, 9, 24, 10)),
    prior = workout(new Date(2026, 8, 30, 10));
  s.workouts = [
    today,
    prior,
    { ...today, id: "sample", sample: true },
    workout(new Date(2026, 9, 25, 10)),
  ];
  today.exercises[0].sets.push(
    { ...today.exercises[0].sets[0], id: "warm", weight: 200, kind: "warmup" },
    { ...today.exercises[0].sets[0], id: "empty", done: false },
  );
  const seven = periodAnalysis(s, EXERCISES, 7, now);
  expect(seven.from).toBe("2026-10-18");
  expect(seven.priorFrom).toBe("2026-10-11");
  expect(seven.current).toMatchObject({
    workouts: 1,
    days: 1,
    sets: 1,
    reps: 8,
    volume: 480,
    duration: 30,
  });
  expect(seven.previous.workouts).toBe(0);
  const four = periodAnalysis(s, EXERCISES, 28, now);
  expect(four.current.workouts).toBe(2);
  expect(four.buckets.reduce((n, b) => n + b.sets, 0)).toBe(four.current.sets);
  expect(four.muscles.find((m) => m.muscle === "Chest")?.current).toBe(2);
});
it("year buckets include each day once across month boundaries, including partial months", () => {
  const s = initialState();
  s.workouts = [
    workout(new Date(2026, 9, 24, 10)),
    workout(new Date(2025, 9, 25, 10)),
    workout(new Date(2026, 1, 28, 10)),
  ];
  const result = periodAnalysis(s, EXERCISES, 365, now);
  expect(result.buckets[0].from).toBe(result.from);
  expect(result.buckets.at(-1)?.through).toBe(result.through);
  expect(result.buckets.reduce((n, b) => n + b.workouts, 0)).toBe(3);
  expect(result.buckets).toHaveLength(13);
});
it("unknown durations stay missing; bodyweight reps count without invented body mass or volume", () => {
  const s = initialState(),
    w = workout(new Date(2026, 9, 24, 10), 0, 12);
  w.exercises[0].exerciseId = "pullup";
  w.durationRecorded = false;
  w.duration = 0;
  s.workouts = [w];
  expect(periodAnalysis(s, EXERCISES, 28, now).current).toMatchObject({
    workouts: 1,
    duration: 0,
    durationLogs: 0,
    volume: 0,
    sets: 1,
    reps: 12,
  });
  const planned = periodAnalysis(s, EXERCISES, 28, now).missing;
  expect(planned).toContain("Calves");
  expect(planned).not.toContain("Back");
});
it("records require a prior baseline and only actual working sets establish a record", () => {
  const prior = workout(new Date(2026, 9, 20, 10)),
    current = workout(new Date(2026, 9, 24, 10), 65, 6);
  const before = structuredClone([prior, current]);
  expect(workoutRecords(prior, [prior, current])).toEqual([]);
  expect(workoutRecords(current, [prior, current])).toMatchObject([
    { exerciseId: "bench", kind: "load" },
  ]);
  current.exercises[0].sets[0].weight = 60;
  current.exercises[0].sets[0].reps = 9;
  expect(workoutRecords(current, [prior, current])[0].kind).toBe("reps");
  current.exercises[0].sets[0].kind = "warmup";
  expect(workoutRecords(current, [prior, current])).toEqual([]);
  expect(prior).toEqual(before[0]);
});
it("weekly streaks allow the current week to be in progress and break across an unlogged full week", () => {
  const s = initialState();
  s.workouts = [
    workout(new Date(2026, 9, 13, 10)),
    workout(new Date(2026, 9, 6, 10)),
  ];
  expect(profileSummary(s, now)).toMatchObject({
    workouts: 2,
    trainingDays: 2,
    streak: 2,
  });
  s.workouts = [workout(new Date(2026, 8, 29, 10))];
  expect(profileSummary(s, now).streak).toBe(0);
  s.workouts.push({ ...workout(new Date(2026, 9, 24, 10)), sample: true });
  expect(profileSummary(s, now).workouts).toBe(1);
});

it("focus evidence respects the selected week/year and caps partial seven-day blocks at today", () => {
  const s = initialState();
  s.workouts = [
    workout(new Date(2026, 9, 24, 10)),
    workout(new Date(2026, 0, 1, 10)),
  ];
  const week = trainingFocus(s, EXERCISES, 7, now),
    year = trainingFocus(s, EXERCISES, 365, now);
  expect(week.workouts).toBe(1);
  expect(year.workouts).toBe(2);
  expect(year.weeks.at(-1)?.through).toBe(year.through);
  expect(year.weeks.reduce((n, w) => n + w.days, 0)).toBe(2);
});

it("the weekly human diagram includes Sunday through today, excludes samples and future logs, and does not follow a chart range", () => {
  const state = initialState();
  const sunday = workout(new Date(2026, 9, 18, 12));
  const monday = workout(new Date(2026, 9, 19, 12));
  const calf = workout(new Date(2026, 9, 24, 10));
  calf.exercises[0].exerciseId = "seated-calf";
  calf.exercises[0].sets.push({
    ...calf.exercises[0].sets[0],
    id: "warm",
    kind: "warmup",
  });
  state.workouts = [
    sunday,
    monday,
    calf,
    { ...monday, id: "sample-map", sample: true },
    workout(new Date(2026, 9, 25, 12)),
  ];
  const counts = weeklyMuscleAnalysis(state, EXERCISES, now).muscles;
  expect(counts.find((m) => m.muscle === "Chest")?.current).toBe(2);
  expect(counts.find((m) => m.muscle === "Calves")?.current).toBe(1);
  expect(counts.find((m) => m.muscle === "Forearms")?.current).toBe(0);
  expect(periodAnalysis(state, EXERCISES, 28, now).current.workouts).toBe(3);
  expect(
    weeklyMuscleAnalysis(state, EXERCISES, new Date(2026, 9, 25, 10)).current
      .workouts,
  ).toBe(0);
  expect(
    weeklyMuscleAnalysis(state, EXERCISES, new Date(2026, 9, 26, 15)).current
      .workouts,
  ).toBe(1);
});

it("muscle drill-down preserves actual sets and dates, matches the period, and includes timed working holds", () => {
  const state = initialState();
  const current = workout(new Date(2026, 9, 24, 10), 60, 8);
  current.exercises[0].sets.push(
    { ...current.exercises[0].sets[0], id: "second", weight: 65, reps: 6 },
    {
      ...current.exercises[0].sets[0],
      id: "warmup",
      kind: "warmup",
      weight: 20,
    },
    { ...current.exercises[0].sets[0], id: "unfinished", done: false },
    { ...current.exercises[0].sets[0], id: "empty-reps", reps: 0 },
  );
  const hold = {
    ...EXERCISES[0],
    id: "test-hold",
    name: "Timed hold",
    muscle: "Core" as const,
    timed: true,
  };
  current.exercises.push({
    exerciseId: hold.id,
    notes: "",
    target: { sets: 1, repMin: 1, repMax: 1, rest: 0, duration: 30 },
    sets: [
      {
        ...current.exercises[0].sets[0],
        id: "hold",
        reps: 0,
        duration: 30,
        weight: 0,
      },
    ],
  });
  state.workouts = [
    workout(new Date(2026, 9, 8, 10), 50),
    current,
    { ...current, id: "sample-copy", sample: true },
    workout(new Date(2026, 9, 25, 10), 200),
  ];
  const library = [...EXERCISES, hold],
    before = structuredClone(state);
  const analysis = periodAnalysis(state, library, 7, now);
  const chest = muscleExerciseLogs(analysis.history, library, "Chest");
  expect(chest).toHaveLength(1);
  expect(chest[0].workoutId).toBe(current.id);
  expect(chest[0].sets.map((row) => [row.weight, row.reps])).toEqual([
    [60, 8],
    [65, 6],
  ]);
  expect(
    muscleExerciseLogs(analysis.history, library, "Core")[0].sets[0].duration,
  ).toBe(30);
  expect(analysis.muscles.find((row) => row.muscle === "Core")?.current).toBe(
    1,
  );
  expect(muscleExerciseLogs(analysis.history, library, "Calves")).toEqual([]);
  expect(
    muscleExerciseLogs(
      periodAnalysis(state, library, 28, now).history,
      library,
      "Chest",
    ),
  ).toHaveLength(2);
  expect(state).toEqual(before);
});
