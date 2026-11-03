import { isTimedHold } from "./exercise-tracking";
import type { AppState, Exercise, Workout } from "./model";
import { exerciseLoadLabel } from "./exercise-load";
import { toDisplayDistance } from "./units";
export type CardOptions = {
  mode: "session" | "lift";
  exerciseId: string;
  showTitle: boolean;
  showDate: boolean;
  showDuration: boolean;
  showExercises: boolean;
  showWeights: boolean;
};
const format = (n: number) =>
  n.toLocaleString(undefined, { maximumFractionDigits: 2 });
export function workoutCardContent(
  w: Workout,
  state: AppState,
  exercises: Exercise[],
  options: CardOptions,
) {
  const unit = state.settings.reportUnit ?? state.settings.unit,
    completed = w.exercises.flatMap((e) => e.sets.filter((s) => s.done)),
    rows = w.exercises.map((e) => {
      const definition = exercises.find((x) => x.id === e.exerciseId),
        sets = e.sets.filter((s) => s.done);
      return {
        title: options.showExercises
          ? (definition?.name ?? "Exercise")
          : "Exercise",
        detail: isTimedHold(e)
          ? sets.map((s) => `${format(s.duration ?? 0)} sec hold`).join(" / ")
          : e.tracking === "cardio"
            ? `${options.showDuration ? `${format(sets.reduce((n, s) => n + (s.duration ?? 0), 0) / 60)} min` : `${sets.length} logged intervals`}${
                options.showWeights
                  ? ` · ${format(
                      toDisplayDistance(
                        sets.reduce((n, s) => n + (s.distance ?? 0), 0),
                        state.settings.distanceUnit ?? "km",
                      ),
                    )} ${state.settings.distanceUnit ?? "km"}`
                  : ""
              }`
            : options.showWeights
              ? sets
                  .map(
                    (s) =>
                      `${exerciseLoadLabel(s.weight, unit, definition)} × ${s.reps}`,
                  )
                  .join("  /  ")
              : `${sets.length} logged sets`,
      };
    });
  let title = options.showTitle ? w.name : "Workout complete",
    eyebrow = "WORKOUT COMPLETE",
    highlight = "";
  if (options.mode === "lift") {
    const exercise = w.exercises.find(
        (e) => e.exerciseId === options.exerciseId && e.tracking !== "cardio",
      ),
      best = exercise?.sets
        .filter((s) => s.done && s.kind !== "warmup")
        .sort((a, b) => b.weight - a.weight || b.reps - a.reps)[0];
    const prior = state.workouts
      .filter((x) => x.id !== w.id && !x.sample && x.startedAt < w.startedAt)
      .flatMap((x) =>
        x.exercises
          .filter(
            (e) =>
              e.exerciseId === options.exerciseId && e.tracking !== "cardio",
          )
          .flatMap((e) => e.sets.filter((s) => s.done && s.kind !== "warmup")),
      );
    const record =
      !w.sample &&
      best &&
      prior.length > 0 &&
      prior.every(
        (s) =>
          s.weight < best.weight ||
          (s.weight === best.weight && s.reps < best.reps),
      );
    eyebrow = record ? "PERSONAL RECORD" : "LIFT HIGHLIGHT";
    title = options.showExercises
      ? (exercises.find((e) => e.id === options.exerciseId)?.name ??
        "Lift highlight")
      : "Lift highlight";
    highlight =
      best && options.showWeights
        ? `${exerciseLoadLabel(
            best.weight,
            unit,
            exercises.find((e) => e.id === options.exerciseId),
          )} × ${best.reps}`
        : "A session worth remembering";
  }
  if (w.sample) eyebrow = "SAMPLE WORKOUT";
  return {
    eyebrow,
    title,
    date: options.showDate
      ? new Date(w.startedAt).toLocaleDateString(undefined, {
          month: "long",
          day: "numeric",
          year: "numeric",
        })
      : "",
    duration:
      options.showDuration && w.durationRecorded !== false
        ? `${Math.round(w.duration / 60)} MIN`
        : "",
    count: `${completed.length} LOGGED ENTRIES`,
    rows: options.mode === "session" ? rows.slice(0, 6) : [],
    more: options.mode === "session" ? Math.max(0, rows.length - 6) : 0,
    highlight,
  };
}
