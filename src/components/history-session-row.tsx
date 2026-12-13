"use client";
import { ChevronRight, Flag } from "lucide-react";
import type { AppState, Workout } from "@/lib/model";
import { getReportUnit, unitLabel } from "@/lib/units";
import { toDisplay, volume, workSets } from "@/lib/training";
import { num } from "./ui";

export default function HistorySessionRow({
  workout: w,
  state,
  onOpen,
  selected,
  showDate = false,
}: {
  workout: Workout;
  state: AppState;
  onOpen: () => void;
  selected?: boolean;
  showDate?: boolean;
}) {
  const unit = getReportUnit(state.settings);
  const sets = workSets(w).length;
  const load = volume(w);
  const cardio =
    w.exercises
      .filter((e) => e.tracking === "cardio")
      .flatMap((e) => e.sets)
      .filter((row) => row.done)
      .reduce((sum, row) => sum + (row.duration ?? 0), 0) / 60;
  const time = new Date(w.startedAt).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
  return (
    <article className="history-item history-session-row">
      <button
        className="workout-feed-open history-session-open"
        onClick={onOpen}
        aria-pressed={selected}
      >
        <span className="sr-only">View </span>
        <span className="history-session-copy">
          <span className="history-session-title">
            <strong>{w.name}</strong>
            <time dateTime={w.startedAt} title={time}>
              {showDate
                ? new Date(w.startedAt).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                  })
                : time}
            </time>
          </span>
          <span className="history-session-stats">
            {w.durationRecorded !== false && (
              <span>{Math.round(w.duration / 60)} min</span>
            )}
            {sets > 0 && (
              <span>
                {sets} {sets === 1 ? "set" : "sets"}
              </span>
            )}
            {cardio > 0 && <span>{num(cardio, 1)} min cardio</span>}
            {load > 0 && (
              <span>
                {num(toDisplay(load, unit))} {unitLabel(unit)}
              </span>
            )}
          </span>
          {(w.injury || w.sample || w.entryMode === "manual") && (
            <span className="history-session-context">
              {w.injury && (
                <span>
                  <Flag size={12} />
                  {w.injury.cutShort ? "Cut short" : "Pain noted"}
                </span>
              )}
              {w.sample && <span>Sample</span>}
              {w.entryMode === "manual" && <span>Logged later</span>}
            </span>
          )}
        </span>
        <ChevronRight size={17} />
      </button>
    </article>
  );
}
