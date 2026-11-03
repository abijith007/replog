import { describe, it, expect } from "vitest";
import { initialState, EXERCISES } from "../src/lib/exercises";
import { makeDraft, createWorkoutExercise } from "../src/lib/training";
import {
  commitEnteredSet,
  readyWorkoutDraft,
  exerciseSuggestions,
  linkSuperset,
  resetEntry,
  supersetNext,
  unlinkSuperset,
} from "../src/lib/session-tools";
import { stateSchema } from "../src/lib/model";
const now = new Date(2026, 9, 22, 12);
const setup = () => {
  const s = initialState();
  s.routines[0].name = "Push";
  s.draft = makeDraft(s, "upper-a");
  return s;
};
describe("low-friction workout logging", () => {
  it("offers saved forearm movements in Pull and Upper sessions", () => {
    const s = initialState();
    s.routines[0].exercises = [
      {
        exerciseId: "db-wrist-curl",
        sets: 3,
        repMin: 12,
        repMax: 15,
        rest: 60,
        notes: "",
      },
    ];
    for (const name of ["Pull", "Upper"]) {
      s.routines[0].name = name;
      const draft = makeDraft(s, s.routines[0].id);
      draft.exercises = [];
      expect(
        exerciseSuggestions(s, draft, now).some(
          (suggestion) => suggestion.exercise.id === "db-wrist-curl",
        ),
      ).toBe(true);
    }
  });
  it("starts reps blank and requires both entered fields in either order", () => {
    for (const order of [
      ["weight", "reps"],
      ["reps", "weight"],
    ] as const) {
      let draft = setup().draft!;
      const exerciseId = draft.exercises[0].exerciseId;
      const setId = draft.exercises[0].sets[0].id;
      expect(draft.exercises[0].sets[0].reps).toBe(0);
      expect(readyWorkoutDraft(draft).exercises[0].sets[0].done).toBe(false);
      for (const [index, field] of order.entries()) {
        draft = structuredClone(draft);
        draft.exercises[0].sets[0][field] = field === "weight" ? 60 : 9;
        draft = commitEnteredSet(draft, exerciseId, setId, field, true, true);
        expect(readyWorkoutDraft(draft).exercises[0].sets[0].done).toBe(
          index === 1,
        );
      }
      expect(draft.restEndsAt).toBe(0);
      expect(draft.exercises[0].sets[0].entered).toMatchObject({
        weight: true,
        reps: true,
      });
      for (const field of ["weight", "reps"] as const) {
        const cleared = structuredClone(draft);
        cleared.exercises[0].sets[0][field] = 0;
        expect(
          readyWorkoutDraft(
            commitEnteredSet(cleared, exerciseId, setId, field, false, true),
          ).exercises[0].sets[0].done,
        ).toBe(false);
      }
    }
  });
  it("accepts zero added weight with entered reps, but rejects unconfirmed suggestions", () => {
    const draft = setup().draft!,
      row = draft.exercises[0].sets[0];
    row.weight = 0;
    row.reps = 12;
    const load = commitEnteredSet(
      draft,
      draft.exercises[0].exerciseId,
      row.id,
      "weight",
      true,
      true,
    );
    expect(load.exercises[0].sets[0].done).toBe(false);
    expect(readyWorkoutDraft(load).exercises[0].sets[0].done).toBe(false);
    const complete = commitEnteredSet(
      load,
      draft.exercises[0].exerciseId,
      row.id,
      "reps",
      true,
      true,
    );
    expect(complete.exercises[0].sets[0].done).toBe(true);
    const copy = resetEntry(complete.exercises[0].sets[0]);
    expect(copy).toMatchObject({
      reps: 0,
      done: false,
      entered: { weight: false, reps: false },
    });
  });
  it("preserves previously completed rows and entered legacy workout data", () => {
    const draft = setup().draft!;
    draft.exercises[0].sets[0] = {
      ...draft.exercises[0].sets[0],
      weight: 50,
      reps: 8,
      done: true,
    };
    expect(readyWorkoutDraft(draft).exercises[0].sets[0]).toMatchObject({
      weight: 50,
      reps: 8,
      done: true,
    });
  });
  it("respects explicit confirmation mode and resets entry flags when adding another set", () => {
    const s = setup(),
      d = s.draft!,
      e = d.exercises[0],
      r = e.sets[0];
    const a = commitEnteredSet(d, e.exerciseId, r.id, "weight", true, false);
    const b = commitEnteredSet(a, e.exerciseId, r.id, "reps", true, false);
    expect(b.exercises[0].sets[0].done).toBe(false);
    const copy = resetEntry({
      ...r,
      done: true,
      entered: { weight: true, reps: true },
    });
    expect(copy).toMatchObject({ done: false, rpe: null });
    expect(copy.entered).toEqual({ weight: false, reps: false });
    expect(copy.id).not.toBe(r.id);
  });
  it("keeps supersets linked without starting a rest timer", () => {
    const s = setup(),
      d = linkSuperset(s.draft!, "bench", "row"),
      first = d.exercises[0],
      row = d.exercises.find((e) => e.exerciseId === "row")!;
    let next = commitEnteredSet(
      d,
      "bench",
      first.sets[0].id,
      "weight",
      true,
      true,
      1000,
    );
    next = commitEnteredSet(
      next,
      "bench",
      first.sets[0].id,
      "reps",
      true,
      true,
      1000,
    );
    expect(next.restEndsAt).toBe(0);
    expect(supersetNext(next, first, 0)).toBe("row");
    next = commitEnteredSet(
      next,
      "row",
      row.sets[0].id,
      "weight",
      true,
      true,
      1000,
    );
    next = commitEnteredSet(
      next,
      "row",
      row.sets[0].id,
      "reps",
      true,
      true,
      1000,
    );
    expect(next.restEndsAt).toBe(0);
    expect(
      unlinkSuperset(next, "bench").exercises.every((e) => !e.supersetId),
    ).toBe(true);
  });
  it("recognizes filled legacy rows when finishing but excludes untouched suggestions", () => {
    const s = setup(),
      d = s.draft!,
      e = d.exercises[0];
    e.sets[0] = { ...e.sets[0], weight: 60, reps: 8, entered: undefined };
    e.sets[1] = {
      ...e.sets[1],
      weight: 60,
      reps: 8,
      entered: { weight: false, reps: false },
    };
    d.restEndsAt = Date.now() + 90000;
    const ready = readyWorkoutDraft(d);
    expect(ready.exercises[0].sets[0].done).toBe(true);
    expect(ready.exercises[0].sets[1].done).toBe(false);
    expect(ready.restEndsAt).toBe(0);
    expect(e.sets[0].done).toBe(false);
  });
  it("keeps cardio separate from strength supersets", () => {
    const s = setup(),
      d = s.draft!;
    d.exercises.push(createWorkoutExercise(s, "treadmill"));
    expect(() => linkSuperset(d, "bench", "treadmill")).toThrow(/strength/);
  });
  it("preserves routine supersets when starting a session", () => {
    const s = setup();
    s.routines[0].exercises[0].supersetId = "pair";
    s.routines[0].exercises[1].supersetId = "pair";
    const d = makeDraft(s, "upper-a");
    expect(d.exercises.slice(0, 2).every((e) => e.supersetId === "pair")).toBe(
      true,
    );
    expect(stateSchema.safeParse({ ...s, draft: d }).success).toBe(true);
  });
  it("offers Push suggestions for an empty template and filters unavailable equipment", () => {
    const s = setup();
    s.routines[0].exercises = [];
    const d = makeDraft(s, "upper-a");
    s.settings.equipment = ["Dumbbell"];
    const suggestions = exerciseSuggestions(s, d, now);
    expect(suggestions.length).toBeGreaterThan(0);
    expect(
      suggestions.every(
        (x) =>
          x.exercise.equipment === "Dumbbell" &&
          ["Chest", "Shoulders", "Triceps"].includes(x.exercise.muscle),
      ),
    ).toBe(true);
  });
  it("varies generic suggestions across the split's muscle groups", () => {
    const s = setup();
    s.routines[0].exercises = [];
    const d = makeDraft(s, "upper-a");
    expect(
      new Set(exerciseSuggestions(s, d, now).map((x) => x.exercise.muscle))
        .size,
    ).toBe(3);
  });
  it("does not reoffer active or dismissed movements, or suggest against an empty equipment selection", () => {
    const s = setup(),
      d = s.draft!;
    d.dismissedSuggestions = EXERCISES.map((e) => e.id);
    expect(exerciseSuggestions(s, d, now)).toEqual([]);
    s.settings.equipment = [];
    expect(
      exerciseSuggestions(s, { ...d, dismissedSuggestions: [] }, now),
    ).toEqual([]);
  });
  it("prioritizes a routine's real movement history over generic matches", () => {
    const s = setup();
    s.routines[0].exercises = [];
    const d = makeDraft(s, "upper-a"),
      row = {
        ...makeDraft(initialState(), "upper-a").exercises[0],
        exerciseId: "incline-db",
      };
    row.sets.forEach((x) => {
      x.done = true;
      x.reps = 8;
    });
    s.workouts = [
      {
        id: "history",
        name: "Push",
        routineId: "upper-a",
        startedAt: new Date(2026, 9, 21, 10).toISOString(),
        completedAt: new Date(2026, 9, 21, 11).toISOString(),
        duration: 3600,
        notes: "",
        exercises: [row],
      },
    ];
    expect(exerciseSuggestions(s, d, now)[0]).toMatchObject({
      exercise: { id: "incline-db" },
      reason: "From your Push history",
    });
    s.workouts[0].sample = true;
    expect(exerciseSuggestions(s, d, now)[0].reason).not.toContain("history");
  });
});
