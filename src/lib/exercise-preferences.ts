import type { AppState, WeightUnit } from "./model";
import { toDisplay, toKg } from "./units";

export function pickerIncrement(
  state: AppState,
  exerciseId: string,
  unit: WeightUnit,
) {
  const increment = state.settings.exercisePreferences?.[exerciseId]?.increment;
  return increment
    ? toDisplay(toKg(increment.value, increment.unit), unit)
    : undefined;
}

export function progressionIncrement(state: AppState, exerciseId: string) {
  const increment = state.settings.exercisePreferences?.[exerciseId]?.increment;
  return increment
    ? toKg(increment.value, increment.unit)
    : state.settings.increment;
}
