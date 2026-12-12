import { z } from "zod";
import { routineSchema, routineExerciseSchema, type Routine } from "./model";

// An unfinished form can have a blank name or temporarily invalid rep targets.
const number = z.number().finite().min(0).max(86400);
const editableRoutine = z.object({
  ...routineSchema.shape,
  name: z.string().max(100),
  exercises: z
    .array(
      z.object({
        ...routineExerciseSchema.shape,
        sets: number,
        repMin: number,
        repMax: number,
        rest: number,
      }),
    )
    .max(40),
});
const record = z.object({
  version: z.literal(1),
  base: z.string().max(250000),
  draft: editableRoutine,
});

export function readRoutineDraft(raw: string | null, routine?: Routine) {
  if (!raw || raw.length > 500000) return null;
  try {
    const result = record.safeParse(JSON.parse(raw));
    if (!result.success || (routine && result.data.draft.id !== routine.id))
      return null;
    return {
      draft: result.data.draft as Routine,
      stale: result.data.base !== JSON.stringify(routine ?? null),
    };
  } catch {
    return null;
  }
}
export function serializeRoutineDraft(draft: Routine, base?: Routine) {
  return JSON.stringify({
    version: 1,
    base: JSON.stringify(base ?? null),
    draft,
  });
}
