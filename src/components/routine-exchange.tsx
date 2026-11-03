"use client";
import { useState } from "react";
import { Download, Share2, Plus, ShieldCheck } from "lucide-react";
import type { AppState } from "@/lib/model";
import { shareRoutine, type SharedRoutine } from "@/lib/routine-sharing";
import { Modal } from "./ui";
export function downloadRoutine(data: SharedRoutine) {
  const file = new File(
    [JSON.stringify(data, null, 2)],
    `${
      data.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .slice(0, 60) || "routine"
    }.replog.json`,
    { type: "application/json" },
  );
  const url = URL.createObjectURL(file),
    a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return file;
}
export default function RoutineExchange({
  state,
  routineId,
  imported,
  onImport,
  onClose,
}: {
  state: AppState;
  routineId?: string;
  imported?: SharedRoutine;
  onImport: (data: SharedRoutine, name: string) => void;
  onClose: () => void;
}) {
  const [notes, setNotes] = useState(false),
    [name, setName] = useState(imported?.name ?? ""),
    [error, setError] = useState("");
  const data = imported ?? shareRoutine(state, routineId!, notes);
  const canShare = typeof navigator !== "undefined" && !!navigator.share;
  async function nativeShare() {
    try {
      const file = new File(
        [JSON.stringify(data, null, 2)],
        `${data.name.replace(/[^a-z0-9]/gi, "-")}.replog.json`,
        { type: "application/json" },
      );
      if (!navigator.canShare?.({ files: [file] })) {
        downloadRoutine(data);
        return;
      }
      await navigator.share({ title: data.name, files: [file] });
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError"))
        setError("Sharing was unavailable. Use Download routine instead.");
    }
  }
  return (
    <Modal
      title={imported ? "Add a shared routine" : "Share this routine"}
      subtitle={
        imported
          ? "Preview the plan before adding it to your library."
          : "A portable routine file. Your workout history stays private."
      }
      onClose={onClose}
      wide
    >
      <div className="routine-exchange">
        {imported ? (
          <label>
            Routine name
            <input
              aria-label="Imported routine name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              maxLength={100}
            />
          </label>
        ) : (
          <h3>{data.name}</h3>
        )}
        <p className="exchange-privacy">
          <ShieldCheck size={18} />
          {imported
            ? "Adds a new routine with no scheduled days. Your current plan and workouts stay as saved."
            : "Contains exercise names, equipment, targets and supersets. No weights, workout history, account details or scheduled days."}
        </p>
        {!imported && (
          <label className="exchange-notes">
            <input
              type="checkbox"
              checked={notes}
              onChange={(e) => setNotes(e.target.checked)}
            />
            <span>
              Include routine description, notes and form cues
              <small>
                Review these before sharing; they may contain personal
                information.
              </small>
            </span>
          </label>
        )}
        {data.description && <p>{data.description}</p>}
        <ol className="exchange-exercises">
          {data.exercises.map((e) => (
            <li key={e.definition.id}>
              <div>
                <strong>{e.definition.name}</strong>
                <small>
                  {e.definition.muscle} · {e.definition.equipment}
                  {e.prescription.supersetId ? " · Superset" : ""}
                </small>
              </div>
              <b>
                {e.definition.tracking === "cardio"
                  ? e.prescription.duration
                    ? `${e.prescription.duration / 60} min target`
                    : "Time & distance"
                  : e.prescription.duration
                    ? `${e.prescription.sets} holds · ${e.prescription.duration} sec`
                    : `${e.prescription.sets} × ${e.prescription.repMin}–${e.prescription.repMax}`}
                <small>
                  {e.definition.tracking === "cardio"
                    ? `${e.prescription.sets} interval${e.prescription.sets === 1 ? "" : "s"}`
                    : `${e.prescription.rest}s rest`}
                </small>
              </b>
            </li>
          ))}
        </ol>
        {!data.exercises.length && (
          <p>
            This is an empty routine template. Add movements whenever you train.
          </p>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="modal-actions">
          {imported ? (
            <button
              className="btn primary"
              onClick={() => {
                try {
                  onImport(data, name);
                } catch (e) {
                  setError(
                    e instanceof Error
                      ? e.message
                      : "Unable to add this routine.",
                  );
                }
              }}
            >
              <Plus size={16} />
              Add to my routines
            </button>
          ) : (
            <>
              <button
                className="btn primary"
                onClick={() => downloadRoutine(data)}
              >
                <Download size={16} />
                Download routine
              </button>
              {canShare && (
                <button
                  className="btn secondary"
                  onClick={() => void nativeShare()}
                >
                  <Share2 size={16} />
                  Share file
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
