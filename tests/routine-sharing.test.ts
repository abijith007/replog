import { describe, it, expect } from "vitest";
import { initialState } from "../src/lib/exercises";
import {
  shareRoutine,
  parseSharedRoutine,
  importSharedRoutine,
} from "../src/lib/routine-sharing";
import { stateSchema } from "../src/lib/model";
import { validateReferences } from "../src/lib/training";
import { EXERCISES } from "../src/lib/exercises";
describe("private portable routines", () => {
  it("exports targets without history, weights, user data, schedule or notes by default", () => {
    const s = initialState();
    s.routines[0].description = "Private description";
    s.routines[0].exercises[0].notes = "Private cue";
    const shared = shareRoutine(s, "upper-a"),
      text = JSON.stringify(shared);
    expect(text).not.toContain("Private");
    expect(shared.exercises[0].definition.instructions).toBe("");
    expect(text).not.toMatch(
      /"(?:workouts|weight|measurements|days|settings|email)":/,
    );
    expect(parseSharedRoutine(text)).toEqual(shared);
    expect(shareRoutine(s, "upper-a", true).description).toBe(
      "Private description",
    );
  });
  it("imports as a new unscheduled routine while retaining existing workouts, templates and preferences", () => {
    const source = initialState(),
      target = initialState(),
      before = structuredClone(target);
    const imported = importSharedRoutine(
      target,
      shareRoutine(source, "upper-a"),
      "My shared Push",
    );
    expect(target).toEqual(before);
    expect(imported.routines).toHaveLength(target.routines.length + 1);
    expect(imported.routines.at(-1)).toMatchObject({
      name: "My shared Push",
      days: [],
    });
    expect(imported.routines.at(-1)?.id).not.toBe(source.routines[0].id);
    expect(imported.customExercises).toEqual([]);
    expect(stateSchema.safeParse(imported).success).toBe(true);
  });
  it("transports custom movements and gives them fresh receiver identities", () => {
    const s = initialState();
    s.customExercises.push({
      id: "private-gym-id",
      name: "V Squat",
      muscle: "Quads",
      equipment: "Machine",
      instructions: "private cue",
      custom: true,
    });
    s.routines[0].exercises[0].exerciseId = "private-gym-id";
    const target = importSharedRoutine(
      initialState(),
      shareRoutine(s, "upper-a"),
    );
    expect(target.customExercises[0]).toMatchObject({
      name: "V Squat",
      instructions: "",
    });
    expect(target.customExercises[0].id).not.toBe("private-gym-id");
    expect(
      validateReferences(
        target,
        EXERCISES.map((e) => e.id),
      ),
    ).toBe(true);
  });
  it("reuses an existing exact movement identity without replacing its notes", () => {
    const s = initialState();
    s.customExercises.push({
      id: "source",
      name: "V Squat",
      muscle: "Quads",
      equipment: "Machine",
      instructions: "source",
      custom: true,
    });
    s.routines[0].exercises[0].exerciseId = "source";
    const t = initialState();
    t.customExercises.push({
      ...s.customExercises[0],
      id: "receiver",
      instructions: "my setup",
    });
    const imported = importSharedRoutine(t, shareRoutine(s, "upper-a", true));
    expect(imported.customExercises).toHaveLength(1);
    expect(imported.customExercises[0].instructions).toBe("my setup");
    expect(imported.routines.at(-1)?.exercises[0].exerciseId).toBe("receiver");
  });
  it("preserves supersets using new group IDs and resolves custom name collisions", () => {
    const s = initialState();
    s.routines[0].exercises[0].supersetId = "source-pair";
    s.routines[0].exercises[1].supersetId = "source-pair";
    const file = shareRoutine(s, "upper-a");
    file.exercises[0].definition = {
      ...file.exercises[0].definition,
      id: "custom-bench",
      equipment: "Machine",
    };
    const imported = importSharedRoutine(initialState(), file),
      r = imported.routines.at(-1)!;
    expect(imported.customExercises[0].name).toBe("Bench Press (shared 2)");
    expect(r.exercises[0].supersetId).toBe(r.exercises[1].supersetId);
    expect(r.exercises[0].supersetId).not.toBe("source-pair");
  });
  it("rejects account backups, excess fields, duplicate exercises, invalid targets, oversized files and full libraries", () => {
    const s = initialState(),
      file = shareRoutine(s, "upper-a");
    expect(() =>
      parseSharedRoutine(JSON.stringify({ ...file, state: s })),
    ).toThrow();
    expect(() => parseSharedRoutine(" ".repeat(256 * 1024 + 1))).toThrow();
    expect(() =>
      parseSharedRoutine(
        JSON.stringify({
          ...file,
          exercises: [file.exercises[0], file.exercises[0]],
        }),
      ),
    ).toThrow();
    expect(() =>
      importSharedRoutine(s, {
        ...file,
        exercises: [
          {
            ...file.exercises[0],
            prescription: {
              ...file.exercises[0].prescription,
              repMin: 100,
              repMax: 1,
            },
          },
        ],
      }),
    ).toThrow();
    s.routines = Array.from({ length: 100 }, (_, i) => ({
      ...s.routines[0],
      id: `routine-${i}`,
    }));
    expect(() => importSharedRoutine(s, file)).toThrow(/full/);
  });
});
