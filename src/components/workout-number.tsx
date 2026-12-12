"use client";
import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import NumberField from "./number-field";
import { repPickerChoices, weightPickerChoices } from "@/lib/workout-pickers";
import { focusNextWorkoutInput } from "./workout-input-navigation";

export default function WorkoutNumber({
  label,
  kind,
  value,
  suggestion,
  max,
  unit,
  history,
  anchorWeight,
  anchorReps,
  recordedAnchor = false,
  increment,
  bodyweight = false,
  compact = false,
  direct = false,
  liveRepPicker = false,
  onChange,
  onEditingChange,
  last = false,
  required = false,
}: {
  label: string;
  kind: "weight" | "reps";
  value: number | null;
  suggestion: number;
  max: number;
  unit?: string;
  history?: number[];
  anchorWeight?: number;
  anchorReps?: number;
  recordedAnchor?: boolean;
  increment?: number;
  bodyweight?: boolean;
  compact?: boolean;
  direct?: boolean;
  liveRepPicker?: boolean;
  onChange: (value: number | null) => void;
  onEditingChange?: (editing: boolean) => void;
  last?: boolean;
  required?: boolean;
}) {
  const [typing, setTyping] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const lastLoad = useRef(value ?? suggestion);
  useEffect(() => {
    if (value !== null) lastLoad.current = value;
    else if (suggestion > 0) lastLoad.current = suggestion;
  }, [value, suggestion]);
  const choices = direct
    ? []
    : kind === "weight"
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
      : repPickerChoices({
          value,
          suggestion,
          anchorReps,
          expanded,
          max,
          nearbyRadius: liveRepPicker ? 3 : undefined,
        });
  const anchor = kind === "weight" ? anchorWeight : anchorReps;
  const firstChoice =
    recordedAnchor && !expanded && anchor !== undefined
      ? Number(anchor.toFixed(2))
      : undefined;
  const orderedChoices =
    bodyweight && kind === "weight" && !choices.includes(0)
      ? [0, ...choices]
      : choices;
  const showRange = kind === "weight" || anchorReps !== undefined;
  return (
    <div
      ref={root}
      data-kind={kind}
      className={[
        "workout-number",
        liveRepPicker && "live-rep-picker",
        typing && "typing",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <NumberField
        required={required}
        aria-label={label}
        tabIndex={liveRepPicker && !typing ? -1 : undefined}
        value={value}
        placeholder={
          direct || (compact && !typing)
            ? "—"
            : kind === "reps"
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
        enterKeyHint={kind === "weight" || !last ? "next" : "done"}
        onFocus={(event) => {
          if (direct) event.currentTarget.select();
          setTyping(true);
          onEditingChange?.(true);
        }}
        onBlur={() => {
          setTyping(false);
          onEditingChange?.(false);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            focusNextWorkoutInput(event.currentTarget);
          }
        }}
      />
      {!direct && !typing && (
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
                if (recordedAnchor) setExpanded(false);
                onChange(selected === "" ? null : Number(selected));
                if (liveRepPicker) setExpanded(false);
                else event.currentTarget.blur();
              }
            }}
          >
            <option value="">
              {compact
                ? "—"
                : kind === "weight"
                  ? `${bodyweight ? "Added weight" : "Weight"} (${unit === "lb" ? "lbs" : "kg"})`
                  : "Reps"}
            </option>
            {firstChoice !== undefined &&
              orderedChoices.includes(firstChoice) && (
                <option value={firstChoice}>
                  {bodyweight && firstChoice === 0 ? "BW" : firstChoice} · Last
                  logged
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
                  : !expanded && anchorReps !== undefined
                    ? "Nearby reps"
                    : "Reps"
              }
            >
              {orderedChoices
                .filter((n) => n !== firstChoice)
                .map((n) => (
                  <option key={n} value={n}>
                    {compact
                      ? bodyweight && kind === "weight"
                        ? n === 0
                          ? "BW"
                          : `+${n}`
                        : n
                      : bodyweight
                        ? n === 0
                          ? "Bodyweight only"
                          : `+${n} ${unit === "lb" ? "lbs" : "kg"} added`
                        : `${n}${kind === "weight" ? ` ${unit === "lb" ? "lbs" : "kg"}` : " reps"}`}
                  </option>
                ))}
            </optgroup>
            <option value="custom">
              {liveRepPicker ? "Type reps…" : "Type a custom value…"}
            </option>
            {showRange && (
              <option value="range">
                {kind === "reps"
                  ? expanded
                    ? "Show nearby reps…"
                    : liveRepPicker
                      ? "More reps…"
                      : "Show more reps…"
                  : expanded
                    ? "Show nearby weights…"
                    : increment
                      ? "Show wider range…"
                      : "Show full range…"}
              </option>
            )}
          </select>
        </>
      )}
    </div>
  );
}
