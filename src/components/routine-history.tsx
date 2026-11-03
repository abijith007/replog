"use client";
import type { AppState, Exercise } from "@/lib/model";
import { Modal } from "./ui";

export default function RoutineHistory({
  state,
  routineId,
  exercises,
  onRestore,
  onClose,
}: {
  state: AppState;
  routineId: string;
  exercises: Exercise[];
  onRestore: (id: string) => void;
  onClose: () => void;
}) {
  const routine = state.routines.find((row) => row.id === routineId);
  const versions = [...(state.routineRevisions ?? [])]
    .filter((row) => row.routineId === routineId)
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  return (
    <Modal
      title={`${routine?.name ?? "Routine"} · version history`}
      subtitle="Restore an earlier lineup. Your schedule and completed workouts stay as they are."
      onClose={onClose}
      className="routine-history-modal"
    >
      {!versions.length && (
        <p className="fineprint">
          Saved edits will appear here. Each version keeps the previous
          exercises, targets and notes.
        </p>
      )}
      <div className="routine-history-list">
        {versions.map((version) => (
          <details key={version.id}>
            <summary>
              <span>
                Before{" "}
                {new Date(version.savedAt).toLocaleString(undefined, {
                  month: "short",
                  day: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                })}
              </span>
              <small>{version.routine.exercises.length} exercises</small>
            </summary>
            <ol>
              {version.routine.exercises.map((entry) => (
                <li key={entry.exerciseId}>
                  <span>
                    {exercises.find((row) => row.id === entry.exerciseId)
                      ?.name ?? "Saved exercise"}
                  </span>
                  <small>
                    {entry.sets} ×{" "}
                    {entry.duration
                      ? `${entry.duration} sec`
                      : `${entry.repMin}–${entry.repMax}`}
                  </small>
                </li>
              ))}
            </ol>
            <button
              className="btn secondary"
              onClick={() => onRestore(version.id)}
            >
              Restore this lineup
            </button>
          </details>
        ))}
      </div>
    </Modal>
  );
}
