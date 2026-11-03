import { describe, it, expect } from "vitest";
import { initialState } from "../src/lib/exercises";
import { makeDraft } from "../src/lib/training";
import { commitEnteredSet } from "../src/lib/session-tools";
import {
  recentExerciseWeights,
  weightPickerChoices,
  latestEnteredWeight,
} from "../src/lib/workout-pickers";

describe("exercise-specific weight pickers", () => {
  it("follows the last edited set, survives serialization and falls back when cleared or removed", () => {
    const state = initialState();
    let draft = makeDraft(state, state.routines[0].id);
    const exerciseId = draft.exercises[0].exerciseId;
    expect(latestEnteredWeight(draft.exercises[0])).toBeUndefined();
    const enter = (index: number, weight: number | null) => {
      const row = draft.exercises[0].sets[index];
      row.weight = weight ?? 0;
      draft = commitEnteredSet(
        draft,
        exerciseId,
        row.id,
        "weight",
        weight !== null,
        true,
      );
    };
    enter(0, 60);
    enter(1, 75);
    expect(latestEnteredWeight(draft.exercises[0])).toBe(75);
    enter(0, 65); // Editing an earlier set later must become the anchor.
    draft = JSON.parse(JSON.stringify(draft));
    expect(latestEnteredWeight(draft.exercises[0])).toBe(65);
    enter(0, null);
    expect(latestEnteredWeight(draft.exercises[0])).toBe(75);
    enter(2, 0); // Bodyweight-only is an explicit, valid load.
    expect(latestEnteredWeight(draft.exercises[0])).toBe(0);
    draft.exercises[0].sets.pop();
    expect(latestEnteredWeight(draft.exercises[0])).toBe(75);
  });
  it("anchors later sets to the latest entered load instead of old history or suggestions", () => {
    for (const [unit, anchorWeight, low, high] of [
      ["lb", 135, 120, 185],
      ["kg", 60, 45, 85],
    ] as const) {
      const choices = weightPickerChoices({
        value: null,
        suggestion: 300,
        history: [20, 300, 400],
        unit,
        max: 2000,
        anchorWeight,
      });
      expect(choices[0]).toBe(low);
      expect(choices.at(-1)).toBe(high);
      expect(choices).toContain(anchorWeight);
      expect(choices.length).toBeLessThan(20);
      expect(choices).not.toContain(300);
    }
  });
  it("follows anchor edits, clamps zero and the maximum, and retains custom selections", () => {
    const options = {
      value: null,
      suggestion: 50,
      history: [],
      unit: "lb",
      max: 2000,
      anchorWeight: 135,
    };
    expect(weightPickerChoices({ ...options, anchorWeight: 155 })[0]).toBe(140);
    const bodyweight = weightPickerChoices({ ...options, anchorWeight: 0 });
    expect(bodyweight[0]).toBe(0);
    expect(bodyweight.at(-1)).toBe(50);
    const maxed = weightPickerChoices({ ...options, anchorWeight: 2000 });
    expect(maxed.at(-1)).toBe(2000);
    expect(
      weightPickerChoices({ ...options, anchorWeight: 135.00000000001 })[0],
    ).toBe(120);
    expect(weightPickerChoices({ ...options, value: 1003.75 })).toContain(
      1003.75,
    );
    const expanded = weightPickerChoices({ ...options, expanded: true });
    expect(expanded).toContain(0);
    expect(expanded).toContain(2000);
    expect(weightPickerChoices({ ...options, anchorWeight: NaN })).toEqual(
      weightPickerChoices({ ...options, anchorWeight: undefined }),
    );
  });
  it("offers the recent working range with a small buffer in either unit", () => {
    for (const [unit, suggestion, history] of [
      ["kg", 65, [60, 65, 70]],
      ["lb", 135, [115, 130, 145]],
    ] as const) {
      const choices = weightPickerChoices({
        value: null,
        suggestion,
        history: [...history],
        unit,
        max: 2000,
      });
      expect(choices.length).toBeLessThan(20);
      for (const weight of history) expect(choices).toContain(weight);
      expect(choices).toContain(suggestion);
      expect(choices).not.toContain(1000);
    }
  });
  it("keeps custom loads available and expands beyond the usual range", () => {
    const options = {
      value: 1003.75,
      suggestion: 65,
      history: [60, 65, 70],
      unit: "kg",
      max: 2000,
    };
    const nearby = weightPickerChoices(options);
    expect(nearby).toContain(1003.75);
    expect(nearby).toContain(65);
    expect(nearby.length).toBeLessThan(20);
    const full = weightPickerChoices({ ...options, expanded: true });
    expect(full).toContain(0);
    expect(full).toContain(2000);
    expect(full).toContain(1003.75);
    expect(full.every((n) => n <= 2000)).toBe(true);
  });
  it("starts near recent history with no suggestion, and keeps a small cold-start list", () => {
    const choices = weightPickerChoices({
      value: null,
      suggestion: 0,
      history: [115, 130, 145],
      unit: "lb",
      max: 4409.25,
    });
    expect(choices).toContain(130);
    expect(choices.length).toBeLessThan(20);
    expect(
      weightPickerChoices({ value: null, suggestion: 0, max: 2000 }).length,
    ).toBe(11);
  });
  it("uses only recent completed actual sets for the requested exercise", () => {
    const s = initialState();
    const draft = makeDraft(s, s.routines[0].id);
    const history = (id: string, date: string) => ({
      ...draft,
      id,
      startedAt: date,
      completedAt: date,
      duration: 60,
      exercises: [
        {
          ...draft.exercises[0],
          exerciseId: "bench",
          sets: draft.exercises[0].sets
            .slice(0, 3)
            .map((r, i) => ({ ...r, weight: 60 + i * 5, reps: 8, done: true })),
        },
      ],
    });
    const valid = history("real", "2026-10-20T12:00:00Z");
    valid.exercises[0].sets[1].kind = "warmup";
    valid.exercises[0].sets[2].done = false;
    expect(
      recentExerciseWeights(
        [
          valid,
          { ...history("sample", "2026-10-20T12:00:00Z"), sample: true },
          history("future", "2026-10-25T12:00:00Z"),
          {
            ...history("other", "2026-10-20T12:00:00Z"),
            exercises: [{ ...valid.exercises[0], exerciseId: "row" }],
          },
        ],
        "bench",
        Date.parse("2026-10-24T12:00:00Z"),
      ),
    ).toEqual([60]);
  });
});
