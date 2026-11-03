import { describe, it, expect } from "vitest";
import { initialState, EXERCISES } from "../src/lib/exercises";
import { mergeTrainingStates, sameState } from "../src/lib/sync-merge";
import { stateSchema, type Workout } from "../src/lib/model";
const workout = (id: string): Workout => ({
  id,
  routineId: null,
  name: id,
  startedAt: "2026-10-26T10:00:00.000Z",
  completedAt: "2026-10-26T11:00:00.000Z",
  duration: 3600,
  notes: "",
  exercises: [
    {
      exerciseId: "bench",
      notes: "",
      sets: [
        {
          id: id + "-set",
          weight: 50,
          reps: 8,
          rpe: null,
          kind: "normal",
          done: true,
        },
      ],
    },
  ],
});
const copies = () => {
  const base = initialState();
  return { base, local: structuredClone(base), remote: structuredClone(base) };
};
describe("safe offline sync", () => {
  it("reviews different IDs copied from one session, without discarding independent entries", () => {
    const { base, local, remote } = copies();
    local.workouts = [workout("phone")];
    remote.workouts = [
      { ...structuredClone(local.workouts[0]), id: "recovered-phone" },
    ];
    remote.workouts[0].exercises[0].sets[0].reps = 9;
    local.workouts[0].injury = {
      area: "Shoulder",
      notes: "",
      cutShort: true,
      excludeFromPerformance: true,
    };
    local.dailySteps = [{ date: "2026-10-26", steps: 8000 }];
    remote.dailySteps = [{ date: "2026-10-27", steps: 9000 }];
    const review = mergeTrainingStates(base, local, remote);
    const duplicate = review.changes.find((change) => change.duplicate)!;
    expect(duplicate.duplicate).toHaveLength(2);
    const result = mergeTrainingStates(base, local, remote, {
      [duplicate.key]: "keep:recovered-phone",
    });
    expect(result.structural).toBe(false);
    expect(result.state.workouts.map((w) => w.id)).toEqual(["recovered-phone"]);
    expect(result.state.workouts[0].injury).toEqual(local.workouts[0].injury);
    expect(result.state.deletedWorkouts?.[0].workout.id).toBe("phone");
    expect(result.state.dailySteps).toHaveLength(2);
    const separate = mergeTrainingStates(base, local, remote, {
      [duplicate.key]: "separate",
    }).state;
    expect(separate.workouts).toHaveLength(2);
    expect(mergeTrainingStates(base, separate, separate).conflicts).toEqual([]);
  });
  it("lets different records choose different sources and safely combines older copies without a baseline", () => {
    const { local, remote } = copies();
    local.settings.weeklyGoal = 6;
    remote.settings.weeklyGoal = 2;
    local.dailySteps = [{ date: "2026-10-26", steps: 8000 }];
    remote.dailySteps = [{ date: "2026-10-26", steps: 9000 }];
    local.workouts = [workout("phone")];
    remote.workouts = [workout("mac")];
    const review = mergeTrainingStates(undefined, local, remote);
    const choices = Object.fromEntries(
      review.changes.map((change) => [
        change.key,
        change.label.startsWith("Steps:") ? "local" : "remote",
      ]),
    );
    const selected = mergeTrainingStates(undefined, local, remote, choices);
    expect(selected.structural).toBe(false);
    expect(selected.state.settings.weeklyGoal).toBe(2);
    expect(selected.state.dailySteps![0].steps).toBe(8000);
    expect(selected.state.workouts).toHaveLength(2);
  });
  it("acknowledges the same completed session while retiring its unchanged stale draft", () => {
    const { base, local, remote } = copies();
    const saved = workout("session");
    base.draft = { ...structuredClone(saved) };
    local.draft = null;
    local.workouts = [saved];
    remote.draft = structuredClone(base.draft);
    remote.settings.dailyStepGoal = 9000;
    const merged = mergeTrainingStates(base, local, remote);
    expect(merged.conflicts).toEqual([]);
    expect(merged.state.draft).toBeNull();
    expect(merged.state.workouts).toHaveLength(1);
    expect(merged.state.settings.dailyStepGoal).toBe(9000);
    remote.draft = null;
    remote.workouts = [
      { ...saved, completedAt: "2026-10-26T11:00:03.000Z", duration: 3603 },
    ];
    expect(mergeTrainingStates(base, local, remote).conflicts).toEqual([]);
  });
  it("combines separate completed workouts and preferences without mutating inputs", () => {
    const { base, local, remote } = copies();
    local.workouts.push(workout("phone"));
    remote.workouts.push(workout("mac"));
    local.settings.weeklyGoal = 6;
    remote.settings.dailyStepGoal = 9000;
    const before = structuredClone([base, local, remote]);
    const merged = mergeTrainingStates(base, local, remote);
    expect(merged.conflicts).toEqual([]);
    expect(merged.state.workouts.map((w) => w.id).sort()).toEqual([
      "mac",
      "phone",
    ]);
    expect(merged.state.settings).toMatchObject({
      weeklyGoal: 6,
      dailyStepGoal: 9000,
    });
    expect([base, local, remote]).toEqual(before);
  });
  it("keeps independent step dates and reviews two different totals for the same date", () => {
    const { base, local, remote } = copies();
    base.dailySteps = [{ date: "2026-10-24", steps: 1000 }];
    local.dailySteps = [
      { date: "2026-10-24", steps: 2000 },
      { date: "2026-10-25", steps: 3000 },
    ];
    remote.dailySteps = [
      { date: "2026-10-24", steps: 4000 },
      { date: "2026-10-26", steps: 5000 },
    ];
    expect(mergeTrainingStates(base, local, remote).conflicts).toEqual([
      "Steps: 2026-10-24",
    ]);
    for (const choice of ["local", "remote"] as const) {
      const m = mergeTrainingStates(base, local, remote, choice);
      expect(m.state.dailySteps).toHaveLength(3);
      expect(
        m.state.dailySteps!.find((x) => x.date === "2026-10-24")!.steps,
      ).toBe(choice === "local" ? 2000 : 4000);
    }
  });
  it("applies a deletion against an unchanged record without resurrecting it", () => {
    const { base, local, remote } = copies();
    base.workouts = [workout("old")];
    local.workouts = [];
    local.deletedWorkouts = [
      { workout: workout("old"), deletedAt: "2026-10-26T12:00:00.000Z" },
    ];
    remote.workouts = [workout("old"), workout("new")];
    const m = mergeTrainingStates(base, local, remote);
    expect(m.conflicts).toEqual([]);
    expect(m.state.workouts.map((w) => w.id)).toEqual(["new"]);
    expect(m.state.deletedWorkouts![0].workout.id).toBe("old");
  });
  it("reviews delete-versus-edit and keeps unrelated history whichever edit is chosen", () => {
    const { base, local, remote } = copies();
    base.workouts = [workout("old")];
    local.deletedWorkouts = [
      { workout: workout("old"), deletedAt: "2026-10-26T12:00:00.000Z" },
    ];
    local.workouts = [workout("phone")];
    remote.workouts = [
      { ...workout("old"), notes: "corrected" },
      workout("mac"),
    ];
    expect(mergeTrainingStates(base, local, remote).conflicts).toEqual([
      "Workout: old",
    ]);
    for (const choice of ["local", "remote"] as const) {
      const m = mergeTrainingStates(base, local, remote, choice);
      expect(m.state.workouts.some((w) => w.id === "phone")).toBe(true);
      expect(m.state.workouts.some((w) => w.id === "mac")).toBe(true);
      expect(m.state.workouts.some((w) => w.id === "old")).toBe(
        choice === "remote",
      );
      expect(stateSchema.safeParse(m.state).success).toBe(true);
    }
  });
  it("does not duplicate the same new workout or manufacture an ID for conflicting copies", () => {
    const { base, local, remote } = copies();
    local.workouts = [workout("same")];
    remote.workouts = [workout("same")];
    expect(
      mergeTrainingStates(base, local, remote).state.workouts,
    ).toHaveLength(1);
    remote.workouts[0].exercises[0].sets[0].weight = 70;
    expect(mergeTrainingStates(base, local, remote).conflicts).toEqual([
      "Workout: same",
    ]);
  });
  it("keeps a routine edit together with an offline workout completion", () => {
    const { base, local, remote } = copies();
    local.workouts = [workout("phone")];
    remote.routines[0].exercises[0].repMax = 20;
    const m = mergeTrainingStates(base, local, remote);
    expect(m.conflicts).toEqual([]);
    expect(m.state.workouts).toHaveLength(1);
    expect(m.state.routines[0].exercises[0].repMax).toBe(20);
  });
  it("does not overwrite two edits to the same routine or live draft", () => {
    const { base, local, remote } = copies();
    local.routines[0].name = "Phone routine";
    remote.routines[0].name = "Server routine";
    const m = mergeTrainingStates(base, local, remote);
    expect(m.conflicts).toEqual(["Routine: Phone routine"]);
    expect(
      mergeTrainingStates(base, local, remote, "local").state.routines[0].name,
    ).toBe("Phone routine");
    expect(
      mergeTrainingStates(base, local, remote, "remote").state.routines[0].name,
    ).toBe("Server routine");
  });
  it("preserves separate records when choosing between conflicting settings", () => {
    const { base, local, remote } = copies();
    local.settings.weeklyGoal = 6;
    remote.settings.weeklyGoal = 2;
    local.workouts = [workout("phone")];
    remote.workouts = [workout("mac")];
    for (const choice of ["local", "remote"] as const) {
      const m = mergeTrainingStates(base, local, remote, choice);
      expect(m.state.workouts).toHaveLength(2);
      expect(m.state.settings.weeklyGoal).toBe(choice === "local" ? 6 : 2);
    }
  });
  it("keeps local routine reordering while accepting remote additions", () => {
    const { base, local, remote } = copies();
    local.routines.reverse();
    remote.routines.push({
      ...structuredClone(remote.routines[0]),
      id: "new-routine",
      name: "New",
    });
    const m = mergeTrainingStates(base, local, remote);
    expect(m.conflicts).toEqual([]);
    expect(m.state.routines.map((r) => r.id)).toEqual([
      ...local.routines.map((r) => r.id),
      "new-routine",
    ]);
  });
  it("requires review if combining valid versions would break exercise references", () => {
    const { base, local, remote } = copies();
    const custom = { ...EXERCISES[0], id: "custom", custom: true };
    base.customExercises = [custom];
    local.customExercises = [];
    remote.customExercises = [custom];
    remote.routines[0].exercises.push({
      ...remote.routines[0].exercises[0],
      exerciseId: "custom",
    });
    expect(mergeTrainingStates(base, local, remote).structural).toBe(true);
  });
  it("compares JSON objects without depending on key insertion order", () => {
    expect(sameState({ a: 1, b: 2 }, { b: 2, a: 1 })).toBe(true);
  });
});
