"use client";
import { InjuryNote } from "./injury-note";
import { isTimedHold } from "@/lib/exercise-tracking";
import { exerciseLoadLabel, exerciseLoadConvention } from "@/lib/exercise-load";
import { useState } from "react";
import {
  Copy,
  MoreHorizontal,
  Pencil,
  Plus,
  Share2,
  Trash2,
} from "lucide-react";
import type { AppState, Exercise, SetEntry, Workout } from "@/lib/model";
import {
  getReportUnit,
  toDisplay,
  toDisplayDistance,
  unitLabel,
} from "@/lib/units";
import { volume } from "@/lib/training";
import { Modal, num } from "./ui";
import UnitSwitch from "./unit-switch";

// Consecutive identical entries share a row, while their original set numbers remain visible.
function setGroups(sets: SetEntry[]) {
  const groups: { set: SetEntry; first: number; count: number }[] = [];
  for (const [index, set] of sets.filter((s) => s.done).entries()) {
    const last = groups.at(-1);
    if (
      last &&
      ["weight", "reps", "kind", "duration", "distance"].every(
        (key) => last.set[key as keyof SetEntry] === set[key as keyof SetEntry],
      )
    )
      last.count++;
    else groups.push({ set, first: index + 1, count: 1 });
  }
  return groups;
}

export default function WorkoutDetail({
  w,
  state: s,
  exercises,
  onClose,
  onDelete,
  onCopy,
  onRoutine,
  onEdit,
  onShare,
}: {
  w: Workout;
  state: AppState;
  exercises: Exercise[];
  onClose: () => void;
  onDelete: () => void;
  onCopy: () => void;
  onRoutine: () => void;
  onEdit: () => void;
  onShare: () => void;
}) {
  const [displayUnit, setDisplayUnit] = useState(getReportUnit(s.settings));
  const strength = w.exercises.some((e) => e.tracking !== "cardio");
  const workingSets = w.exercises
    .filter((e) => e.tracking !== "cardio")
    .flatMap((e) => e.sets)
    .filter((set) => set.done && set.kind !== "warmup").length;
  const cardioMinutes =
    w.exercises
      .filter((e) => e.tracking === "cardio")
      .flatMap((e) => e.sets)
      .filter((set) => set.done)
      .reduce((sum, set) => sum + (set.duration ?? 0), 0) / 60;
  return (
    <Modal
      title={w.name}
      subtitle={new Date(w.startedAt).toLocaleDateString(undefined, {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      })}
      onClose={onClose}
      wide
      className="saved-workout-modal"
    >
      <div className="workout-detail">
        <div className="saved-workout-toolbar">
          {strength ? (
            <UnitSwitch
              label="Workout details weight unit"
              value={displayUnit}
              onChange={setDisplayUnit}
            />
          ) : (
            <span className="saved-workout-type">Cardio session</span>
          )}
          <div className="saved-workout-actions">
            <button className="btn primary" onClick={onEdit}>
              <Pencil size={15} />
              Edit workout
            </button>
            <details className="saved-workout-more">
              <summary className="icon-btn" aria-label="More workout actions">
                <MoreHorizontal size={21} />
              </summary>
              <div className="saved-workout-menu">
                <button onClick={onShare}>
                  <Share2 size={16} />
                  Share card
                </button>
                <button onClick={onCopy}>
                  <Copy size={16} />
                  Repeat workout
                </button>
                <button onClick={onRoutine}>
                  <Plus size={16} />
                  Save as routine
                </button>
                <button className="danger-text" onClick={onDelete}>
                  <Trash2 size={16} />
                  Delete workout
                </button>
              </div>
            </details>
          </div>
        </div>
        <InjuryNote value={w.injury} />
        <div
          className="saved-workout-stats"
          role="group"
          aria-label="Workout summary"
        >
          <div>
            <strong>
              {w.durationRecorded === false
                ? "—"
                : num(Math.round(w.duration / 60))}
            </strong>
            <span>
              {w.durationRecorded === false ? "duration not logged" : "minutes"}
            </span>
          </div>
          <div>
            <strong>
              {strength ? num(workingSets) : num(w.exercises.length)}
            </strong>
            <span>{strength ? "working sets" : "movements"}</span>
          </div>
          <div>
            <strong>
              {strength
                ? num(toDisplay(volume(w), displayUnit))
                : num(cardioMinutes, 1)}
            </strong>
            <span>
              {strength ? `${unitLabel(displayUnit)} volume` : "cardio minutes"}
            </span>
          </div>
        </div>
        {(w.programContext || w.gymId || w.notes) && (
          <div className="saved-workout-notes">
            {w.programContext && (
              <p>
                {w.programContext.name} · Week {w.programContext.week} ·{" "}
                {w.programContext.label}
              </p>
            )}
            {w.gymId && (
              <p>
                Gym:{" "}
                {s.gyms?.find((g) => g.id === w.gymId)?.name ?? "Previous gym"}
              </p>
            )}
            {w.notes && <p>{w.notes}</p>}
          </div>
        )}
        <div className="saved-exercise-grid">
          {w.exercises.map((e, index) => {
            const groups = setGroups(e.sets);
            const count = groups.reduce((sum, group) => sum + group.count, 0);
            return (
              <article
                className="saved-exercise-card"
                key={`${e.exerciseId}-${index}`}
              >
                <header>
                  <h3>
                    {exercises.find((x) => x.id === e.exerciseId)?.name ??
                      "Saved exercise"}
                  </h3>
                  <span className="saved-set-count">
                    {count}{" "}
                    {e.tracking === "cardio"
                      ? count === 1
                        ? "entry"
                        : "entries"
                      : count === 1
                        ? "set"
                        : "sets"}
                  </span>
                </header>
                {e.tracking !== "cardio" && !isTimedHold(e) && (
                  <small className="saved-load-convention">
                    {
                      exerciseLoadConvention(
                        exercises.find((x) => x.id === e.exerciseId),
                      )?.short
                    }
                  </small>
                )}
                {e.supersetId &&
                  w.exercises.filter((x) => x.supersetId === e.supersetId)
                    .length > 1 && (
                    <span className="superset-badge">Superset</span>
                  )}
                <ul className="saved-set-list">
                  {groups.map(({ set, first, count: repeated }) => (
                    <li key={set.id}>
                      <span className="saved-set-number">
                        {repeated > 1
                          ? `Sets ${first}–${first + repeated - 1}`
                          : `Set ${first}`}
                      </span>
                      <div className="saved-set-values">
                        <strong>
                          {isTimedHold(e)
                            ? `${num(set.duration ?? 0)} sec hold`
                            : e.tracking === "cardio"
                              ? `${num((set.duration ?? 0) / 60, 2)} min${set.distance ? ` · ${num(toDisplayDistance(set.distance, s.settings.distanceUnit ?? "km"), 2)} ${s.settings.distanceUnit ?? "km"}` : ""}`
                              : `${exerciseLoadLabel(
                                  set.weight,
                                  displayUnit,
                                  exercises.find((x) => x.id === e.exerciseId),
                                )} × ${set.reps}`}
                        </strong>
                        {set.kind !== "normal" && (
                          <small>
                            {set.kind === "warmup"
                              ? "Warm-up"
                              : set.kind === "drop"
                                ? "Drop set"
                                : "To failure"}
                          </small>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
                {e.notes && <p className="saved-exercise-note">{e.notes}</p>}
              </article>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}
