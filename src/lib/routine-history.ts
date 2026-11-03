import { uid, type AppState, type Routine } from "./model";

/** Bound optional undo snapshots without crowding out the actual training log. */
export function retainRoutineVersions(
  state: AppState,
  revisions: NonNullable<AppState["routineRevisions"]>,
) {
  const bytes = (value: unknown) =>
    new TextEncoder().encode(JSON.stringify(value)).length;
  const budget = Math.max(
    0,
    Math.min(
      512 * 1024,
      5 * 1024 * 1024 - 16384 - bytes({ ...state, routineRevisions: [] }),
    ),
  );
  let used = 0;
  const counts = new Map<string, number>();
  return revisions
    .filter((row) => {
      const size = bytes(row) + 1;
      const count = counts.get(row.routineId) ?? 0;
      if (count >= 10 || used + size > budget) return false;
      used += size;
      counts.set(row.routineId, count + 1);
      return true;
    })
    .slice(0, 50);
}

export function saveRoutineVersion(
  state: AppState,
  routine: Routine,
): AppState {
  const old = state.routines.find((row) => row.id === routine.id);
  if (old && JSON.stringify(old) === JSON.stringify(routine)) return state;
  const revisions = old
    ? [
        {
          id: uid(),
          routineId: old.id,
          savedAt: new Date().toISOString(),
          routine: (() => {
            const { variations, ...lineup } = structuredClone(old);
            void variations;
            return lineup;
          })(),
        },
        ...(state.routineRevisions ?? []),
      ]
    : (state.routineRevisions ?? []);
  const routines = old
    ? state.routines.map((row) => (row.id === routine.id ? routine : row))
    : [...state.routines, routine];
  const retained = retainRoutineVersions({ ...state, routines }, revisions);
  return {
    ...state,
    routines,
    ...(retained.length || state.routineRevisions
      ? { routineRevisions: retained }
      : {}),
  };
}

export function restoreRoutineLineup(
  state: AppState,
  revisionId: string,
): AppState {
  const revision = state.routineRevisions?.find((row) => row.id === revisionId);
  const current = state.routines.find((row) => row.id === revision?.routineId);
  if (!revision || !current)
    throw new Error("This routine version is no longer available.");
  return saveRoutineVersion(state, {
    ...current,
    exercises: structuredClone(revision.routine.exercises),
  });
}
