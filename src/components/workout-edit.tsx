"use client";
import { useState, useRef } from "react";
import type { AppState, ManualDraft, Exercise, Workout } from "@/lib/model";
import {
  correctWorkoutExercise,
  editWorkoutDraft,
  saveWorkoutEdit,
} from "@/lib/workout-history";
import { manualExercise } from "@/lib/manual-workouts";
import WorkoutLogger from "./workout";
import { Modal } from "./ui";
import NumberField from "./number-field";
import { localDate } from "@/lib/training";
export default function WorkoutEdit({
  state,
  workout,
  exercises,
  onSave,
  onClose,
  onCreateExercise,
  onPreferences,
  onDraftChange,
  onDiscard,
}: {
  state: AppState;
  workout: Workout;
  exercises: Exercise[];
  onSave: (fn: (s: AppState) => AppState) => void;
  onClose: () => void;
  onCreateExercise: (exercise: Exercise) => void;
  onPreferences: (patch: Partial<AppState["settings"]>) => void;
  onDraftChange: (draft: ManualDraft) => void;
  onDiscard: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const draft = state.historyEdit?.draft ?? editWorkoutDraft(workout),
    setDraft = (next: ManualDraft | ((d: ManualDraft) => ManualDraft)) =>
      onDraftChange(typeof next === "function" ? next(draft) : next);
  const [error, setError] = useState(""),
    [discard, setDiscard] = useState(false);
  function save() {
    const invalid = Array.from(
      root.current?.querySelectorAll<HTMLInputElement>("input") ?? [],
    ).find((input) => !input.checkValidity());
    if (invalid) {
      invalid.reportValidity();
      return;
    }
    try {
      saveWorkoutEdit(state, workout.id, draft);
      onSave((s) => saveWorkoutEdit(s, workout.id, draft));
      onClose();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <div className="workout-edit-page" ref={root}>
      <div className="edit-history-banner">
        <strong>Editing a saved workout</strong>
        <span>
          Edits save as a draft. Apply them with Save changes; your live workout
          and routine stay as saved.
        </span>
      </div>
      <WorkoutLogger
        state={{ ...state, draft }}
        exercises={exercises}
        manual
        editing
        onChange={(d) => setDraft(d as typeof draft)}
        onFinish={save}
        onCancel={() => setDiscard(true)}
        onExit={onClose}
        onPreferences={onPreferences}
        onCreateExercise={(exercise, slot) => {
          try {
            const withExercise = {
              ...state,
              customExercises: [...state.customExercises, exercise],
            };
            const next =
              typeof slot === "number"
                ? correctWorkoutExercise(withExercise, draft, slot, exercise.id)
                : {
                    ...draft,
                    exercises: [
                      ...draft.exercises,
                      manualExercise(
                        withExercise,
                        exercise.id,
                        draft.performedOn,
                      ),
                    ],
                  };
            onCreateExercise(exercise);
            setDraft(next);
            setError("");
          } catch (error) {
            setError(
              error instanceof Error
                ? error.message
                : "Unable to correct this exercise.",
            );
          }
        }}
        metadata={
          <section className="card manual-metadata workout-edit-metadata">
            <div className="manual-metadata-grid">
              <label>
                Date finished
                <input
                  aria-label="Edit workout date"
                  type="date"
                  min="2000-01-01"
                  max={localDate()}
                  required
                  value={draft.performedOn}
                  onChange={(e) => {
                    if (e.target.value)
                      setDraft({ ...draft, performedOn: e.target.value });
                  }}
                />
              </label>
              <label>
                Finish time
                <input
                  aria-label="Edit workout finish time"
                  type="time"
                  value={draft.finishedAt}
                  required
                  onChange={(e) => {
                    if (e.target.value)
                      setDraft({ ...draft, finishedAt: e.target.value });
                  }}
                />
              </label>
              <label>
                Duration (minutes)
                <NumberField
                  aria-label="Edit workout duration"
                  inputMode="numeric"
                  placeholder="Optional"
                  value={draft.durationMinutes}
                  min={1}
                  max={10080}
                  step={1}
                  decimals={0}
                  onValueChange={(v) =>
                    setDraft({ ...draft, durationMinutes: v })
                  }
                />
              </label>
            </div>
            <p className="instruction-text">
              Save changes to update this workout, charts and suggestions.
            </p>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
          </section>
        }
      />
      {discard && (
        <Modal
          title="Leave without saving edits?"
          subtitle="The original workout stays in History."
          onClose={() => setDiscard(false)}
        >
          <div className="modal-actions">
            <button className="btn secondary" onClick={() => setDiscard(false)}>
              Keep editing
            </button>
            <button className="btn danger" onClick={onDiscard}>
              Discard edits
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
