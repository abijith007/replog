"use client";
import { ChevronRight } from "lucide-react";
import type { WeightUnit, Workout } from "@/lib/model";
import { localDate, volume, workSets } from "@/lib/training";
import { shortDate } from "@/lib/planning";
import { toDisplay, unitLabel } from "@/lib/units";
import { num } from "./ui";

export default function InsightRecentWorkouts({
  workouts,
  unit,
  onHistory,
}: {
  workouts: Workout[];
  unit: WeightUnit;
  onHistory: (workout: Workout) => void;
}) {
  if (!workouts.length) return null;
  return (
    <section
      className="insight-recent-workouts"
      aria-label="Recent workouts analyzed"
    >
      <div className="insight-recent-heading">
        <h4>Recent workouts</h4>
        <span>
          {workouts.length} in this period
          {workouts.length > 3 ? " · latest 3 shown" : ""}
        </span>
      </div>
      <div className="insight-recent-list">
        {workouts.slice(0, 3).map((workout) => {
          const sets = workSets(workout).length;
          const cardio = workout.exercises
            .filter((e) => e.tracking === "cardio")
            .flatMap((e) => e.sets.filter((s) => s.done && s.kind !== "warmup"))
            .reduce((sum, s) => sum + (s.duration ?? 0) / 60, 0);
          const date = shortDate(localDate(workout.startedAt));
          return (
            <button key={workout.id} onClick={() => onHistory(workout)}>
              <span className="insight-recent-title">
                <strong>
                  <span className="sr-only">View </span>
                  {workout.name}
                </strong>
                <time dateTime={workout.startedAt}>{date}</time>
              </span>
              <span className="insight-recent-metrics">
                {workout.durationRecorded === false
                  ? "Time unlogged"
                  : `${num(workout.duration / 60)} min`}
                {sets > 0
                  ? ` · ${sets} sets · ${num(toDisplay(volume(workout), unit))} ${unitLabel(unit)}`
                  : ` · ${num(cardio, 1)} min cardio`}
              </span>
              <ChevronRight size={15} aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </section>
  );
}
