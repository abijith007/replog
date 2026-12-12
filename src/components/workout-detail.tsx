"use client";
import { InjuryNote } from "./injury-note";
import { isTimedHold } from "@/lib/exercise-tracking";
import { exerciseLoadLabel, exerciseLoadConvention } from "@/lib/exercise-load";
import { useState } from "react";
import {
  Copy,
  ChevronDown,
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
import CompareWorkouts from "./compare-workouts";

// Consecutive identical entries share a row, while their original set numbers remain visible.
function setGroups(sets: SetEntry[]) {
  const groups: { entries: SetEntry[]; first: number }[] = [];
  for (const [index, set] of sets.filter((s) => s.done).entries()) {
    const last = groups.at(-1);
    if (
      last &&
      ["weight", "reps", "kind", "duration", "distance"].every(
        (key) =>
          last.entries[0][key as keyof SetEntry] === set[key as keyof SetEntry],
      )
    )
      last.entries.push(set);
    else groups.push({ entries: [set], first: index + 1 });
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
  onClose?: () => void;
  onDelete: () => void;
  onCopy: () => void;
  onRoutine: () => void;
  onEdit: (setId?: string) => void;
  onShare: () => void;
}) {
  const [displayUnit, setDisplayUnit] = useState(getReportUnit(s.settings));
  const [comparing, setComparing] = useState(false);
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
  const date = new Date(w.startedAt).toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
  const content = (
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
            <button className="btn primary" onClick={() => onEdit()}>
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
        <details
          className="saved-workout-compare"
          onToggle={(event) => setComparing(event.currentTarget.open)}
        >
          <summary>
            Compare sessions <ChevronDown size={15} />
          </summary>
          {comparing && (
            <CompareWorkouts
              key={w.id}
              workout={w}
              history={s.workouts}
              exercises={exercises}
              unit={displayUnit}
              distanceUnit={s.settings.distanceUnit ?? "km"}
            />
          )}
        </details>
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
            const count = groups.reduce(
              (sum, group) => sum + group.entries.length,
              0,
            );
            const exercise = exercises.find((x) => x.id === e.exerciseId);
            const name = exercise?.name ?? "Saved exercise";
            return (
              <article
                className="saved-exercise-card"
                key={`${e.exerciseId}-${index}`}
              >
                <header>
                  <h3>{name}</h3>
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
                    {exerciseLoadConvention(exercise)?.short}
                  </small>
                )}
                {e.supersetId &&
                  w.exercises.filter((x) => x.supersetId === e.supersetId)
                    .length > 1 && (
                    <span className="superset-badge">Superset</span>
                  )}
                <ul className="saved-set-list">
                  {groups.map(({ entries, first }) => {
                    const set = entries[0];
                    const label =
                      entries.length > 1
                        ? `Sets ${first}–${first + entries.length - 1}`
                        : `Set ${first}`;
                    const row = (
                      <>
                        <span className="saved-set-number">{label}</span>
                        <span className="saved-set-values">
                          <strong>
                            {isTimedHold(e)
                              ? `${num(set.duration ?? 0)} sec hold`
                              : e.tracking === "cardio"
                                ? `${num((set.duration ?? 0) / 60, 2)} min${set.distance ? ` · ${num(toDisplayDistance(set.distance, s.settings.distanceUnit ?? "km"), 2)} ${s.settings.distanceUnit ?? "km"}` : ""}`
                                : `${exerciseLoadLabel(
                                    set.weight,
                                    displayUnit,
                                    exercise,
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
                        </span>
                      </>
                    );
                    return (
                      <li key={set.id}>
                        {entries.length === 1 ? (
                          <button
                            className="saved-set-action"
                            onClick={() => onEdit(set.id)}
                            title={`Edit ${name} set ${first}`}
                          >
                            {row} <Pencil size={13} aria-hidden="true" />
                          </button>
                        ) : (
                          <details>
                            <summary
                              className="saved-set-action"
                              title={`Choose ${name} ${label.toLowerCase()} to edit`}
                            >
                              {row} <ChevronDown size={14} aria-hidden="true" />
                            </summary>
                            <div className="saved-set-choices">
                              {entries.map((entry, index) => (
                                <button
                                  key={entry.id}
                                  className="text-btn"
                                  onClick={() => onEdit(entry.id)}
                                  aria-label={`Edit ${name} set ${first + index}`}
                                >
                                  Set {first + index}{" "}
                                  <Pencil size={12} aria-hidden="true" />
                                </button>
                              ))}
                            </div>
                          </details>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {e.notes && <p className="saved-exercise-note">{e.notes}</p>}
              </article>
            );
          })}
        </div>
      </div>
  );
  return onClose ? (
    <Modal title={w.name} subtitle={date} onClose={onClose} wide className="saved-workout-modal">
      {content}
    </Modal>
  ) : (
    <section className="card history-detail-panel" aria-label="Selected workout">
      <header className="history-detail-heading">
        <h2>{w.name}</h2>
        <time dateTime={w.startedAt}>{date}</time>
      </header>
      {content}
    </section>
  );
}
