"use client";
import { useRef, useState, type ReactNode } from "react";
import { CalendarDays, NotebookPen } from "lucide-react";
import type { AppState, Exercise, ManualDraft, Workout } from "@/lib/model";
import {
  createManualDraft,
  finalizeManualWorkout,
} from "@/lib/manual-workouts";
import { localDate } from "@/lib/training";
import WorkoutLogger from "./workout";
import NumberField from "./number-field";
import { Modal } from "./ui";
export default function ManualWorkout({
  state,
  exercises,
  onChange,
  onSave,
  onExit,
  onDiscard,
  onCreateExercise,
  onPreferences,
  saveStatus,
}: {
  state: AppState;
  exercises: Exercise[];
  onChange: (draft: ManualDraft) => void;
  onSave: (workout: Workout) => void;
  onExit: () => void;
  onDiscard: () => void;
  onPreferences: (patch: Partial<AppState["settings"]>) => void;
  onCreateExercise: (exercise: Exercise, slot: "add" | number) => void;
  saveStatus?: ReactNode;
}) {
  const d = state.manualDraft!;
  const form = useRef<HTMLFormElement>(null);
  const [error, setError] = useState(""),
    [replaceRoutine, setReplaceRoutine] = useState<string | null>(null);
  function chooseRoutine(id: string) {
    const variation = id.startsWith("variation:")
      ? (JSON.parse(id.slice(10)) as [string, string])
      : null;
    const next = createManualDraft(state, {
      routineId: variation?.[0] ?? (id || undefined),
      variationId: variation?.[1],
      date: d.performedOn,
    });
    onChange({
      ...d,
      routineId: next.routineId,
      variationId: next.variationId,
      name: next.name,
      exercises: next.exercises,
      plannedSessionId: undefined,
    });
    setReplaceRoutine(null);
    setError("");
  }
  function save() {
    if (!form.current?.reportValidity()) return;
    try {
      const workout = finalizeManualWorkout(state, d);
      setError("");
      onSave(workout);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save this workout.");
      form.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }
  return (
    <>
      <WorkoutLogger
        saveStatus={saveStatus}
        state={{ ...state, draft: d }}
        exercises={exercises}
        manual
        onCreateExercise={onCreateExercise}
        onPreferences={onPreferences}
        onChange={(draft) => onChange(draft as ManualDraft)}
        onFinish={save}
        onExit={onExit}
        onCancel={onDiscard}
        metadata={
          <section className="card manual-metadata manual-entry-metadata">
            <div className="manual-mode-note">
              <NotebookPen size={19} />
              <div>
                <strong>Log it when it suits you.</strong>
                <p>
                  Enter the sets you performed. Every row is included when you
                  save.
                </p>
              </div>
            </div>
            <form ref={form} onSubmit={(e) => e.preventDefault()}>
              <div className="manual-metadata-grid">
                <label>
                  Date finished
                  <input
                    aria-label="Date finished"
                    type="date"
                    required
                    min="2000-01-01"
                    max={localDate()}
                    value={d.performedOn}
                    onChange={(e) => {
                      if (e.target.value)
                        onChange({ ...d, performedOn: e.target.value });
                    }}
                  />
                </label>
                <label>
                  Finish time
                  <input
                    aria-label="Finish time"
                    type="time"
                    required
                    value={d.finishedAt}
                    onChange={(e) => {
                      if (e.target.value)
                        onChange({ ...d, finishedAt: e.target.value });
                    }}
                  />
                </label>
                <label>
                  Duration (minutes)
                  <NumberField
                    aria-label="Workout duration in minutes"
                    inputMode="numeric"
                    min={1}
                    max={1440}
                    step={1}
                    decimals={0}
                    placeholder="Optional"
                    value={d.durationMinutes}
                    onValueChange={(value) =>
                      onChange({ ...d, durationMinutes: value })
                    }
                  />
                </label>
                <label className="manual-routine-field">
                  Start from a routine
                  <select
                    aria-label="Routine for completed workout"
                    value={
                      d.variationId &&
                      state.routines
                        .find((r) => r.id === d.routineId)
                        ?.variations?.some((v) => v.id === d.variationId)
                        ? `variation:${JSON.stringify([d.routineId, d.variationId])}`
                        : (d.routineId ?? "")
                    }
                    onChange={(e) => {
                      if (d.exercises.length) setReplaceRoutine(e.target.value);
                      else chooseRoutine(e.target.value);
                    }}
                  >
                    <option value="">No routine</option>
                    {state.routines.flatMap((r) => [
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>,
                      ...(r.variations ?? []).map((v) => (
                        <option
                          key={`${r.id}:${v.id}`}
                          value={`variation:${JSON.stringify([r.id, v.id])}`}
                        >
                          {r.name} · {v.name}
                        </option>
                      )),
                    ])}
                  </select>
                </label>
              </div>
            </form>
            <p className="manual-date-note">
              <CalendarDays size={13} />
              Saved on the date you trained. Leave duration blank if you don't
              know it.
            </p>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
          </section>
        }
      />
      {replaceRoutine !== null && (
        <Modal
          title="Change this entry's routine?"
          onClose={() => setReplaceRoutine(null)}
        >
          <p className="instruction-text">
            This replaces the current exercise list with the selected routine.
            Your date, units and session notes stay the same.
          </p>
          <div className="modal-actions">
            <button
              className="btn secondary"
              onClick={() => setReplaceRoutine(null)}
            >
              Keep current lineup
            </button>
            <button
              className="btn primary"
              onClick={() => chooseRoutine(replaceRoutine)}
            >
              Use selected routine
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
