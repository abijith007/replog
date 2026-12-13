import { programExercise } from "./programs";
import { type AppState, type Exercise, exerciseSchema } from "./model";
import { EXERCISES } from "./exercises";
import { createWorkoutExercise } from "./training";
import { swapWorkoutExercise } from "./flexible-routines";
import { manualExercise, swapManualExercise } from "./manual-workouts";
export function addExerciseToLibrary(
  state: AppState,
  input: Exercise,
): AppState {
  const exercise = exerciseSchema.parse({ ...input, custom: true });
  if (state.customExercises.length >= 300)
    throw new Error(
      "Your custom exercise library is full. Remove an unused exercise first.",
    );
  const all = [...EXERCISES, ...state.customExercises];
  if (all.some((e) => e.id === exercise.id))
    throw new Error(
      "This exercise already exists. Choose it from the library.",
    );
  if (
    all.some(
      (e) =>
        e.name.normalize("NFKC").trim().toLowerCase() ===
        exercise.name.normalize("NFKC").trim().toLowerCase(),
    )
  )
    throw new Error(
      "An exercise with this name already exists. Choose it from the library.",
    );
  return { ...state, customExercises: [...state.customExercises, exercise] };
}
/** Add the library identity and its session reference in one state update. */
export function createSessionExercise(
  state: AppState,
  exercise: Exercise,
  mode: "live" | "manual",
  slot: "add" | number,
  replaceLoggedSets = false,
): AppState {
  const draft = mode === "live" ? state.draft : state.manualDraft;
  if (!draft) throw new Error("Open a workout before adding an exercise.");
  if (slot === "add" && draft.exercises.length >= 40)
    throw new Error("This workout already has 40 exercises.");
  const next = addExerciseToLibrary(state, exercise);
  if (mode === "manual") {
    const d = next.manualDraft!;
    return {
      ...next,
      manualDraft:
        slot === "add"
          ? {
              ...d,
              exercises: [
                ...d.exercises,
                manualExercise(next, exercise.id, d.performedOn),
              ],
            }
          : swapManualExercise(next, d, slot, exercise.id),
    };
  }
  const d = next.draft!;
  return {
    ...next,
    draft:
      slot === "add"
        ? {
            ...d,
            exercises: [
              ...d.exercises,
              ...(d.programContext
                ? [
                    programExercise(
                      createWorkoutExercise(next, exercise.id),
                      d.programContext,
                      d.unit ?? state.settings.unit,
                    ),
                  ]
                : [createWorkoutExercise(next, exercise.id)]),
            ],
          }
        : swapWorkoutExercise(next, d, slot, exercise.id, replaceLoggedSets),
  };
}
