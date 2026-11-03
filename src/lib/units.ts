import type { AppState, Draft, WeightUnit, WorkoutExercise } from "./model";

export const KG_TO_LB = 2.2046226218;
export const toDisplay = (kg: number, unit: WeightUnit) =>
  unit === "lb" ? kg * KG_TO_LB : kg;
export const toKg = (value: number, unit: WeightUnit) =>
  unit === "lb" ? value / KG_TO_LB : value;
export const unitLabel = (unit: WeightUnit) => (unit === "lb" ? "lbs" : "kg");
export const getWorkoutUnit = (settings: AppState["settings"]) => settings.unit;
export const getReportUnit = (settings: AppState["settings"]) =>
  settings.reportUnit ?? settings.unit;
export const getBodyweightUnit = (settings: AppState["settings"]) =>
  settings.bodyweightUnit ?? settings.unit;
export const getSessionUnit = (
  draft: Pick<Draft, "unit">,
  settings: AppState["settings"],
) => draft.unit ?? getWorkoutUnit(settings);
export const getExerciseUnit = (
  exercise: Pick<WorkoutExercise, "unit">,
  sessionUnit: WeightUnit,
) => exercise.unit ?? sessionUnit;

/** Unit changes update display metadata only; the recorded mass remains in kilograms. */
export function setSessionUnit(draft: Draft, unit: WeightUnit): Draft {
  return {
    ...draft,
    unit,
    exercises: draft.exercises.map((exercise) => {
      const { unit: override, ...rest } = exercise;
      void override;
      return rest;
    }),
  };
}
export function setExerciseUnit(
  draft: Draft,
  index: number,
  unit: WeightUnit,
): Draft {
  return {
    ...draft,
    exercises: draft.exercises.map((e, i) =>
      i === index ? { ...e, unit } : e,
    ),
  };
}
export function normalizeUnits(state: AppState): AppState {
  const settings = state.settings;
  if (
    settings.reportUnit &&
    settings.bodyweightUnit &&
    (!state.draft || state.draft.unit) &&
    (!state.manualDraft || state.manualDraft.unit)
  )
    return state;
  return {
    ...state,
    settings: {
      ...settings,
      reportUnit: getReportUnit(settings),
      bodyweightUnit: getBodyweightUnit(settings),
    },
    ...(state.manualDraft && !state.manualDraft.unit
      ? { manualDraft: { ...state.manualDraft, unit: settings.unit } }
      : {}),
    draft:
      state.draft && !state.draft.unit
        ? { ...state.draft, unit: settings.unit }
        : state.draft,
  };
}
export function updatePreferences(
  state: AppState,
  patch: Partial<AppState["settings"]>,
): AppState {
  const normalized = normalizeUnits(state);
  const selected = patch.activeGymId
    ? normalized.gyms?.find((g) => g.id === patch.activeGymId)
    : undefined;
  const settings = {
    ...normalized.settings,
    ...patch,
    ...(patch.exercisePreferences
      ? {
          exercisePreferences: Object.fromEntries(
            Object.entries({
              ...normalized.settings.exercisePreferences,
              ...patch.exercisePreferences,
            }).map(([id, preference]) => [
              id,
              {
                ...normalized.settings.exercisePreferences?.[id],
                ...preference,
                ...(preference.machineSetups
                  ? {
                      machineSetups: {
                        ...normalized.settings.exercisePreferences?.[id]
                          ?.machineSetups,
                        ...preference.machineSetups,
                      },
                    }
                  : {}),
              },
            ]),
          ),
        }
      : {}),
    ...(selected
      ? {
          equipment: [...selected.equipment],
          plateProfile: structuredClone(selected.plateProfile),
        }
      : {}),
  };
  const gyms = normalized.gyms?.map((g) =>
    g.id === settings.activeGymId
      ? {
          ...g,
          equipment: settings.equipment ?? g.equipment,
          plateProfile: settings.plateProfile ?? g.plateProfile,
        }
      : g,
  );
  return { ...normalized, settings, ...(gyms ? { gyms } : {}) };
}

export const KM_TO_MI = 0.621371192237334;
export const toDisplayDistance = (km: number, unit: "km" | "mi") =>
  unit === "mi" ? km * KM_TO_MI : km;
export const toKmDistance = (value: number, unit: "km" | "mi") =>
  unit === "mi" ? value / KM_TO_MI : value;

export const toLengthDisplay = (cm: number, unit: "cm" | "in") =>
  unit === "in" ? cm / 2.54 : cm;
export const toCm = (value: number, unit: "cm" | "in") =>
  unit === "in" ? value * 2.54 : value;

/** Program scaling rounds an intended suggestion in the logging unit, never the recorded mass. */
export function scaleSuggestedLoad(
  kg: number,
  percent: number,
  unit: WeightUnit = "kg",
) {
  return percent === 100
    ? kg
    : toKg(Math.round(toDisplay(kg, unit) * percent) / 100, unit);
}
