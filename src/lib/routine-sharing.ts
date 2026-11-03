import { z } from "zod";
import {
  type AppState,
  type Exercise,
  type Routine,
  exerciseSchema,
  routineExerciseSchema,
  uid,
} from "./model";
import { EXERCISES } from "./exercises";
const { exerciseId: _sourceExerciseId, ...prescriptionFields } =
  routineExerciseSchema.shape;
const prescription = z
  .strictObject(prescriptionFields)
  .refine((x) => x.repMax >= x.repMin, {
    message: "Maximum reps must be at least minimum reps.",
  });
const movement = z.strictObject({
  definition: exerciseSchema.omit({ custom: true }).strict(),
  prescription: prescription,
});
export const sharedRoutineSchema = z
  .strictObject({
    format: z.literal("replog-routine"),
    version: z.literal(1),
    name: z.string().trim().min(1).max(100),
    description: z.string().max(3000),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    exercises: z.array(movement).max(40),
  })
  .superRefine((file, ctx) => {
    if (
      new Set(file.exercises.map((e) => e.definition.id)).size !==
      file.exercises.length
    )
      ctx.addIssue({
        code: "custom",
        message: "A shared routine cannot repeat an exercise.",
      });
  });
export type SharedRoutine = z.infer<typeof sharedRoutineSchema>;
export function shareRoutine(
  state: AppState,
  routineId: string,
  includeNotes = false,
): SharedRoutine {
  const routine = state.routines.find((r) => r.id === routineId);
  if (!routine) throw new Error("This routine is no longer available.");
  const library = [...EXERCISES, ...state.customExercises];
  return sharedRoutineSchema.parse({
    format: "replog-routine",
    version: 1,
    name: routine.name,
    description: includeNotes ? routine.description : "",
    color: routine.color,
    exercises: routine.exercises.map((e) => {
      const definition = library.find((x) => x.id === e.exerciseId);
      if (!definition)
        throw new Error("An exercise is missing from this routine.");
      return {
        definition: {
          id: definition.id,
          name: definition.name,
          muscle: definition.muscle,
          equipment: definition.equipment,
          instructions: includeNotes ? definition.instructions : "",
          ...(definition.tracking ? { tracking: definition.tracking } : {}),
        },
        prescription: {
          sets: e.sets,
          repMin: e.repMin,
          repMax: e.repMax,
          rest: e.rest,
          ...(e.duration ? { duration: e.duration } : {}),
          notes: includeNotes ? e.notes : "",
          ...(e.supersetId ? { supersetId: e.supersetId } : {}),
        },
      };
    }),
  });
}
export function parseSharedRoutine(text: string): SharedRoutine {
  if (new TextEncoder().encode(text).byteLength > 256 * 1024)
    throw new Error("Use a routine file smaller than 256 KB.");
  return sharedRoutineSchema.parse(JSON.parse(text));
}
const normalized = (name: string) => name.trim().toLocaleLowerCase();
export function importSharedRoutine(
  state: AppState,
  input: SharedRoutine,
  name = input.name,
): AppState {
  const file = sharedRoutineSchema.parse(input);
  if (state.routines.length >= 100)
    throw new Error("Your routine library is full.");
  if (!name.trim() || name.trim().length > 100)
    throw new Error("Use a routine name between 1 and 100 characters.");
  const custom = [...state.customExercises],
    library = [...EXERCISES, ...custom],
    used = new Set<string>(),
    groupIds = new Map<string, string>();
  const exercises = file.exercises.map(({ definition, prescription }) => {
    const builtin = EXERCISES.find(
      (e) =>
        e.id === definition.id &&
        e.name === definition.name &&
        e.muscle === definition.muscle &&
        e.equipment === definition.equipment,
    );
    let match: Exercise | undefined =
      builtin ??
      library.find(
        (e) =>
          normalized(e.name) === normalized(definition.name) &&
          e.muscle === definition.muscle &&
          e.equipment === definition.equipment,
      );
    if (!match) {
      if (custom.length >= 300)
        throw new Error("Your custom exercise library is full.");
      let resolved = definition.name,
        i = 2;
      while (library.some((e) => normalized(e.name) === normalized(resolved)))
        resolved = `${definition.name.slice(0, 85)} (shared ${i++})`;
      match = { ...definition, id: uid(), name: resolved, custom: true };
      custom.push(match);
      library.push(match);
    }
    if (used.has(match.id))
      throw new Error(
        "This file resolves multiple movements to the same exercise. Edit the source routine before sharing it.",
      );
    used.add(match.id);
    if (prescription.supersetId && !groupIds.has(prescription.supersetId))
      groupIds.set(prescription.supersetId, uid());
    return {
      ...prescription,
      exerciseId: match.id,
      ...(prescription.supersetId
        ? { supersetId: groupIds.get(prescription.supersetId) }
        : {}),
    };
  });
  const routine: Routine = {
    id: uid(),
    name: name.trim(),
    description: file.description,
    color: file.color,
    days: [],
    exercises,
  };
  return {
    ...state,
    customExercises: custom,
    routines: [...state.routines, routine],
  };
}
