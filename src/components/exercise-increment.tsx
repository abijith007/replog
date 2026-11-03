"use client";
import { useState } from "react";
import type { AppState, WeightUnit } from "@/lib/model";
import { pickerIncrement } from "@/lib/exercise-preferences";
import { unitLabel } from "@/lib/units";
import NumberField from "./number-field";
import { Modal } from "./ui";

export default function ExerciseIncrement({
  state,
  exerciseId,
  name,
  unit,
  onPreferences,
  onClose,
}: {
  state: AppState;
  exerciseId: string;
  name: string;
  unit: WeightUnit;
  onPreferences: (patch: Partial<AppState["settings"]>) => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState<number | null>(
    pickerIncrement(state, exerciseId, unit) ?? null,
  );
  return (
    <Modal
      title={`Weight steps for ${name}`}
      onClose={onClose}
      className="exercise-increment-modal"
    >
      <p className="fineprint">
        Set the spacing for this exercise’s weight choices and suggested load
        increases.
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (value === null || value < 0.01 || value > 250) return;
          onPreferences({
            exercisePreferences: {
              [exerciseId]: { increment: { value, unit } },
            },
          });
          onClose();
        }}
      >
        <label>
          Weight increment ({unitLabel(unit)})
          <NumberField
            value={value}
            onValueChange={setValue}
            min={0.01}
            max={250}
            step="any"
            required
            inputMode="decimal"
            placeholder={unit === "lb" ? "e.g. 5" : "e.g. 2.5"}
          />
        </label>
        <div className="modal-actions">
          <button
            type="button"
            className="btn secondary"
            onClick={() => {
              onPreferences({
                exercisePreferences: { [exerciseId]: { increment: null } },
              });
              onClose();
            }}
          >
            Use app defaults
          </button>
          <button className="btn primary">Save weight step</button>
        </div>
      </form>
    </Modal>
  );
}
