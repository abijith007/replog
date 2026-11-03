"use client";
import { useState } from "react";
import type { AppState, Draft, WeightUnit } from "@/lib/model";
import { applyProgression, progressionPlan } from "@/lib/training-upgrades";
import { toDisplay, toKg, unitLabel } from "@/lib/units";
import { Modal } from "./ui";
import NumberField from "./number-field";
export default function ProgressionTargets({
  state,
  draft,
  exerciseId,
  name,
  unit,
  bodyweight = false,
  onApply,
  onClose,
}: {
  state: AppState;
  draft: Draft;
  exerciseId: string;
  name: string;
  unit: WeightUnit;
  bodyweight?: boolean;
  onApply: (d: Draft) => void;
  onClose: () => void;
}) {
  const exercise = draft.exercises.find((e) => e.exerciseId === exerciseId)!,
    plan = progressionPlan(state, exercise),
    [rows, setRows] = useState(plan.rows),
    [error, setError] = useState("");
  const unlocked = exercise.sets.filter(
    (s) => !s.done && s.kind === "normal",
  ).length;
  return (
    <Modal
      title={`Targets for ${name}`}
      subtitle="Review the suggestion and adjust it to how you feel today."
      onClose={onClose}
    >
      <div className="progression-reason">
        <strong>{plan.label}</strong>
        <p>{plan.detail}</p>
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          try {
            onApply(applyProgression(draft, exerciseId, rows));
            onClose();
          } catch (e) {
            setError((e as Error).message);
          }
        }}
      >
        <div className="target-row target-heading">
          <span>Set</span>
          <span>
            {bodyweight ? "Added weight" : "Weight"} ({unitLabel(unit)})
          </span>
          <span>Reps</span>
        </div>
        {rows.map((row, i) => (
          <div className="target-row" key={i}>
            <strong>{i + 1}</strong>
            <NumberField
              aria-label={`Suggested set ${i + 1} weight`}
              value={toDisplay(row.weight, unit)}
              min={0}
              max={toDisplay(2000, unit)}
              required
              step="any"
              onValueChange={(v) => {
                if (v !== null)
                  setRows(
                    rows.map((r, j) =>
                      j === i ? { ...r, weight: toKg(v, unit) } : r,
                    ),
                  );
              }}
            />
            <NumberField
              aria-label={`Suggested set ${i + 1} reps`}
              value={row.reps}
              min={1}
              max={999}
              decimals={0}
              required
              step={1}
              onValueChange={(v) => {
                if (v !== null)
                  setRows(
                    rows.map((r, j) => (j === i ? { ...r, reps: v } : r)),
                  );
              }}
            />
          </div>
        ))}
        <p className="instruction-text">
          Updates {unlocked} unlogged working {unlocked === 1 ? "set" : "sets"}.
          Completed sets and warm-ups stay as recorded. Targets are never
          counted as completed sets.
        </p>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button
          className="btn primary full"
          disabled={!unlocked || !rows.length}
        >
          Use these targets
        </button>
      </form>
    </Modal>
  );
}
