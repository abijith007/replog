import { describe, it, expect } from "vitest";
import { EXERCISES, initialState } from "../src/lib/exercises";
import { matchesExercise } from "../src/lib/exercise-search";
import { exerciseSchema, stateSchema } from "../src/lib/model";

describe("exercise discovery", () => {
  it("finds forearm exercises by muscle, wrist movement and equipment, including spaced names", () => {
    const forearms = EXERCISES.filter(
      (exercise) => exercise.muscle === "Forearms",
    );
    expect(forearms).toHaveLength(6);
    for (const query of ["forearm", "forearms", "fore arm", "fore-arms"]) {
      expect(
        EXERCISES.filter((exercise) => matchesExercise(exercise, query)),
      ).toEqual(forearms);
    }
    expect(
      EXERCISES.filter((exercise) =>
        matchesExercise(exercise, "forearms dumbbell"),
      ),
    ).toHaveLength(2);
    expect(
      EXERCISES.filter((exercise) =>
        matchesExercise(exercise, "forearms wrist"),
      ),
    ).toHaveLength(5);
    expect(
      forearms.every((exercise) => exerciseSchema.safeParse(exercise).success),
    ).toBe(true);
    const state = initialState();
    state.customExercises.push({
      ...forearms[0],
      id: "my-forearm-exercise",
      custom: true,
    });
    expect(stateSchema.parse(state).customExercises[0].muscle).toBe("Forearms");
    expect(EXERCISES.find((exercise) => exercise.id === "hammer")?.muscle).toBe(
      "Biceps",
    );
  });
  it("finds all calf variations by muscle name, singular and common spelling", () => {
    const calves = EXERCISES.filter((exercise) => exercise.muscle === "Calves");
    expect(calves).toHaveLength(6);
    for (const query of ["calf", "calves", "calfs", " CALVES "]) {
      expect(
        EXERCISES.filter((exercise) => matchesExercise(exercise, query)),
      ).toEqual(calves);
    }
    expect(
      calves.every((exercise) => exerciseSchema.safeParse(exercise).success),
    ).toBe(true);
    expect(new Set(EXERCISES.map((exercise) => exercise.id)).size).toBe(
      EXERCISES.length,
    );
    expect(EXERCISES.find((exercise) => exercise.id === "calf")?.name).toBe(
      "Standing Calf Raise",
    );
    expect(
      EXERCISES.find((exercise) => exercise.id === "seated-calf")?.name,
    ).toBe("Seated Calf Raise");
  });
  it("combines words across name, muscle and equipment without requiring their order", () => {
    expect(
      EXERCISES.filter((exercise) =>
        matchesExercise(exercise, "calves dumbbell"),
      ).map((exercise) => exercise.id),
    ).toEqual(["db-calf"]);
    expect(
      EXERCISES.filter((exercise) =>
        matchesExercise(exercise, "bodyweight calves"),
      ),
    ).toHaveLength(2);
    expect(
      EXERCISES.filter((exercise) =>
        matchesExercise(exercise, "single-leg calf"),
      ),
    ).toHaveLength(1);
    expect(
      EXERCISES.some((exercise) => matchesExercise(exercise, "calves chest")),
    ).toBe(false);
    expect(EXERCISES.every((exercise) => matchesExercise(exercise, ""))).toBe(
      true,
    );
    expect(EXERCISES.some((exercise) => matchesExercise(exercise, "V-s"))).toBe(
      false,
    );
    expect(matchesExercise({ ...EXERCISES[0], name: "V-Squat" }, "V-s")).toBe(
      true,
    );
  });
});
