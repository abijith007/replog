"use client";
import type { WeightUnit } from "@/lib/model";

export default function UnitSwitch({
  value,
  onChange,
  label,
  compact = false,
}: {
  value: WeightUnit;
  onChange: (unit: WeightUnit) => void;
  label: string;
  compact?: boolean;
}) {
  return (
    <div
      className={`unit-switch ${compact ? "compact" : ""}`}
      role="group"
      aria-label={label}
    >
      {(["kg", "lb"] as const).map((unit) => (
        <button
          key={unit}
          type="button"
          aria-pressed={value === unit}
          className={value === unit ? "selected" : ""}
          onClick={() => {
            onChange(unit);
          }}
        >
          {unit === "lb" ? "lbs" : "kg"}
        </button>
      ))}
    </div>
  );
}
