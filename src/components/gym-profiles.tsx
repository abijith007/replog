"use client";
import { useState } from "react";
import { Building2, Plus, Trash2, Check } from "lucide-react";
import { type AppState, type GymProfile, gymSchema, uid } from "@/lib/model";
import { defaultPlates } from "@/lib/plates";
import EquipmentOptions from "./equipment-options";
import { Modal } from "./ui";
export function GymSwitcher({
  settings,
  gyms,
  onChange,
}: {
  settings: AppState["settings"];
  gyms: GymProfile[] | undefined;
  onChange: (patch: Partial<AppState["settings"]>) => void;
}) {
  if (!gyms?.length) return null;
  return (
    <label className="gym-switcher">
      <Building2 size={16} />
      <span>Gym</span>
      <select
        aria-label="Current gym"
        value={settings.activeGymId ?? ""}
        onChange={(e) => onChange({ activeGymId: e.target.value || undefined })}
      >
        <option value="">Custom setup</option>
        {gyms.map((g) => (
          <option key={g.id} value={g.id}>
            {g.name}
          </option>
        ))}
      </select>
    </label>
  );
}
export default function GymProfiles({
  state,
  onSave,
  onSelect,
  onDelete,
}: {
  state: AppState;
  onSave: (gym: GymProfile) => void;
  onSelect: (id: string | undefined) => void;
  onDelete: (id: string) => void;
}) {
  const [editing, setEditing] = useState<GymProfile | null>(null),
    [remove, setRemove] = useState<string | null>(null),
    [error, setError] = useState("");
  return (
    <section className="card gym-profiles">
      <div className="card-heading">
        <div>
          <h3>Your gyms</h3>
          <p>Switch equipment suggestions and plate inventory together.</p>
        </div>
        <button
          className="btn secondary"
          disabled={(state.gyms?.length ?? 0) >= 12}
          onClick={() => {
            setError("");
            setEditing({
              id: uid(),
              name: "",
              equipment: state.settings.equipment ?? [
                "Barbell",
                "Dumbbell",
                "Cable",
                "Machine",
                "Bodyweight",
                "Kettlebell",
              ],
              plateProfile: structuredClone(
                state.settings.plateProfile ??
                  defaultPlates(state.settings.unit),
              ),
            });
          }}
        >
          <Plus size={16} />
          Add gym
        </button>
      </div>
      <GymSwitcher
        settings={state.settings}
        gyms={state.gyms}
        onChange={(patch) => onSelect(patch.activeGymId)}
      />
      <div className="gym-profile-list">
        {state.gyms?.map((g) => (
          <article key={g.id}>
            <Building2 size={22} />
            <div>
              <strong>
                {g.name}
                {state.settings.activeGymId === g.id && <Check size={14} />}
              </strong>
              <small>
                {g.equipment.length} equipment types · {g.plateProfile.bar}{" "}
                {g.plateProfile.unit === "lb" ? "lbs" : "kg"} bar
              </small>
            </div>
            <button
              className="text-btn"
              onClick={() => {
                setEditing(structuredClone(g));
                setError("");
              }}
            >
              Edit
            </button>
            <button
              className="icon-btn"
              aria-label={`Delete gym ${g.name}`}
              onClick={() => setRemove(g.id)}
            >
              <Trash2 size={16} />
            </button>
          </article>
        ))}
      </div>
      {!state.gyms?.length && (
        <p className="instruction-text">
          Save a setup for your regular gym, home or travel. A new gym copies
          your current plate inventory; use Configure bar & plates while it is
          selected to change it.
        </p>
      )}
      {editing && (
        <Modal
          title={
            state.gyms?.some((g) => g.id === editing.id)
              ? "Edit gym profile"
              : "Add a gym"
          }
          onClose={() => setEditing(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              try {
                const g = gymSchema.parse(editing);
                if (
                  state.gyms?.some(
                    (x) =>
                      x.id !== g.id &&
                      x.name.toLowerCase() === g.name.toLowerCase(),
                  )
                )
                  throw new Error("Choose a different gym name.");
                onSave(g);
                setEditing(null);
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            <label>
              Gym name
              <input
                aria-label="Gym name"
                value={editing.name}
                onChange={(e) =>
                  setEditing({ ...editing, name: e.target.value })
                }
                required
                maxLength={60}
                placeholder="e.g. Home gym"
              />
            </label>
            <EquipmentOptions
              value={editing.equipment}
              onChange={(equipment) => setEditing({ ...editing, equipment })}
            />
            <p className="instruction-text">
              Plate inventory is copied from your current setup. Select this gym
              and open the plate calculator to customize it.
            </p>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button className="btn primary full">Save gym</button>
          </form>
        </Modal>
      )}
      {remove && (
        <Modal
          title="Delete this gym profile?"
          subtitle="Your workouts and recorded weights stay as saved."
          onClose={() => setRemove(null)}
        >
          <div className="modal-actions">
            <button className="btn secondary" onClick={() => setRemove(null)}>
              Keep gym
            </button>
            <button
              className="btn danger"
              onClick={() => {
                onDelete(remove);
                setRemove(null);
              }}
            >
              Delete gym
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
