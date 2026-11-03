import { describe, expect, it } from "vitest";
import { initialState } from "../src/lib/exercises";
import { stateSchema, type Draft } from "../src/lib/model";
import { makeDraft, progression } from "../src/lib/training";
import {
  getBodyweightUnit,
  getExerciseUnit,
  getReportUnit,
  getSessionUnit,
  normalizeUnits,
  setExerciseUnit,
  setSessionUnit,
  toDisplay,
  toKg,
  updatePreferences,
} from "../src/lib/units";

const fixture = () => {
  const state = initialState();
  state.draft = makeDraft(state, "upper-a");
  state.draft.exercises[0].sets[0].weight = 60.123456;
  return state;
};
describe("independent weight preferences and canonical mass", () => {
  it("migrates old backups without changing their report or active workout units", () => {
    const state = fixture();
    state.settings.unit = "lb";
    delete state.draft!.unit;
    const normalized = normalizeUnits(state);
    expect(normalized.settings).toMatchObject({
      unit: "lb",
      reportUnit: "lb",
      bodyweightUnit: "lb",
    });
    expect(normalized.draft!.unit).toBe("lb");
    expect(normalized.draft!.exercises).toEqual(state.draft!.exercises);
    expect(normalizeUnits(normalized)).toBe(normalized);
    expect(state.settings.reportUnit).toBeUndefined();
  });
  it("changing default entry units preserves existing reports, scale units and active draft", () => {
    const state = fixture();
    delete state.draft!.unit;
    const changed = updatePreferences(state, { unit: "lb" });
    expect(changed.settings.unit).toBe("lb");
    expect(getReportUnit(changed.settings)).toBe("kg");
    expect(getBodyweightUnit(changed.settings)).toBe("kg");
    expect(getSessionUnit(changed.draft!, changed.settings)).toBe("kg");
    expect(makeDraft(changed, "upper-a").unit).toBe("lb");
  });
  it("changing report or bodyweight units never changes a set or the workout default", () => {
    const state = normalizeUnits(fixture());
    const changed = updatePreferences(state, {
      reportUnit: "lb",
      bodyweightUnit: "lb",
    });
    expect(changed.draft).toBe(state.draft);
    expect(changed.settings.unit).toBe("kg");
    expect(getReportUnit(changed.settings)).toBe("lb");
    expect(getBodyweightUnit(changed.settings)).toBe("lb");
  });
  it("repeated session switches preserve mass exactly rather than rounding it", () => {
    let draft: Draft = fixture().draft!;
    const sets = structuredClone(draft.exercises);
    for (let i = 0; i < 100; i++)
      draft = setSessionUnit(draft, i % 2 ? "kg" : "lb");
    expect(draft.exercises).toEqual(sets);
    expect(draft.exercises[0].sets[0].weight).toBe(60.123456);
  });
  it("supports a different unit for one machine and resets overrides with the session switch", () => {
    const state = fixture();
    const draft = setExerciseUnit(state.draft!, 1, "lb");
    expect(getExerciseUnit(draft.exercises[0], "kg")).toBe("kg");
    expect(getExerciseUnit(draft.exercises[1], "kg")).toBe("lb");
    expect(draft.exercises[1].sets).toBe(state.draft!.exercises[1].sets);
    const reset = setSessionUnit(draft, "kg");
    expect(reset.exercises.every((e) => e.unit === undefined)).toBe(true);
  });
  it("converts entered pounds to canonical kg and returns exact display input", () => {
    expect(toDisplay(toKg(40.5, "lb"), "lb")).toBeCloseTo(40.5, 10);
    expect(toDisplay(60, "lb")).toBeCloseTo(132.277357308, 8);
    expect(toKg(0, "lb")).toBe(0);
    expect(toDisplay(42, "kg")).toBe(42);
  });
  it("applies a five-pound progression increment as five pounds, regardless of report units", () => {
    const state = fixture();
    const target = state.routines[0].exercises[0];
    const draft = state.draft!;
    const exercise = {
      ...draft.exercises[0],
      sets: draft.exercises[0].sets.map((set) => ({
        ...set,
        done: true,
        reps: target.repMax,
        weight: toKg(100, "lb"),
      })),
    };
    const workout = {
      ...draft,
      exercises: [exercise],
      completedAt: draft.startedAt,
      duration: 3600,
    };
    const suggestion = progression([workout], target, toKg(5, "lb"));
    expect(toDisplay(suggestion.weight, "lb")).toBeCloseTo(105, 9);
  });
  it("round-trips mixed units, report preferences and paused timers through the backup schema", () => {
    const state = normalizeUnits(fixture());
    state.settings.reportUnit = "lb";
    state.draft = setExerciseUnit(setSessionUnit(state.draft!, "lb"), 0, "kg");
    state.draft.restEndsAt = Date.now() + 90000;
    state.draft.pausedRest = 60;
    state.workouts = [
      {
        ...state.draft,
        id: "saved-session",
        completedAt: state.draft.startedAt,
        duration: 100,
        exercises: state.draft.exercises.map((e) => ({
          ...e,
          sets: e.sets.map((set) => ({ ...set, done: true, reps: 8 })),
        })),
      },
    ];
    const restored = stateSchema.parse(JSON.parse(JSON.stringify(state)));
    expect(restored.draft).toEqual(state.draft);
    expect(restored.workouts[0].unit).toBe("lb");
    expect(restored.workouts[0].exercises[0].unit).toBe("kg");
    expect(restored.settings.reportUnit).toBe("lb");
  });
  it("accepts legacy backups and rejects invalid unit or timer metadata", () => {
    expect(stateSchema.safeParse(initialState()).success).toBe(true);
    for (const patch of [
      { unit: "stone" },
      { reportUnit: "lbs" },
      { bodyweightUnit: "g" },
    ]) {
      const state = fixture();
      Object.assign(state.settings, patch);
      expect(stateSchema.safeParse(state).success).toBe(false);
    }
    const state = fixture();
    state.draft!.pausedRest = 3601;
    expect(stateSchema.safeParse(state).success).toBe(false);
  });
});
