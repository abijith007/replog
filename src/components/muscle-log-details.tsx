"use client";
import { useState } from "react";
import type { WeightUnit } from "@/lib/model";
import type { muscleExerciseLogs } from "@/lib/training-overview";
import { exerciseLoadLabel } from "@/lib/exercise-load";
import { isTimedHold } from "@/lib/exercise-tracking";
import { num } from "./ui";

export default function MuscleLogDetails({
  entries,
  muscle,
  unit,
}: {
  entries: ReturnType<typeof muscleExerciseLogs>;
  muscle: string;
  unit: WeightUnit;
}) {
  const [limit, setLimit] = useState(5);
  return (
    <div className="muscle-log-details">
      {entries.length ? (
        <>
          <ul className="muscle-log-list">
            {entries.slice(0, limit).map((log, index) => (
              <li key={`${log.workoutId}-${log.exercise.id}-${index}`}>
                <div className="muscle-log-heading">
                  <strong>{log.exercise.name}</strong>
                  <small>
                    {log.sets.length}{" "}
                    {isTimedHold(log.entry)
                      ? log.sets.length === 1
                        ? "hold"
                        : "holds"
                      : log.sets.length === 1
                        ? "set"
                        : "sets"}
                  </small>
                </div>
                <p>
                  <time dateTime={log.performedAt}>
                    {new Date(log.performedAt).toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </time>{" "}
                  · {log.sessionName}
                </p>
                <ol
                  className="muscle-log-sets"
                  aria-label={`${log.exercise.name} completed sets`}
                >
                  {log.sets.map((row, i) => (
                    <li key={row.id}>
                      <span className="muscle-log-number">{i + 1}</span>
                      {isTimedHold(log.entry)
                        ? `${num(row.duration ?? 0)} sec`
                        : `${exerciseLoadLabel(row.weight, unit, log.exercise)} × ${row.reps}`}
                      {row.kind !== "normal" && <small>{row.kind}</small>}
                    </li>
                  ))}
                </ol>
              </li>
            ))}
          </ul>
          {entries.length > limit && (
            <button
              className="text-btn"
              onClick={() => setLimit((value) => value + 5)}
            >
              Show {Math.min(5, entries.length - limit)} more entries (
              {entries.length - limit} remaining)
            </button>
          )}
        </>
      ) : (
        <p className="muscle-log-empty">
          No {muscle.toLowerCase()} working sets logged in this period.
        </p>
      )}
    </div>
  );
}
