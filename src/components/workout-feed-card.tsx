"use client";
import WorkoutHighlight from "./workout-highlight";
import ExerciseVisual from "./exercise-visual";
import {
  ChevronRight,
  ChevronDown,
  Clock3,
  Dumbbell,
  TrendingUp,
  Activity,
} from "lucide-react";
import type { AppState, Exercise, Workout } from "@/lib/model";
import { volume, workSets } from "@/lib/training";
import { getReportUnit, toDisplay, unitLabel } from "@/lib/units";
import { num } from "./ui";

export default function WorkoutFeedCard({
  workout: w,
  state,
  exercises,
  onOpen,
  className = "",
}: {
  workout: Workout;
  state: AppState;
  exercises: Exercise[];
  onOpen: () => void;
  className?: string;
}) {
  const unit = getReportUnit(state.settings);
  const dateLabel = new Date(w.startedAt).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const entryLabel = w.sample
    ? " · SAMPLE"
    : w.entryMode === "manual"
      ? " · LOGGED LATER"
      : "";
  const movements = w.exercises.filter((e) => e.sets.some((s) => s.done));
  const cardio = w.exercises
    .filter((e) => e.tracking === "cardio")
    .flatMap((e) => e.sets.filter((s) => s.done))
    .reduce((n, s) => n + (s.duration ?? 0) / 60, 0);
  return (
    <article
      className={`workout-feed-card ${className}`}
      aria-label={`${w.name} workout card`}
    >
      <button
        className="workout-feed-open"
        onClick={onOpen}
        aria-label={`View ${w.name} ${dateLabel}${entryLabel}`}
      >
        <span className="feed-title">
          <h3>{w.name}</h3>
          <span className="feed-date">
            {" "}
            <time dateTime={w.startedAt}>{dateLabel}</time>
            {entryLabel}
          </span>
        </span>
        <ChevronRight size={18} />
      </button>
      <div className="feed-bottom">
        <WorkoutHighlight
          workout={w}
          history={state.workouts}
          exercises={exercises}
          unit={unit}
        />
        <details className="feed-movements">
          <summary>
            {movements.length}{" "}
            {movements.length === 1 ? "exercise" : "exercises"}
            <ChevronDown size={14} aria-hidden="true" />
          </summary>
          <div className="feed-metrics">
            <span>
              <Clock3 size={14} />
              {w.durationRecorded === false
                ? "Time unlogged"
                : `${Math.round(w.duration / 60)} min`}
            </span>
            <span>
              <Dumbbell size={14} />
              {workSets(w).length} sets
            </span>
            {cardio && !workSets(w).length ? (
              <span>
                <Activity size={14} />
                {num(cardio, 1)} min cardio
              </span>
            ) : (
              <span>
                <TrendingUp size={14} />
                {num(toDisplay(volume(w), unit))} {unitLabel(unit)}
              </span>
            )}
          </div>
          <ul>
            {movements.map((e, i) => {
              const definition = exercises.find((x) => x.id === e.exerciseId);
              return (
                <li key={`${e.exerciseId}-${i}`}>
                  <span className="feed-movement-icon">
                    <ExerciseVisual exercise={definition} size={24} />
                  </span>
                  <div>
                    <strong>{definition?.name ?? "Saved exercise"}</strong>
                    <small>
                      {
                        e.sets.filter((s) => s.done && s.kind !== "warmup")
                          .length
                      }{" "}
                      {e.tracking === "cardio" ? "intervals" : "working sets"}
                      {definition ? ` · ${definition.muscle}` : ""}
                    </small>
                  </div>
                </li>
              );
            })}
          </ul>
        </details>
      </div>
    </article>
  );
}
