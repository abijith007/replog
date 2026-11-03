import type { AppState, Exercise } from "./model";
import { EXERCISES } from "./exercises";

export const supportsMachineSetup = (exercise: Pick<Exercise, "equipment">) =>
  exercise.equipment === "Machine" || exercise.equipment === "Cable";
export const machineSetupScope = (gymId?: string) => gymId || "default";
export function savedMachineSetup(
  state: AppState,
  exerciseId: string,
  gymId?: string,
) {
  return (
    state.settings.exercisePreferences?.[exerciseId]?.machineSetups?.[
      machineSetupScope(gymId)
    ] ?? null
  );
}

/** Omitted fields from older cached apps must not erase saved setup notes. Null explicitly clears a setup. */
export function preserveMachineSetups(
  incoming: AppState,
  current: AppState,
): AppState {
  const known = new Set(
    [...EXERCISES, ...incoming.customExercises].map((e) => e.id),
  );
  let preferences = incoming.settings.exercisePreferences;
  for (const [id, previous] of Object.entries(
    current.settings.exercisePreferences ?? {},
  )) {
    if (!known.has(id) || !previous.machineSetups) continue;
    const next = preferences?.[id];
    preferences = {
      ...preferences,
      [id]: {
        ...next,
        machineSetups: { ...previous.machineSetups, ...next?.machineSetups },
      },
    };
  }
  return preferences === incoming.settings.exercisePreferences
    ? incoming
    : {
        ...incoming,
        settings: { ...incoming.settings, exercisePreferences: preferences },
      };
}
