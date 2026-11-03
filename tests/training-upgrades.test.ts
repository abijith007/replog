import { describe, it, expect } from "vitest";
import { initialState, EXERCISES } from "../src/lib/exercises";
import { makeDraft } from "../src/lib/training";
import {
  stateSchema,
  uid,
  type Workout,
  type TrainingGoal,
} from "../src/lib/model";
import {
  applyProgression,
  goalProgress,
  lastVariation,
  progressionPlan,
  saveVariation,
  variationTemplate,
  nextWorkoutExercise,
} from "../src/lib/training-upgrades";
import {
  createManualDraft,
  finalizeManualWorkout,
} from "../src/lib/manual-workouts";
import { validateReferences } from "../src/lib/training";
const now = new Date("2026-10-22T20:00:00.000Z");
function history(): Workout {
  const s = initialState(),
    d = makeDraft(s, s.routines[0].id);
  return {
    ...d,
    startedAt: "2026-10-20T12:00:00.000Z",
    completedAt: "2026-10-20T13:00:00.000Z",
    duration: 3600,
    exercises: [
      {
        ...d.exercises[0],
        sets: d.exercises[0].sets.map((row) => ({
          ...row,
          done: true,
          weight: 60,
          reps: 8,
        })),
      },
    ],
  };
}
describe("routine variations", () => {
  it("keeps the base prescription and calendar identity while using a different lineup", () => {
    const base = initialState(),
      r = base.routines[0],
      v = { id: uid(), name: "Push B", exercises: r.exercises.slice(1, 3) };
    const s = saveVariation(base, r.id, v),
      d = makeDraft(s, r.id, v.id);
    expect(s.routines[0].exercises).toEqual(r.exercises);
    expect(s.routines[0].days).toEqual(r.days);
    expect(d.routineId).toBe(r.id);
    expect(d.variationId).toBe(v.id);
    expect(d.name).toBe("Push B");
    expect(d.exercises.map((e) => e.exerciseId)).toEqual(
      v.exercises.map((e) => e.exerciseId),
    );
    expect(d.exercises.every((e) => e.sets.every((s) => !s.done))).toBe(true);
    expect(stateSchema.safeParse(s).success).toBe(true);
  });
  it("remembers the most recent completed variation rather than unfinished drafts or samples", () => {
    const s = initialState(),
      r = s.routines[0],
      v = { id: "variant", name: "B", exercises: r.exercises };
    r.variations = [v];
    s.workouts = [{ ...history(), variationId: v.id }];
    expect(lastVariation(s, r)).toBe(v.id);
    s.workouts[0].sample = true;
    expect(lastVariation(s, r)).toBeUndefined();
  });
  it("supports completed manual entries and preserves their chosen variant", () => {
    const s = initialState(),
      r = s.routines[0];
    r.variations = [
      { id: "b", name: "Upper B", exercises: r.exercises.slice(0, 1) },
    ];
    const d = createManualDraft(
      s,
      { routineId: r.id, variationId: "b", date: "2026-10-20" },
      now,
    );
    d.exercises.forEach((e) =>
      e.sets.forEach((row) => {
        row.weight = 50;
        row.reps = 8;
      }),
    );
    const w = finalizeManualWorkout(s, d, now);
    expect(w.variationId).toBe("b");
    expect(w.routineId).toBe(r.id);
    expect(w.name).toBe("Upper B");
  });
  it("validates references inside variations and rejects duplicate IDs and names", () => {
    const s = initialState(),
      r = s.routines[0],
      v = {
        id: "b",
        name: "B",
        exercises: [{ ...r.exercises[0], exerciseId: "missing" }],
      };
    r.variations = [v];
    expect(
      validateReferences(
        s,
        EXERCISES.map((e) => e.id),
      ),
    ).toBe(false);
    r.variations = [v, v];
    expect(stateSchema.safeParse(s).success).toBe(false);
    const clean = saveVariation(initialState(), r.id, { ...v, exercises: [] });
    expect(() =>
      saveVariation(clean, r.id, { ...v, id: "c", exercises: [] }),
    ).toThrow("different variation name");
  });
  it("creates independent editable templates without copying schedule or nested variations", () => {
    const s = initialState(),
      r = s.routines[0],
      v = variationTemplate(r);
    v.exercises[0].sets = 1;
    expect(r.exercises[0].sets).not.toBe(1);
    expect(v.days).toEqual([]);
    expect(v.id).not.toBe(r.id);
  });
});
describe("reviewed progression", () => {
  it("builds rep targets without consulting retired effort ratings", () => {
    const s = initialState(),
      w = history();
    w.exercises[0].sets.forEach((row) => {
      row.reps = 6;
      row.rpe = 10;
    });
    s.workouts = [w];
    const before = structuredClone(s.workouts);
    const e = makeDraft(s, s.routines[0].id).exercises[0];
    expect(progressionPlan(s, e, now).rows[0]).toEqual({ weight: 60, reps: 7 });
    expect(s.workouts).toEqual(before);
  });
  it("increases weight only after all planned sets and lowers the rep target", () => {
    const s = initialState(),
      w = history();
    s.workouts = [w];
    const e = makeDraft(s, s.routines[0].id).exercises[0],
      p = progressionPlan(s, e, now);
    expect(p.mode).toBe("increase");
    expect(p.rows[0]).toEqual({ weight: 62.5, reps: 6 });
  });
  it("suggests additional reps with mixed loads without borrowing another set’s load", () => {
    const s = initialState(),
      w = history();
    w.exercises[0].sets[0].weight = 55;
    w.exercises[0].sets[0].reps = 6;
    w.exercises[0].sets[1].reps = 7;
    s.workouts = [w];
    const e = makeDraft(s, s.routines[0].id).exercises[0],
      p = progressionPlan(s, e, now);
    expect(p.rows[0]).toEqual({ weight: 55, reps: 7 });
    expect(p.rows[1]).toEqual({ weight: 60, reps: 8 });
    expect(p.detail).toContain("different loads");
  });
  it("does not prescribe advances from sample or future workouts, or after a failure set", () => {
    const s = initialState(),
      w = history(),
      e = makeDraft(s, s.routines[0].id).exercises[0];
    s.workouts = [
      { ...w, sample: true },
      { ...w, id: uid(), startedAt: "2026-11-01T12:00:00.000Z" },
    ];
    expect(progressionPlan(s, e, now).hasHistory).toBe(false);
    w.exercises[0].sets[0].kind = "failure";
    s.workouts = [w];
    expect(progressionPlan(s, e, now).rows[0].reps).toBe(8);
    expect(progressionPlan(s, e, now).mode).toBe("repeat");
  });
  it("applies edited targets only to unlogged normal sets and never completes them", () => {
    const s = initialState(),
      d = makeDraft(s, s.routines[0].id),
      e = d.exercises[0];
    e.sets[0] = { ...e.sets[0], done: true };
    e.sets[1] = { ...e.sets[1], kind: "warmup" };
    const after = applyProgression(d, e.exerciseId, [{ weight: 70, reps: 6 }]);
    expect(after.exercises[0].sets[0]).toEqual(e.sets[0]);
    expect(after.exercises[0].sets[1]).toEqual(e.sets[1]);
    expect(after.exercises[0].sets[2]).toMatchObject({
      weight: 70,
      reps: 6,
      done: false,
      entered: { weight: false, reps: false },
    });
    expect(() =>
      applyProgression(d, e.exerciseId, [{ weight: 70, reps: 0 }]),
    ).toThrow();
  });
});
describe("goals based on actual evidence", () => {
  it("requires both actual load and reps rather than an estimated max or warmup", () => {
    const s = initialState(),
      w = history();
    s.workouts = [w];
    const goal: TrainingGoal = {
      id: uid(),
      kind: "strength",
      exerciseId: "bench",
      weight: 60,
      reps: 8,
      createdAt: now.toISOString(),
    };
    expect(goalProgress(goal, s, now).achieved).toBe(true);
    expect(goalProgress({ ...goal, reps: 9 }, s, now).achieved).toBe(false);
    w.exercises[0].sets.forEach((s) => (s.kind = "warmup"));
    expect(goalProgress(goal, s, now).achieved).toBe(false);
  });
  it("counts completed sessions during the current local Sunday–Saturday week and resets", () => {
    const s = initialState(),
      w = history();
    s.workouts = [
      w,
      { ...w, id: uid(), sample: true },
      { ...w, id: uid(), startedAt: "2026-10-10T12:00:00.000Z" },
    ];
    const goal: TrainingGoal = {
      id: uid(),
      kind: "weekly",
      sessions: 2,
      createdAt: now.toISOString(),
    };
    expect(goalProgress(goal, s, now)).toMatchObject({
      value: 1,
      achieved: false,
    });
    expect(goalProgress(goal, s, new Date("2026-10-27T20:00:00Z")).value).toBe(
      0,
    );
    expect(goalProgress(goal, s, new Date("2026-10-24T20:00:00Z")).value).toBe(
      1,
    );
    expect(goalProgress(goal, s, new Date("2026-10-25T20:00:00Z")).value).toBe(
      0,
    );
    s.workouts.push({
      ...w,
      id: uid(),
      startedAt: "2026-10-25T12:00:00Z",
      completedAt: "2026-10-25T13:00:00Z",
    });
    expect(goalProgress(goal, s, new Date("2026-10-26T20:00:00Z")).value).toBe(
      1,
    );
    expect(goalProgress(goal, s, new Date("2026-10-31T20:00:00Z")).value).toBe(
      1,
    );
    expect(goalProgress(goal, s, new Date("2026-11-01T20:00:00Z")).value).toBe(
      0,
    );
  });
  it("preserves optional goals through schema parsing and older states remain valid", () => {
    const s = initialState();
    expect(stateSchema.safeParse(s).success).toBe(true);
    s.goals = [
      {
        id: uid(),
        kind: "strength",
        exerciseId: "missing",
        weight: 80,
        reps: 5,
        createdAt: now.toISOString(),
      },
    ];
    expect(
      validateReferences(
        s,
        EXERCISES.map((e) => e.id),
      ),
    ).toBe(false);
  });
});

describe("next set navigation", () => {
  it("points to the next superset partner before repeating the first movement", () => {
    const s = initialState(),
      d = makeDraft(s, s.routines[0].id);
    d.exercises = d.exercises
      .slice(0, 2)
      .map((e) => ({ ...e, supersetId: "pair" }));
    d.exercises[0].sets[0].done = true;
    expect(nextWorkoutExercise(d)?.exerciseId).toBe(d.exercises[1].exerciseId);
    d.exercises[1].sets[0].done = true;
    expect(nextWorkoutExercise(d)?.exerciseId).toBe(d.exercises[0].exerciseId);
    d.exercises.forEach((e) => e.sets.forEach((row) => (row.done = true)));
    expect(nextWorkoutExercise(d)).toBeUndefined();
  });
});
