import { describe, expect, it } from "vitest";
import { initialState, EXERCISES } from "../src/lib/exercises";
import { createWorkoutExercise, makeDraft } from "../src/lib/training";
import { unfinishedSets } from "../src/lib/unfinished-sets";
import { repRangeBests } from "../src/lib/rep-range-bests";
import {
  savedMachineSetup,
  preserveMachineSetups,
} from "../src/lib/machine-setups";
import { updatePreferences, toKg, toDisplay } from "../src/lib/units";
import { mergeTrainingStates } from "../src/lib/sync-merge";
import { stateSchema, type Workout } from "../src/lib/model";

describe("logging refinements", () => {
  it("reviews partial entries without counting suggested weights or requiring a checkmark", () => {
    const state = initialState(),
      draft = makeDraft(state);
    draft.exercises = [createWorkoutExercise(state, "chest-machine")];
    const rows = draft.exercises[0].sets;
    rows[0] = {
      ...rows[0],
      weight: 60,
      reps: 8,
      entered: { weight: true, reps: true },
    };
    rows[1] = {
      ...rows[1],
      weight: 60,
      entered: { weight: true, reps: false },
    };
    rows[2].weight = 60;
    expect(unfinishedSets(draft)).toEqual([
      {
        exerciseId: "chest-machine",
        setId: rows[1].id,
        index: 1,
        missing: "reps",
      },
    ]);
    rows[1] = {
      ...rows[1],
      weight: 0,
      reps: 10,
      entered: { weight: false, reps: true },
    };
    expect(unfinishedSets(draft)[0].missing).toBe("weight");
    rows[1].entered!.weight = true; // Explicit zero is valid, unlike an untouched suggested zero.
    expect(unfinishedSets(draft)).toEqual([]);
  });

  it("treats distance without time as partial, and accepts holds and bodyweight sets", () => {
    const state = initialState(),
      draft = makeDraft(state);
    const cardio = EXERCISES.find((e) => e.tracking === "cardio")!;
    draft.exercises = [
      createWorkoutExercise(state, cardio.id),
      createWorkoutExercise(state, "plank"),
      createWorkoutExercise(state, "pullup"),
    ];
    draft.exercises[0].sets[0].distance = 2;
    Object.assign(draft.exercises[1].sets[0], {
      duration: 30,
      entered: { weight: false, reps: false, duration: true },
    });
    Object.assign(draft.exercises[2].sets[0], {
      weight: 0,
      reps: 8,
      entered: { weight: true, reps: true },
    });
    expect(unfinishedSets(draft)).toEqual([
      {
        exerciseId: cardio.id,
        setId: draft.exercises[0].sets[0].id,
        index: 0,
        missing: "duration",
      },
    ]);
    Object.assign(draft.exercises[0].sets[0], {
      duration: 60,
      entered: { weight: false, reps: false, duration: true },
    });
    expect(unfinishedSets(draft)).toEqual([]);
  });

  it("records exact rep counts and excludes estimates, warmups, samples and injury-limited sessions", () => {
    const state = initialState();
    function workout(id: string, weight: number, reps: number): Workout {
      const exercise = createWorkoutExercise(state, "bench");
      exercise.sets = [
        { ...exercise.sets[0], id: `${id}-set`, weight, reps, done: true },
      ];
      return {
        id,
        routineId: null,
        name: "Push",
        startedAt: "2026-10-20T10:00:00Z",
        completedAt: "2026-10-20T11:00:00Z",
        duration: 3600,
        notes: "",
        exercises: [exercise],
      };
    }
    const five = workout("five", 80, 5),
      eight = workout("eight", 70, 8),
      ten = workout("ten", 60, 10);
    const warmup = workout("warmup", 200, 5);
    warmup.exercises[0].sets[0].kind = "warmup";
    const sample = { ...workout("sample", 200, 8), sample: true };
    const injury = {
      ...workout("injury", 200, 10),
      injury: {
        area: "Shoulder",
        notes: "Stopped early",
        cutShort: true,
        excludeFromPerformance: true,
      },
    };
    const future = {
      ...workout("future", 200, 10),
      completedAt: "2027-01-01T11:00:00Z",
    };
    const undone = workout("undone", 200, 8);
    undone.exercises[0].sets[0].done = false;
    const bests = repRangeBests(
      [
        five,
        eight,
        ten,
        workout("twelve", 100, 12),
        warmup,
        sample,
        injury,
        future,
        undone,
      ],
      EXERCISES,
      new Date("2026-11-02T12:00:00Z"),
    );
    expect(
      Object.fromEntries(
        Object.entries(bests.bench).map(([reps, row]) => [reps, row?.weight]),
      ),
    ).toEqual({ 5: 80, 8: 70, 10: 60 });
    const bodyweight = workout("bodyweight", 0, 8);
    bodyweight.exercises[0].exerciseId = "pullup";
    expect(
      repRangeBests([bodyweight], EXERCISES, new Date("2026-11-02T12:00:00Z"))
        .pullup[8]?.weight,
    ).toBe(0);
  });

  it("keeps setups scoped to a gym and preserves them when an older app omits the fields", () => {
    const base = initialState();
    const setup = {
      seat: "3",
      grip: "Neutral",
      startingWeightKg: toKg(45, "lb"),
    };
    const saved = updatePreferences(base, {
      exercisePreferences: {
        "chest-machine": {
          machineSetups: { default: setup, "gym-a": { ...setup, seat: "5" } },
        },
      },
    });
    expect(
      toDisplay(
        savedMachineSetup(saved, "chest-machine")!.startingWeightKg!,
        "lb",
      ),
    ).toBeCloseTo(45);
    expect(savedMachineSetup(saved, "chest-machine", "gym-a")?.seat).toBe("5");
    expect(savedMachineSetup(saved, "chest-machine", "gym-b")).toBeNull();
    const cleared = updatePreferences(saved, {
      exercisePreferences: {
        "chest-machine": { machineSetups: { default: null } },
      },
    });
    expect(savedMachineSetup(cleared, "chest-machine")).toBeNull();
    expect(savedMachineSetup(cleared, "chest-machine", "gym-a")?.seat).toBe(
      "5",
    );
    expect(
      savedMachineSetup(preserveMachineSetups(base, saved), "chest-machine")
        ?.seat,
    ).toBe("3");
    expect(
      savedMachineSetup(preserveMachineSetups(cleared, saved), "chest-machine"),
    ).toBeNull();
    expect(stateSchema.safeParse(saved).success).toBe(true);
  });

  it("merges setup edits from different gyms without duplicating workout data", () => {
    const base = initialState(),
      setup = { seat: "3", grip: "Neutral", startingWeightKg: 20 };
    const local = updatePreferences(base, {
      exercisePreferences: {
        "chest-machine": { machineSetups: { default: setup } },
      },
    });
    const remote = updatePreferences(base, {
      exercisePreferences: {
        "chest-machine": {
          machineSetups: { "gym-a": { ...setup, seat: "5" } },
        },
      },
    });
    const merged = mergeTrainingStates(base, local, remote);
    expect(merged.conflicts).toEqual([]);
    expect(savedMachineSetup(merged.state, "chest-machine")?.seat).toBe("3");
    expect(
      savedMachineSetup(merged.state, "chest-machine", "gym-a")?.seat,
    ).toBe("5");
  });
});
