"use client";
import { useEffect, useState } from "react";
import { ArrowRight, Check } from "lucide-react";

const setEntryFields =
  '.workout-number > input:not([tabindex="-1"]), .live-rep-picker > select';

function nextInput(input: HTMLInputElement) {
  const inputs = [
    ...(input
      .closest(".workout-exercise")
      ?.querySelectorAll<HTMLInputElement | HTMLSelectElement>(setEntryFields) ?? []),
  ].filter((field) => !field.disabled && field.getClientRects().length > 0);
  const index = inputs.indexOf(input);
  return index < 0 ? undefined : inputs[index + 1];
}

export function focusNextWorkoutInput(input: HTMLInputElement) {
  if (!input.value || !input.validity.valid) {
    input.reportValidity();
    return;
  }
  const next = nextInput(input);
  if (next) {
    next.focus();
    if (next instanceof HTMLInputElement) next.select();
  } else input.blur();
}

export default function WorkoutInputNavigation({
  exerciseId,
}: {
  exerciseId: string;
}) {
  const [active, setActive] = useState<HTMLInputElement | null>(null);
  useEffect(() => {
    const card = document.getElementById(`movement-${exerciseId}`);
    if (!card) return;
    let frame: number;
    const update = () => {
      const element = document.activeElement;
      setActive(
        element instanceof HTMLInputElement &&
          element.matches(".workout-number > input") &&
          card.contains(element)
          ? element
          : null,
      );
    };
    const blur = () => {
      frame = requestAnimationFrame(update);
    };
    card.addEventListener("focusin", update);
    card.addEventListener("focusout", blur);
    return () => {
      card.removeEventListener("focusin", update);
      card.removeEventListener("focusout", blur);
      cancelAnimationFrame(frame);
    };
  }, [exerciseId]);
  if (!active || !active.isConnected) return null;
  const next = nextInput(active);
  return (
    <div className="workout-input-navigation" aria-label="Set entry navigation">
      <span>
        {next
          ? next.closest<HTMLElement>(".workout-number")?.dataset.kind ===
            "reps"
            ? "Next: reps"
            : "Next: weight"
          : "Last entry"}
      </span>
      {next && (
        <button
          type="button"
          className="text-btn"
          onPointerDown={(event) => event.preventDefault()}
          onClick={() => focusNextWorkoutInput(active)}
        >
          Next <ArrowRight size={14} />
        </button>
      )}
      <button
        type="button"
        className="text-btn"
        onPointerDown={(event) => event.preventDefault()}
        onClick={() => active.blur()}
      >
        <Check size={14} /> Done
      </button>
    </div>
  );
}
