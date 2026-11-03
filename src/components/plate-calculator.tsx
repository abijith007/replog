"use client";
import { useState } from "react";
import { Calculator, Plus, X } from "lucide-react";
import type { AppState, PlateProfile, WeightUnit } from "@/lib/model";
import { calculatePlates, defaultPlates } from "@/lib/plates";
import { toDisplay, toKg, unitLabel } from "@/lib/units";
import { Modal, num } from "./ui";
import NumberField from "./number-field";
import UnitSwitch from "./unit-switch";
export default function PlateCalculator({
  settings,
  initialKg = 60,
  initialUnit = settings.unit,
  onSave,
  onClose,
}: {
  settings: AppState["settings"];
  initialKg?: number;
  initialUnit?: WeightUnit;
  onSave: (profile: PlateProfile) => void;
  onClose: () => void;
}) {
  const [profile, setProfile] = useState<PlateProfile>(
      settings.plateProfile ?? defaultPlates(initialUnit),
    ),
    [target, setTarget] = useState(initialKg),
    [edit, setEdit] = useState(false),
    [saved, setSaved] = useState(false),
    [error, setError] = useState("");
  const result = calculatePlates(target, profile),
    label = unitLabel(profile.unit);
  function change(next: PlateProfile) {
    setProfile(next);
    setSaved(false);
  }
  return (
    <Modal
      title="Plate calculator"
      subtitle="Total load includes the bar. Load the same plates on both sides."
      onClose={onClose}
    >
      <div className="plate-target">
        <label>
          Total weight ({label})
          <NumberField
            key={profile.unit}
            aria-label="Plate calculator target"
            value={toDisplay(target, profile.unit)}
            min={0}
            max={toDisplay(2000, profile.unit)}
            required
            step="any"
            inputMode="decimal"
            onValueChange={(v) => {
              if (v !== null) setTarget(toKg(v, profile.unit));
            }}
          />
        </label>
        <UnitSwitch
          label="Plate inventory unit"
          value={profile.unit}
          onChange={(u) => {
            change(defaultPlates(u));
            setEdit(true);
          }}
        />
      </div>
      <div className="plate-result" role="status">
        <span className="eyebrow">
          {result.exact
            ? "LOAD EACH SIDE"
            : result.belowBar
              ? "BELOW YOUR BAR WEIGHT"
              : "CLOSEST LOAD BELOW TARGET"}
        </span>
        <strong>
          {num(result.achievable, 2)} <small>{label} total</small>
        </strong>
        <div className="plate-stack" aria-hidden="true">
          <span className="bar-cap" />
          {result.sides.flatMap((p) =>
            Array.from({ length: p.count }, (_, i) => (
              <span
                key={`${p.weight}-${i}`}
                className="plate-disc"
                style={{
                  height: Math.max(45, Math.min(105, 40 + p.weight * 1.5)),
                }}
              >
                {num(p.weight, 2)}
              </span>
            )),
          )}
        </div>
        <p>
          {result.sides.length
            ? result.sides
                .map((p) => `${p.count} × ${num(p.weight, 2)} ${label}`)
                .join(" + ")
            : "Bar only"}
          {result.sides.length ? " per side" : ""}
        </p>
        <small>
          {num(profile.bar, 2)} {label} bar + plates on both sides
        </small>
        {!result.exact && (
          <p className="plate-explanation">
            {result.belowBar
              ? "Your target is lighter than the configured bar. Choose a lighter bar below."
              : "Your available plates cannot make the exact target. This is the nearest lower load; your logged weight stays unchanged."}
          </p>
        )}
      </div>
      <button
        className="text-btn"
        aria-expanded={edit}
        onClick={() => setEdit(!edit)}
      >
        <Calculator size={16} />
        {edit ? "Hide equipment setup" : "Configure bar & plates"}
      </button>
      {edit && (
        <form
          className="plate-setup"
          onSubmit={(event) => {
            event.preventDefault();
            const values = profile.plates.map((p) => p.weight);
            if (new Set(values).size !== values.length) {
              setError("Combine duplicate plate sizes into one row.");
              return;
            }
            onSave(profile);
            setSaved(true);
            setError("");
          }}
        >
          <p className="instruction-text">
            Switching kg/lbs loads a standard starter inventory. Edit it to
            match your gym, then save.
          </p>
          <label>
            Bar weight ({label})
            <NumberField
              aria-label="Bar weight"
              value={profile.bar}
              min={0}
              max={100}
              step="0.01"
              required
              onValueChange={(v) => {
                if (v !== null) change({ ...profile, bar: v });
              }}
            />
          </label>
          <div className="plate-inventory-heading">
            <span>Plate size ({label})</span>
            <span>Pairs available</span>
            <span />
          </div>
          {profile.plates.map((p, i) => (
            <div className="plate-inventory-row" key={i}>
              <NumberField
                aria-label={`Plate ${i + 1} weight`}
                value={p.weight}
                min={0.01}
                max={100}
                step="0.01"
                required
                onValueChange={(v) => {
                  if (v !== null)
                    change({
                      ...profile,
                      plates: profile.plates.map((x, j) =>
                        i === j ? { ...x, weight: v } : x,
                      ),
                    });
                }}
              />
              <NumberField
                aria-label={`Plate ${i + 1} pairs`}
                value={p.pairs}
                min={0}
                max={20}
                step={1}
                decimals={0}
                required
                onValueChange={(v) => {
                  if (v !== null)
                    change({
                      ...profile,
                      plates: profile.plates.map((x, j) =>
                        i === j ? { ...x, pairs: v } : x,
                      ),
                    });
                }}
              />
              <button
                className="icon-btn"
                type="button"
                disabled={profile.plates.length === 1}
                aria-label={`Remove plate size ${i + 1}`}
                onClick={() =>
                  change({
                    ...profile,
                    plates: profile.plates.filter((_, j) => j !== i),
                  })
                }
              >
                <X size={16} />
              </button>
            </div>
          ))}
          <button
            className="text-btn"
            type="button"
            disabled={profile.plates.length >= 16}
            onClick={() =>
              change({
                ...profile,
                plates: [...profile.plates, { weight: 0.5, pairs: 1 }],
              })
            }
          >
            <Plus size={15} />
            Add plate size
          </button>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button className="btn primary full" type="submit">
            {saved ? "Equipment saved" : "Save bar & plate inventory"}
          </button>
        </form>
      )}
    </Modal>
  );
}
