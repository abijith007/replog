"use client";
import { useState } from "react";
import type { AppState, Exercise, WeightUnit } from "@/lib/model";
import { machineSetupScope, savedMachineSetup } from "@/lib/machine-setups";
import { toDisplay, toKg, unitLabel } from "@/lib/units";
import { Modal, num } from "./ui";
import NumberField from "./number-field";

export function MachineSetupSummary({
  state,
  exercise,
  unit,
  gymId,
  onEdit,
}: {
  state: AppState;
  exercise: Exercise;
  unit: WeightUnit;
  gymId?: string;
  onEdit: () => void;
}) {
  const setup = savedMachineSetup(state, exercise.id, gymId);
  return (
    <button
      className="machine-setup-summary"
      aria-label={`Machine setup for ${exercise.name}`}
      onClick={onEdit}
    >
      <span>
        {setup
          ? [
              setup.seat && `Seat ${setup.seat}`,
              setup.grip,
              setup.startingWeightKg !== null &&
                `Start ${num(toDisplay(setup.startingWeightKg, unit), 2)} ${unitLabel(unit)}`,
            ]
              .filter(Boolean)
              .join(" · ")
          : "Save machine setup"}
      </span>
      <small>{setup ? "Edit setup" : "+"}</small>
    </button>
  );
}

export default function MachineSetupEditor({
  state,
  exercise,
  unit,
  gymId,
  onPreferences,
  onClose,
}: {
  state: AppState;
  exercise: Exercise;
  unit: WeightUnit;
  gymId?: string;
  onPreferences: (patch: Partial<AppState["settings"]>) => void;
  onClose: () => void;
}) {
  const saved = savedMachineSetup(state, exercise.id, gymId);
  const [seat, setSeat] = useState(saved?.seat ?? "");
  const [grip, setGrip] = useState(saved?.grip ?? "");
  const [starting, setStarting] = useState<number | null>(
    saved?.startingWeightKg == null
      ? null
      : toDisplay(saved.startingWeightKg, unit),
  );
  const scope = machineSetupScope(gymId);
  const gym = gymId
    ? (state.gyms?.find((g) => g.id === gymId)?.name ?? "This gym")
    : "Default setup";
  function store(clear = false) {
    const setup =
      clear || (!seat.trim() && !grip.trim() && starting === null)
        ? null
        : {
            seat: seat.trim(),
            grip: grip.trim(),
            startingWeightKg: starting === null ? null : toKg(starting, unit),
          };
    onPreferences({
      exercisePreferences: {
        [exercise.id]: { machineSetups: { [scope]: setup } },
      },
    });
    onClose();
  }
  return (
    <Modal
      title={`Setup for ${exercise.name}`}
      subtitle={gym}
      onClose={onClose}
      className="machine-setup-modal"
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          store();
        }}
      >
        <div className="machine-setup-fields">
          <label>
            Seat position
            <input
              aria-label="Machine seat position"
              value={seat}
              onChange={(event) => setSeat(event.target.value)}
              maxLength={60}
              placeholder="e.g. 3"
            />
          </label>
          <label>
            Grip / handle
            <input
              aria-label="Machine grip or handle"
              value={grip}
              onChange={(event) => setGrip(event.target.value)}
              maxLength={80}
              placeholder="e.g. Neutral"
            />
          </label>
        </div>
        <label>
          Starting resistance ({unitLabel(unit)})
          <NumberField
            aria-label={`Machine starting resistance (${unitLabel(unit)})`}
            value={starting}
            onValueChange={setStarting}
            min={0}
            max={toDisplay(500, unit)}
            step="any"
            inputMode="decimal"
            placeholder="Optional"
          />
        </label>
        <p className="fineprint">
          A reference for this exercise at {gymId ? gym : "your default setup"}.
          Starting resistance is a setup note; it isn’t automatically added to
          your set weights.
        </p>
        <div className="modal-actions">
          <button
            type="button"
            className="btn secondary"
            disabled={!saved}
            onClick={() => store(true)}
          >
            Clear setup
          </button>
          <button className="btn primary">Save setup</button>
        </div>
      </form>
    </Modal>
  );
}
