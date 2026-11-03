import { expect, it } from "vitest";
import type { Workout } from "../src/lib/model";
import { todayWorkoutSummary } from "../src/lib/today-workout";

const now = new Date(2026, 9, 24, 20);
const set = (weight = 60, reps = 8) => ({
  id: crypto.randomUUID(),
  weight,
  reps,
  done: true,
  kind: "normal" as const,
  rpe: null,
});
function workout(day: number, options: Partial<Workout> = {}): Workout {
  return {
    id: crypto.randomUUID(),
    name: "Upper",
    routineId: "upper-a",
    notes: "",
    duration: 3600,
    startedAt: new Date(2026, 9, day, 10).toISOString(),
    completedAt: new Date(2026, 9, day, 11).toISOString(),
    exercises: [{ exerciseId: "bench", notes: "", sets: [set()] }],
    ...options,
  };
}

it("shows real completed workouts for the local finish date and leaves input untouched", () => {
  const yesterday = workout(23),
    today = workout(24),
    tomorrow = workout(25),
    sample = workout(24, { sample: true });
  const list = [yesterday, sample, tomorrow, today];
  const before = structuredClone(list);
  const summary = todayWorkoutSummary(list, now)!;
  expect(summary.sessions).toEqual([today]);
  expect(summary).toMatchObject({
    sets: 1,
    volume: 480,
    exercises: 1,
    duration: 3600,
  });
  expect(list).toEqual(before);
  expect(todayWorkoutSummary([yesterday, sample, tomorrow], now)).toBeNull();
});

it("includes overnight workouts completed today and switches back after local midnight", () => {
  const overnight = workout(23, {
    startedAt: new Date(2026, 9, 23, 23, 30).toISOString(),
    completedAt: new Date(2026, 9, 24, 0, 30).toISOString(),
  });
  expect(todayWorkoutSummary([overnight], now)?.latest.id).toBe(overnight.id);
  expect(
    todayWorkoutSummary([overnight], new Date(2026, 9, 25, 0, 1)),
  ).toBeNull();
});

it("combines multiple sessions, keeps exercises unique, and opens the latest", () => {
  const first = workout(24),
    latest = workout(24, {
      completedAt: new Date(2026, 9, 24, 17).toISOString(),
    });
  const summary = todayWorkoutSummary([first, latest], now)!;
  expect(summary.sessions).toHaveLength(2);
  expect(summary.latest.id).toBe(latest.id);
  expect(summary).toMatchObject({
    sets: 2,
    volume: 960,
    exercises: 1,
    duration: 7200,
  });
});

it("compares each lift against its last real session and ignores warm-ups and unfinished sets", () => {
  const previous = workout(23),
    today = workout(24);
  previous.exercises[0].sets.push(
    { ...set(200), kind: "warmup" },
    { ...set(300), done: false },
  );
  today.exercises[0].sets = [set(65, 8)];
  const sample = workout(23, { sample: true });
  sample.exercises[0].sets = [set(400)];
  const result = todayWorkoutSummary([sample, today, previous], now)!;
  expect(result.improvements).toHaveLength(1);
  expect(result.improvements[0]).toMatchObject({
    exerciseId: "bench",
    previous: { weight: 60, reps: 8 },
    current: { weight: 65, reps: 8 },
  });
  today.exercises[0].sets = [set(60, 9)];
  expect(
    todayWorkoutSummary([previous, today], now)?.improvements,
  ).toHaveLength(1);
  for (const values of [
    [65, 6],
    [55, 10],
    [60, 8],
  ]) {
    today.exercises[0].sets = [set(values[0], values[1])];
    expect(todayWorkoutSummary([previous, today], now)?.improvements).toEqual(
      [],
    );
  }
  expect(todayWorkoutSummary([today], now)?.improvements).toEqual([]);
});

it("handles cardio and unknown durations without invented lifting volume or time", () => {
  const cardio = workout(24, {
    duration: 0,
    durationRecorded: false,
    exercises: [
      {
        exerciseId: "treadmill",
        tracking: "cardio",
        notes: "",
        sets: [{ ...set(0, 0), duration: 1800, distance: 4 }],
      },
    ],
  });
  expect(todayWorkoutSummary([cardio], now)).toMatchObject({
    sets: 0,
    volume: 0,
    exercises: 1,
    duration: null,
    cardioMinutes: 30,
    improvements: [],
  });
  expect(todayWorkoutSummary([cardio, workout(24)], now)?.duration).toBeNull();
});
