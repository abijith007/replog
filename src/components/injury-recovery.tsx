"use client";
import { useState } from "react";
import { Check, HeartPulse } from "lucide-react";
import type { AppState } from "@/lib/model";
import { injuryReminders, setInjuryRecovery } from "@/lib/workout-context";
import { localDate } from "@/lib/training";

export default function InjuryRecovery({
  state,
  onUpdate,
  compact = false,
}: {
  state: AppState;
  onUpdate: (fn: (state: AppState) => AppState) => void;
  compact?: boolean;
}) {
  const [justRecovered, setJustRecovered] = useState<string | null>(null);
  const reminders = injuryReminders(state.workouts);
  const active = reminders.filter((w) => !w.injury?.recoveredOn);
  const recovered = reminders.filter((w) => w.injury?.recoveredOn);
  if (!reminders.length || (compact && !active.length && !justRecovered))
    return null;
  const row = (w: (typeof reminders)[number]) => (
    <div className="injury-recovery-row" key={w.id}>
      <span>
        <strong>{w.injury!.area || w.name}</strong>
        <small>
          {w.injury!.recoveredOn
            ? `Recovered ${w.injury!.recoveredOn}`
            : "Pain noted · recovery not recorded"}
        </small>
      </span>
      <button
        className="text-btn"
        onClick={() => {
          const date = w.injury!.recoveredOn ? null : localDate();
          onUpdate((s) => setInjuryRecovery(s, w.id, date));
          setJustRecovered(date ? w.id : null);
        }}
      >
        {w.injury!.recoveredOn ? (
          "Mark active"
        ) : (
          <>
            <Check size={14} /> Mark recovered
          </>
        )}
      </button>
    </div>
  );
  return (
    <section className="injury-recovery" aria-label="Injury recovery">
      <h3>
        <HeartPulse size={16} /> Injury recovery
      </h3>
      {active.map(row)}
      {compact &&
        justRecovered &&
        !active.some((w) => w.id === justRecovered) && (
          <p role="status" className="recovery-saved">
            Recovery saved. Past affected sessions stay excluded.
            <button
              className="text-btn"
              onClick={() => {
                onUpdate((s) => setInjuryRecovery(s, justRecovered, null));
                setJustRecovered(null);
              }}
            >
              Undo recovery
            </button>
          </p>
        )}
      {!compact && recovered.length > 0 && (
        <details>
          <summary>Recovered ({recovered.length})</summary>
          {recovered.map(row)}
        </details>
      )}
      {!compact && (
        <p className="fineprint">
          Recovery clears reminders and the injury pause on future load
          suggestions. Past affected sessions stay excluded.
        </p>
      )}
    </section>
  );
}
