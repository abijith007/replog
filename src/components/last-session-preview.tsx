"use client";
import type { Exercise, WeightUnit } from "@/lib/model";
import type { lastExerciseSession } from "@/lib/last-session";
import { exerciseLoadLabel } from "@/lib/exercise-load";
import { num } from "./ui";

export default function LastSessionPreview({
  session,
  exercise,
  unit,
  expanded = false,
}: {
  session: ReturnType<typeof lastExerciseSession>;
  exercise: Exercise;
  unit: WeightUnit;
  expanded?: boolean;
}) {
  if (!session) return null;
  const date = new Date(session.workout.completedAt);
  const Container = expanded ? "section" : "details";
  return (
    <Container className="last-session-preview">
      {!expanded && (
        <summary aria-label={`Last session for ${exercise.name}`}>
          <span>
            Last comparable session ·{" "}
            {date.toLocaleDateString(undefined, {
              month: "short",
              day: "numeric",
            })}
          </span>
          <small>
            {session.sets.length}{" "}
            {session.exercise.tracking === "cardio"
              ? session.sets.length === 1
                ? "interval"
                : "intervals"
              : session.sets.length === 1
                ? "set"
                : "sets"}
          </small>
        </summary>
      )}
      <div className="last-session-content">
        {expanded && (
          <p>
            Last comparable session ·{" "}
            {date.toLocaleDateString(undefined, {
              month: "short",
              day: "numeric",
              year: "numeric",
            })}
          </p>
        )}
        <p>
          {session.workout.name} ·{" "}
          {date.toLocaleTimeString(undefined, {
            hour: "numeric",
            minute: "2-digit",
          })}
        </p>
        <ol>
          {session.sets.map((row) => (
            <li key={row.id}>
              {session.exercise.tracking === "cardio"
                ? `${num((row.duration ?? 0) / 60, 1)} min`
                : exercise.timed || session.exercise.target?.duration
                  ? `${num(row.duration ?? 0)} seconds`
                  : `${exerciseLoadLabel(row.weight, unit, exercise)} × ${row.reps}`}
            </li>
          ))}
        </ol>
        {session.exercise.notes && (
          <p className="last-session-note">
            <strong>Exercise notes</strong>
            {session.exercise.notes}
          </p>
        )}
        {session.workout.notes && (
          <p className="last-session-note">
            <strong>Session notes</strong>
            {session.workout.notes}
          </p>
        )}
      </div>
    </Container>
  );
}
