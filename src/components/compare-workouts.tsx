"use client";

import { useState } from "react";
import type { AppState, Exercise, WeightUnit, Workout } from "@/lib/model";
import { exerciseLoadLabel } from "@/lib/exercise-load";
import { isTimedHold } from "@/lib/exercise-tracking";
import { toDisplayDistance } from "@/lib/units";
import { num } from "./ui";

const date = (workout: Workout) =>
  new Date(workout.startedAt).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

export default function CompareWorkouts({
  workout,
  history,
  exercises,
  unit,
  distanceUnit,
}: {
  workout: Workout;
  history: Workout[];
  exercises: Exercise[];
  unit: WeightUnit;
  distanceUnit: NonNullable<AppState["settings"]["distanceUnit"]>;
}) {
  const candidates = history
    .filter((entry) => entry.id !== workout.id && !entry.sample)
    .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
  const earlier = candidates.filter(
    (entry) => Date.parse(entry.startedAt) < Date.parse(workout.startedAt),
  );
  const first =
    earlier.find((entry) =>
      workout.routineId
        ? entry.routineId === workout.routineId
        : entry.name === workout.name,
    ) ??
    earlier[0] ??
    candidates[0];
  const [selection, setSelection] = useState(first?.id ?? "");
  const other = candidates.find((entry) => entry.id === selection) ?? first;

  if (!other)
    return <p className="fineprint">Log another workout to compare sets.</p>;

  const ids = [
    ...new Set(
      [...workout.exercises, ...other.exercises].map(
        (entry) => entry.exerciseId,
      ),
    ),
  ];
  return (
    <div className="session-compare">
      <label>
        Compare with
        <select
          value={other.id}
          onChange={(event) => setSelection(event.currentTarget.value)}
        >
          {candidates.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.name} · {date(entry)}
            </option>
          ))}
        </select>
      </label>
      {ids.map((id) => {
        const exercise = exercises.find((entry) => entry.id === id);
        const setsFor = (session: Workout) =>
          session.exercises
            .filter((entry) => entry.exerciseId === id)
            .flatMap((entry) =>
              entry.sets
                .filter((set) => set.done && set.kind !== "warmup")
                .map((set) => {
                  if (isTimedHold(entry))
                    return `${num(set.duration ?? 0)} sec hold`;
                  if (entry.tracking === "cardio") {
                    const time = `${num((set.duration ?? 0) / 60, 2)} min`;
                    const distance = set.distance
                      ? ` · ${num(toDisplayDistance(set.distance, distanceUnit), 2)} ${distanceUnit}`
                      : "";
                    return time + distance;
                  }
                  return `${exerciseLoadLabel(set.weight, unit, exercise)} × ${set.reps}`;
                }),
            );
        const current = setsFor(workout);
        const previous = setsFor(other);
        const count = Math.max(current.length, previous.length);
        if (!count) return null;
        return (
          <table key={id}>
            <caption>{exercise?.name ?? "Saved exercise"}</caption>
            <thead>
              <tr>
                <th scope="col">Set</th>
                <th scope="col">Selected workout</th>
                <th scope="col">Comparison</th>
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: count }, (_, index) => (
                <tr key={index}>
                  <th scope="row">{index + 1}</th>
                  <td>{current[index] ?? "—"}</td>
                  <td>{previous[index] ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        );
      })}
    </div>
  );
}
