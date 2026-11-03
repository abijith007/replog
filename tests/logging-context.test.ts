import { describe, it, expect, vi, afterEach } from "vitest";
import { initialState, EXERCISES } from "../src/lib/exercises";
import { updatePreferences, toKg } from "../src/lib/units";
import {
  pickerIncrement,
  progressionIncrement,
} from "../src/lib/exercise-preferences";
import { weightPickerChoices } from "../src/lib/workout-pickers";
import { mergeTrainingStates } from "../src/lib/sync-merge";
import { stateSchema, type Workout } from "../src/lib/model";
import { validateReferences, makeDraft } from "../src/lib/training";
import { lastExerciseSession } from "../src/lib/last-session";
import { weeklyCheckin } from "../src/lib/weekly-checkin";
const now = new Date(2026, 9, 28, 20);
function workout(date: string, weight = 60, id = crypto.randomUUID()): Workout {
  return {
    id,
    name: "Upper",
    routineId: null,
    startedAt: new Date(date + "T12:00:00").toISOString(),
    completedAt: new Date(date + "T13:00:00").toISOString(),
    duration: 3600,
    notes: "Felt steady",
    exercises: [
      {
        exerciseId: "bench",
        notes: "Keep feet planted",
        sets: [
          {
            id: crypto.randomUUID(),
            weight,
            reps: 8,
            done: true,
            kind: "normal",
            rpe: null,
          },
        ],
      },
    ],
  };
}
afterEach(() => vi.useRealTimers());
describe("exercise context and preferences", () => {
  it("persists unit-aware steps without overwriting alternatives or another exercise", () => {
    let state = initialState();
    state = updatePreferences(state, {
      exercisePreferences: {
        bench: { alternatives: ["incline-db"] },
        row: { increment: { value: 2.5, unit: "kg" } },
      },
    });
    state = updatePreferences(state, {
      exercisePreferences: { bench: { increment: { value: 10, unit: "lb" } } },
    });
    expect(pickerIncrement(state, "bench", "lb")).toBeCloseTo(10);
    expect(progressionIncrement(state, "bench")).toBeCloseTo(toKg(10, "lb"));
    expect(pickerIncrement(state, "bench", "kg")).toBeCloseTo(toKg(10, "lb"));
    expect(state.settings.exercisePreferences?.bench.alternatives).toEqual([
      "incline-db",
    ]);
    expect(state.settings.exercisePreferences?.row.increment?.value).toBe(2.5);
    state = updatePreferences(state, {
      exercisePreferences: { bench: { increment: null } },
    });
    expect(progressionIncrement(state, "bench")).toBe(state.settings.increment);
    expect(pickerIncrement(state, "bench", "lb")).toBeUndefined();
    expect(stateSchema.safeParse(state).success).toBe(true);
  });
  it("uses a custom step from the latest anchor and bounds very wide custom menus", () => {
    const choices = weightPickerChoices({
      value: null,
      suggestion: 200,
      history: [],
      unit: "lb",
      anchorWeight: 45,
      increment: 10,
      max: 2000,
    });
    expect(choices).toEqual([35, 45, 55, 65, 75, 85, 95]);
    const next = weightPickerChoices({
      value: 67,
      suggestion: 0,
      history: [],
      unit: "kg",
      anchorWeight: 75,
      increment: 2,
      max: 2000,
    });
    expect(next).toContain(75);
    expect(next).toContain(77);
    expect(next).toContain(67);
    expect(next).not.toContain(74);
    const expanded = weightPickerChoices({
      value: 1733.12,
      suggestion: 0,
      history: [],
      unit: "kg",
      anchorWeight: 1733.12,
      increment: 0.25,
      expanded: true,
      max: 2000,
    });
    expect(expanded.length).toBeLessThanOrEqual(1002);
    expect(expanded).toContain(1733.12);
    expect(expanded.every((value) => value >= 0 && value <= 2000)).toBe(true);
  });
  it("feeds saved increments into suggested loads without pre-entering reps", () => {
    const state = initialState();
    const routine = state.routines[0];
    const target = routine.exercises[0];
    const prior = workout("2026-10-20");
    prior.exercises[0].exerciseId = target.exerciseId;
    prior.exercises[0].sets = Array.from({ length: target.sets }, () => ({
      id: crypto.randomUUID(),
      weight: 60,
      reps: target.repMax,
      done: true,
      kind: "normal",
      rpe: null,
    }));
    state.workouts = [prior];
    state.settings.exercisePreferences = {
      [target.exerciseId]: { increment: { value: 7.5, unit: "kg" } },
    };
    const draft = makeDraft(state, routine.id);
    expect(draft.exercises[0].sets[0].weight).toBeCloseTo(67.5);
    expect(
      draft.exercises[0].sets.every((row) => row.reps === 0 && !row.done),
    ).toBe(true);
  });
  it("merges separate offline pins and load settings but reviews competing unit/value pairs atomically", () => {
    const base = initialState(),
      local = structuredClone(base),
      remote = structuredClone(base);
    local.settings.exercisePreferences = {
      bench: { increment: { value: 5, unit: "lb" } },
    };
    remote.settings.exercisePreferences = {
      bench: { alternatives: ["incline-db"] },
      row: { increment: { value: 2.5, unit: "kg" } },
    };
    const merged = mergeTrainingStates(base, local, remote);
    expect(merged.conflicts).toEqual([]);
    expect(merged.state.settings.exercisePreferences?.bench).toEqual({
      increment: { value: 5, unit: "lb" },
      alternatives: ["incline-db"],
    });
    const nextBase = structuredClone(merged.state),
      a = structuredClone(nextBase),
      b = structuredClone(nextBase);
    a.settings.exercisePreferences!.bench.increment = {
      value: 7.5,
      unit: "lb",
    };
    b.settings.exercisePreferences!.bench.increment = { value: 5, unit: "kg" };
    const conflict = mergeTrainingStates(nextBase, a, b);
    expect(conflict.conflicts).toEqual([
      "Exercise preference: bench.increment",
    ]);
    expect(
      conflict.state.settings.exercisePreferences!.bench.increment,
    ).toEqual({ value: 5, unit: "kg" });
  });
  it("rejects invalid, duplicate and self-referencing preferred alternatives", () => {
    const state = initialState(),
      ids = EXERCISES.map((exercise) => exercise.id);
    state.settings.exercisePreferences = { bench: { alternatives: ["bench"] } };
    expect(validateReferences(state, ids)).toBe(false);
    state.settings.exercisePreferences.bench.alternatives = ["row", "row"];
    expect(validateReferences(state, ids)).toBe(false);
    state.settings.exercisePreferences.bench.alternatives = [
      "not-a-real-exercise",
    ];
    expect(validateReferences(state, ids)).toBe(false);
  });
  it("shows the latest actual session before the edited workout and keeps notes read-only", () => {
    vi.setSystemTime(now);
    const old = workout("2026-10-20"),
      last = workout("2026-10-26"),
      self = workout("2026-10-27"),
      future = workout("2026-10-29"),
      sample = { ...workout("2026-10-28"), sample: true };
    const history = [future, last, self, old, sample];
    const snapshot = structuredClone(history);
    const result = lastExerciseSession(
      history,
      "bench",
      new Date("2026-10-27T23:00:00").getTime(),
      self.id,
    );
    expect(result?.workout.id).toBe(last.id);
    expect(result?.exercise.notes).toBe("Keep feet planted");
    expect(result?.workout.notes).toBe("Felt steady");
    expect(history).toEqual(snapshot);
    expect(
      lastExerciseSession(
        history,
        "bench",
        new Date("2026-10-25T23:00:00").getTime(),
      )?.workout.id,
    ).toBe(old.id);
  });
});
describe("weekly check-in evidence", () => {
  it("matches elapsed weekdays and uses one daily weight mean, logged steps including zero, and real comparable lifts", () => {
    const state = initialState();
    state.workouts = [
      workout("2026-10-26", 65),
      workout("2026-10-19", 60),
      workout("2026-10-22", 100),
      { ...workout("2026-10-27", 200), sample: true },
      workout("2026-10-29", 200),
    ];
    state.measurements = [19, 20, 21, 26, 27, 28].map((day) => ({
      id: crypto.randomUUID(),
      date: `2026-10-${day}`,
      weight: day < 26 ? 80 : 79,
      note: "",
    }));
    state.measurements.push({
      id: crypto.randomUUID(),
      date: "2026-10-28",
      weight: 81,
      note: "",
    });
    state.dailySteps = [
      { date: "2026-10-26", steps: 0 },
      { date: "2026-10-27", steps: 10000 },
      { date: "2026-10-29", steps: 99999 },
    ];
    state.bodyMetrics = [
      {
        id: "waist-old",
        date: "2026-10-20",
        metric: "Waist",
        value: 85,
        note: "",
      },
      {
        id: "waist-new",
        date: "2026-10-27",
        metric: "Waist",
        value: 84,
        note: "",
      },
    ];
    const snapshot = structuredClone(state),
      review = weeklyCheckin(state, EXERCISES, 0, now);
    expect(review.from).toBe("2026-10-25");
    expect(review.through).toBe("2026-10-28");
    expect(review.previousThrough).toBe("2026-10-21");
    expect(review.previous).toHaveLength(1);
    expect(review.weight.value).toBeCloseTo((79 + 79 + 80) / 3);
    expect(review.weightChange).toBeCloseTo(-2 / 3);
    expect(review.steps.value).toBe(5000);
    expect(review.steps.days).toBe(2);
    expect(review.waistChange).toBe(-1);
    const weightOnly = weeklyCheckin(
      { ...state, bodyMetrics: [] },
      EXERCISES,
      0,
      now,
    );
    expect(weightOnly.waist).toBeNull();
    expect(weightOnly.focus).not.toMatch(/waist/i);
    expect(weightOnly.weightChange).toBe(review.weightChange);
    expect(review.improved).toBe(1);
    expect(review.headline).toContain("Weight trending down");
    expect(state).toEqual(snapshot);
  });
  it("does not infer fat loss, strength, or zero steps from insufficient logs", () => {
    const state = initialState();
    state.workouts = [workout("2026-10-26")];
    state.measurements = [
      { id: "one-weigh-in", date: "2026-10-26", weight: 70, note: "" },
    ];
    const review = weeklyCheckin(state, EXERCISES, 0, now);
    expect(review.weightChange).toBeNull();
    expect(review.steps.value).toBeNull();
    expect(review.lifts).toEqual([]);
    expect(review.headline).toBe("1 session recorded this week.");
    expect(review.focus).toContain("three days");
  });
  it("reviews a full past calendar week and excludes warm-ups, assisted and bodyweight lift estimates", () => {
    const state = initialState();
    const past = workout("2026-10-21"),
      before = workout("2026-10-14");
    past.exercises[0].sets[0].kind = "warmup";
    state.workouts = [past, before];
    const review = weeklyCheckin(state, EXERCISES, -1, now);
    expect(review.from).toBe("2026-10-18");
    expect(review.through).toBe("2026-10-24");
    expect(review.partial).toBe(false);
    expect(review.lifts).toEqual([]);
  });
});
