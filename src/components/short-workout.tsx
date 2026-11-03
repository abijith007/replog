"use client";
import { useState } from "react";
import type { Draft, Exercise } from "@/lib/model";
import { estimatedWorkoutMinutes, shortWorkout } from "@/lib/short-workout";
import { Modal } from "./ui";

export default function ShortWorkout({
  draft,
  exercises,
  onApply,
  onClose,
}: {
  draft: Draft;
  exercises: Exercise[];
  onApply: (minutes: 30 | 45) => void;
  onClose: () => void;
}) {
  const [minutes, setMinutes] = useState<30 | 45>(30);
  const plan = shortWorkout(draft, minutes);
  const count = (entry: Draft) =>
    entry.exercises.reduce((sum, exercise) => sum + exercise.sets.length, 0);
  return (
    <Modal
      title="Short workout"
      subtitle="A smaller session for today. Your saved routine stays complete."
      onClose={onClose}
      className="short-workout-modal"
    >
      <div
        className="short-workout-time"
        role="group"
        aria-label="Workout time budget"
      >
        {([30, 45] as const).map((value) => (
          <button
            key={value}
            className="btn secondary"
            aria-pressed={minutes === value}
            onClick={() => setMinutes(value)}
          >
            {value} minutes
          </button>
        ))}
      </div>
      <p className="short-workout-estimate">
        About {estimatedWorkoutMinutes(plan)} min · {count(plan)} sets{" "}
        <small>{count(draft) - count(plan)} unlogged sets removed</small>
      </p>
      <p className="fineprint">
        Keeps the first two movements and every entered set. Accessory sets are
        trimmed first. Timing is an estimate; no rest timer starts.
      </p>
      <ul className="short-workout-lineup">
        {plan.exercises.map((entry) => (
          <li key={entry.exerciseId}>
            <span>
              {exercises.find((row) => row.id === entry.exerciseId)?.name ??
                "Exercise"}
            </span>
            <small>
              {entry.sets.length} {entry.target?.duration ? "holds" : "sets"}
            </small>
          </li>
        ))}
      </ul>
      <div className="modal-actions">
        <button className="btn secondary" onClick={onClose}>
          Keep full session
        </button>
        <button className="btn primary" onClick={() => onApply(minutes)}>
          Use this session
        </button>
      </div>
    </Modal>
  );
}
