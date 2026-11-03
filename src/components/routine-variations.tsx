"use client";
import { useState } from "react";
import { Check, CopyPlus, Pencil, Play, Plus, Trash2 } from "lucide-react";
import type { AppState, Routine, RoutineVariation } from "@/lib/model";
import { lastVariation } from "@/lib/training-upgrades";
import { Modal } from "./ui";
export function VariationChooser({
  state,
  routine,
  onStart,
  onClose,
}: {
  state: AppState;
  routine: Routine;
  onStart: (id?: string) => void;
  onClose: () => void;
}) {
  const last = lastVariation(state, routine),
    [selected, setSelected] = useState(last ?? "");
  const choices = [
    { id: "", name: routine.name, exercises: routine.exercises },
    ...(routine.variations ?? []),
  ];
  return (
    <Modal
      title="Choose today’s lineup"
      subtitle={`${routine.name} · your weekly schedule stays the same.`}
      onClose={onClose}
    >
      <div
        className="variation-choices"
        role="group"
        aria-label="Routine lineup"
      >
        {choices.map((v) => (
          <button
            key={v.id}
            className={"lineup-choice " + (selected === v.id ? "selected" : "")}
            aria-pressed={selected === v.id}
            onClick={() => setSelected(v.id)}
          >
            <span>
              <strong>{v.name}</strong>
              <small>
                {v.exercises.length} exercises ·{" "}
                {v.id ? "Saved variation" : "Original routine"}
                {v.id === last ? " · Used last time" : ""}
              </small>
            </span>
            {selected === v.id && <Check size={20} />}
          </button>
        ))}
      </div>
      <button
        className="btn primary full"
        onClick={() => onStart(selected || undefined)}
      >
        <Play size={17} />
        Start selected lineup
      </button>
    </Modal>
  );
}
export function VariationManager({
  routine,
  onEdit,
  onDelete,
  onClose,
}: {
  routine: Routine;
  onEdit: (variation?: RoutineVariation) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}) {
  const [removing, setRemoving] = useState<string | null>(null);
  return (
    <Modal
      title={`${routine.name} variations`}
      subtitle="Save different exercise lineups for the same training day. Each movement keeps its own history."
      onClose={onClose}
    >
      <div className="variation-base">
        <CopyPlus size={20} />
        <span>
          <strong>{routine.name}</strong>
          <small>
            Your original routine · {routine.exercises.length} exercises
          </small>
        </span>
      </div>
      <div className="variation-choices">
        {(routine.variations ?? []).map((v) => (
          <article className="variation-entry" key={v.id}>
            <div>
              <strong>{v.name}</strong>
              <small>{v.exercises.length} exercises</small>
            </div>
            <button
              className="icon-btn"
              aria-label={`Edit variation ${v.name}`}
              onClick={() => onEdit(v)}
            >
              <Pencil size={17} />
            </button>
            <button
              className="icon-btn"
              aria-label={`Delete variation ${v.name}`}
              onClick={() => setRemoving(v.id)}
            >
              <Trash2 size={17} />
            </button>
            {removing === v.id && (
              <div className="variation-delete">
                <p>
                  Remove this saved lineup? Completed workouts stay in History.
                </p>
                <button
                  className="btn secondary"
                  onClick={() => setRemoving(null)}
                >
                  Keep variation
                </button>
                <button
                  className="btn danger"
                  onClick={() => {
                    onDelete(v.id);
                    setRemoving(null);
                  }}
                >
                  Delete variation
                </button>
              </div>
            )}
          </article>
        ))}
      </div>
      {!routine.variations?.length && (
        <p className="instruction-text">
          Create a second lineup from your original, then add, swap or remove
          exercises. You can also save a variation after a workout.
        </p>
      )}
      <button
        className="btn primary full"
        disabled={(routine.variations?.length ?? 0) >= 12}
        onClick={() => onEdit()}
      >
        <Plus size={17} />
        Create variation
      </button>
    </Modal>
  );
}
