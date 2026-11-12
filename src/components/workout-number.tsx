"use client";
import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import NumberField from "./number-field";
import { weightPickerChoices } from "@/lib/workout-pickers";

export default function WorkoutNumber({
  label,
  kind,
  value,
  suggestion,
  max,
  unit,
  history,
  anchorWeight,
  increment,
  bodyweight = false,
  onChange,
}: {
  label: string;
  kind: "weight" | "reps";
  value: number | null;
  suggestion: number;
  max: number;
  unit?: string;
  history?: number[];
  anchorWeight?: number;
  increment?: number;
  bodyweight?: boolean;
  onChange: (value: number | null) => void;
}) {
  const [typing, setTyping] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const lastLoad = useRef(value ?? suggestion);
  useEffect(() => {
    if (value !== null) lastLoad.current = value;
    else if (suggestion > 0) lastLoad.current = suggestion;
  }, [value, suggestion]);
  const choices =
    kind === "weight"
      ? weightPickerChoices({
          value,
          suggestion: suggestion || lastLoad.current,
          history,
          unit,
          max,
          expanded,
          anchorWeight,
          increment,
        })
      : [
          ...new Set(
            [
              ...Array.from({ length: 30 }, (_, i) => i + 1),
              suggestion,
              ...(value === null ? [] : [value]),
            ]
              .filter((n) => n >= (kind === "reps" ? 1 : 0) && n <= max)
              .map((n) => Number(n.toFixed(2))),
          ),
        ].sort((a, b) => a - b);
  return (
    <div ref={root} className={"workout-number " + (typing ? "typing" : "")}>
      <NumberField
        aria-label={label}
        value={value}
        placeholder={
          kind === "reps"
            ? "Reps"
            : bodyweight && suggestion === 0
              ? "Bodyweight"
              : suggestion > 0
                ? String(Number(suggestion.toFixed(2)))
                : "Weight"
        }
        inputMode={kind === "reps" ? "numeric" : "decimal"}
        min={kind === "reps" ? 1 : 0}
        max={max}
        step={kind === "reps" ? 1 : "any"}
        decimals={kind === "reps" ? 0 : 2}
        onValueChange={onChange}
        onBlur={() => setTyping(false)}
      />
      {!typing && (
        <>
          <ChevronDown size={13} aria-hidden="true" />
          <select
            aria-label={`Choose ${label}`}
            value={value === null ? "" : Number(value.toFixed(2))}
            onChange={(event) => {
              const selected = event.target.value;
              if (selected === "custom") {
                setTyping(true);
                requestAnimationFrame(() => {
                  const input = root.current?.querySelector("input");
                  input?.focus();
                  input?.select();
                });
              } else if (selected === "range") {
                setExpanded((previous) => !previous);
                event.currentTarget.blur();
              } else {
                onChange(selected === "" ? null : Number(selected));
                event.currentTarget.blur();
              }
            }}
          >
            <option value="">
              {kind === "weight"
                ? `${bodyweight ? "Added weight" : "Weight"} (${unit === "lb" ? "lbs" : "kg"})`
                : "Reps"}
            </option>
            <option value="custom">Type a custom value…</option>
            {kind === "weight" && (
              <option value="range">
                {expanded
                  ? "Show nearby weights…"
                  : increment
                    ? "Show wider range…"
                    : "Show full range…"}
              </option>
            )}
            <optgroup
              label={
                kind === "weight"
                  ? expanded
                    ? "All weights"
                    : anchorWeight !== undefined
                      ? "Based on your latest weight"
                      : history?.length
                        ? "Your recent range & nearby"
                        : "Nearby weights"
                  : "Reps"
              }
            >
              {(bodyweight
                ? [...new Set([0, ...choices])].sort((a, b) => a - b)
                : choices
              ).map((n) => (
                <option key={n} value={n}>
                  {bodyweight
                    ? n === 0
                      ? "Bodyweight only"
                      : `+${n} ${unit === "lb" ? "lbs" : "kg"} added`
                    : `${n}${kind === "weight" ? ` ${unit === "lb" ? "lbs" : "kg"}` : " reps"}`}
                </option>
              ))}
            </optgroup>
          </select>
        </>
      )}
    </div>
  );
}
