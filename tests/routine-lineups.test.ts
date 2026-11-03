import { describe, it, expect } from "vitest";
import { initialState, EXERCISES } from "../src/lib/exercises";
import { stateSchema } from "../src/lib/model";
import { fillScreenshotRoutines } from "../src/lib/routine-lineups";
import {
  validateReferences,
  makeDraft,
  createWorkoutExercise,
} from "../src/lib/training";
import {
  commitEnteredSet,
  readyWorkoutDraft,
  resetEntry,
} from "../src/lib/session-tools";
import { exerciseVisualKind } from "../src/components/exercise-visual";
const seed = () => {
  const s = initialState();
  const base = s.routines[0];
  s.routines = ["Push", "Pull", "Legs", "Upper", "Lower"].map((name, i) => ({
    ...structuredClone(base),
    id: `routine-${i}`,
    name,
    days: [i],
    exercises: [],
  }));
  return s;
};
describe("screenshot routine lineups", () => {
  it("imports every set and rep target, retains days, and is idempotent", () => {
    const before = seed(),
      saved = fillScreenshotRoutines(before);
    expect(saved.routines.map((r) => r.exercises.length)).toEqual([
      6, 5, 5, 7, 7,
    ]);
    expect(saved.routines.map((r) => r.days)).toEqual(
      before.routines.map((r) => r.days),
    );
    expect(before.routines.every((r) => !r.exercises.length)).toBe(true);
    expect(saved.routines[0].exercises[0]).toMatchObject({
      exerciseId: "bench",
      sets: 3,
      repMin: 4,
      repMax: 6,
    });
    expect(saved.routines[3].exercises[0]).toMatchObject({
      exerciseId: "bench",
      sets: 3,
      repMin: 6,
      repMax: 8,
    });
    expect(saved.routines[4].exercises.at(-1)).toMatchObject({
      sets: 4,
      duration: 30,
      notes: expect.stringContaining("20–40"),
    });
    const { routines, customExercises, ...rest } = saved;
    const { routines: r, customExercises: c, ...original } = before;
    expect(rest).toEqual(original);
    expect(fillScreenshotRoutines(saved)).toEqual(saved);
    expect(stateSchema.safeParse(saved).success).toBe(true);
    expect(
      validateReferences(
        saved,
        EXERCISES.map((e) => e.id),
      ),
    ).toBe(true);
  });
  it("logs duration holds without requiring weight or reps and resets added holds", () => {
    const s = fillScreenshotRoutines(seed());
    const d = makeDraft(s, s.routines[4].id);
    expect(createWorkoutExercise(s, "replog-side-plank").target).toMatchObject({
      duration: 30,
      repMin: 1,
      repMax: 1,
    });
    const e = d.exercises.at(-1)!;
    expect(e.target?.duration).toBe(30);
    expect(e.sets).toHaveLength(4);
    expect(
      readyWorkoutDraft(d)
        .exercises.at(-1)!
        .sets.every((row) => !row.done),
    ).toBe(true);
    const row = e.sets[0];
    row.duration = 25;
    row.reps = 1;
    row.weight = 0;
    const logged = commitEnteredSet(
      d,
      e.exerciseId,
      row.id,
      "duration",
      true,
      true,
    );
    expect(logged.exercises.at(-1)!.sets[0].done).toBe(true);
    expect(resetEntry(logged.exercises.at(-1)!.sets[0])).toMatchObject({
      duration: 0,
      reps: 0,
      done: false,
    });
  });
  it("uses recognizable, distinct visuals for the catalog sample", () => {
    const ids = [
      "bench",
      "incline-db",
      "chest-fly",
      "pushup",
      "deadlift",
      "row",
      "lat-pull",
      "pullup",
      "ohp",
    ];
    const kinds = ids.map((id) =>
      exerciseVisualKind(EXERCISES.find((e) => e.id === id)!),
    );
    expect(new Set(kinds).size).toBe(kinds.length);
  });
});
