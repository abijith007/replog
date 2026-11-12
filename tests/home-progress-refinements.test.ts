import { expect, it } from "vitest";
import { workoutHighlight } from "../src/lib/workout-highlight";
import { EXERCISES, initialState } from "../src/lib/exercises";
import type { Workout } from "../src/lib/model";
import { homeTrainingFocus } from "../src/lib/home-training-focus";
import {
  routineWorkComparison,
  sessionPerformance,
} from "../src/lib/session-performance";

const now = new Date("2026-11-10T22:00:00Z");
const workout = (
  day: number,
  routineId: string,
  loads: Record<string, [number, number]>,
  extra: Partial<Workout> = {},
): Workout => ({
  id: crypto.randomUUID(),
  routineId,
  name: routineId,
  startedAt: `2026-11-${String(day).padStart(2, "0")}T10:00:00Z`,
  completedAt: `2026-11-${String(day).padStart(2, "0")}T11:00:00Z`,
  duration: 3600,
  notes: "",
  exercises: Object.entries(loads).map(([exerciseId, [weight, reps]]) => ({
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
  })),
  ...extra,
});
const fixture = () => {
  const state = initialState();
  state.settings.unit = "kg";
  state.routines[0].name = "Push";
  state.routines[0].exercises = [
    { exerciseId: "bench", sets: 1, repMin: 6, repMax: 10, notes: "", rest: 0 },
  ];
  state.workouts = [
    workout(3, state.routines[0].id, { bench: [80, 8] }),
    workout(9, state.routines[1].id, { bench: [200, 10] }),
  ];
  return state;
};
it("matches routine work across shifted weekdays and excludes new lifts and other routines from its baseline", () => {
  const state = fixture(),
    id = state.routines[0].id;
  state.workouts.push(workout(10, id, { bench: [80, 10], squat: [200, 10] }));
  const comparison = routineWorkComparison(state, EXERCISES, now)!;
  expect(comparison.previous?.id).toBe(state.workouts[0].id);
  expect(comparison.currentVolume).toBe(800);
  expect(comparison.previousVolume).toBe(640);
  expect(comparison.change).toBeCloseTo(25);
  expect(comparison.matched).toBe(1);
  expect(comparison.total).toBe(2);
  const highlight = workoutHighlight(state.workouts.at(-1)!, state.workouts);
  expect(highlight.kind).toBe("improved");
  if ("improvement" in highlight)
    expect(highlight.improvement?.previous.weight).toBe(80);
  expect(
    sessionPerformance(state, EXERCISES, now).find(
      (row) =>
        row.workoutId === comparison.current.id && row.exerciseId === "bench",
    )!.previous?.topWeight,
  ).toBe(80);
  state.workouts.at(-1)!.exercises[0].sets[0].reps = 9;
  expect(routineWorkComparison(state, EXERCISES, now)!.change).toBeCloseTo(
    12.5,
  );
});
it("does not match gyms or variations, and pauses comparison for a pain-limited latest session", () => {
  const state = fixture(),
    id = state.routines[0].id;
  state.workouts.push(workout(10, id, { bench: [80, 10] }, { gymId: "other" }));
  expect(routineWorkComparison(state, EXERCISES, now)!.change).toBeNull();
  delete state.workouts.at(-1)!.gymId;
  state.workouts.at(-1)!.variationId = "other-variation";
  expect(routineWorkComparison(state, EXERCISES, now)!.change).toBeNull();
  delete state.workouts.at(-1)!.variationId;
  state.workouts.at(-1)!.injury = {
    area: "Shoulder",
    notes: "",
    cutShort: true,
    excludeFromPerformance: true,
  };
  expect(routineWorkComparison(state, EXERCISES, now)!.paused).toBe(true);
  expect(routineWorkComparison(state, EXERCISES, now)!.change).toBeNull();
});
it("offers a concrete next-rep target from that routine, not a heavier Upper session", () => {
  const state = fixture(),
    before = structuredClone(state);
  const focus = homeTrainingFocus(state, EXERCISES, state.routines[0].id, now);
  expect(focus.kind).toBe("reps");
  expect(focus.title).toContain("9 reps at 80 kg");
  expect(state).toEqual(before);
});
it("prioritises relevant pain notes over load targets and distinguishes new routines from established baselines", () => {
  const state = fixture();
  state.workouts[0].exercises[0].sets[0].reps = 10;
  expect(
    homeTrainingFocus(state, EXERCISES, state.routines[0].id, now).kind,
  ).toBe("load");
  state.workouts[0].injury = {
    area: "Right shoulder",
    notes: "",
    cutShort: true,
    excludeFromPerformance: true,
  };
  expect(
    homeTrainingFocus(state, EXERCISES, state.routines[0].id, now).kind,
  ).toBe("review");
  state.workouts = [];
  expect(
    homeTrainingFocus(state, EXERCISES, state.routines[0].id, now).kind,
  ).toBe("baseline");
});
