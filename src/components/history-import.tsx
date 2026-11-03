"use client";
import { useMemo, useRef, useState } from "react";
import { Check, Download, FileUp, FolderInput } from "lucide-react";
import { type AppState, equipmentTypes, muscleGroups } from "@/lib/model";
import { EXERCISES } from "@/lib/exercises";
import {
  HISTORY_TEMPLATE,
  parseHistory,
  previewHistory,
  type ImportOptions,
  type ImportMapping,
  type ParsedHistory,
} from "@/lib/history-import";
import { Modal, num } from "./ui";
function downloadTemplate() {
  const url = URL.createObjectURL(
      new Blob([HISTORY_TEMPLATE], { type: "text/csv" }),
    ),
    a = document.createElement("a");
  a.href = url;
  a.download = "replog-history-example.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export default function HistoryImport({
  state,
  onImport,
  onClose,
}: {
  state: AppState;
  onImport: (parsed: ParsedHistory, mappings: ImportMapping[]) => void;
  onClose: () => void;
}) {
  const file = useRef<HTMLInputElement>(null),
    [text, setText] = useState(""),
    [filename, setFilename] = useState(""),
    [parsed, setParsed] = useState<ParsedHistory | null>(null),
    [mappings, setMappings] = useState<ImportMapping[]>([]),
    [options, setOptions] = useState<ImportOptions>({
      weightUnit: state.settings.unit,
      distanceUnit: state.settings.distanceUnit ?? "km",
      dateOrder: "MDY",
    }),
    [error, setError] = useState("");
  const preview = useMemo(
      () => (parsed ? previewHistory(state, parsed, mappings) : null),
      [state, parsed, mappings],
    ),
    library = [...EXERCISES, ...state.customExercises];
  function configure(patch: Partial<ImportOptions>) {
    setOptions({ ...options, ...patch });
    setParsed(null);
    setError("");
  }
  function changeMapping(index: number, patch: Partial<ImportMapping>) {
    setMappings(mappings.map((m, i) => (i === index ? { ...m, ...patch } : m)));
  }
  return (
    <Modal
      title="Import workout history"
      subtitle="Bring your completed sessions from Hevy, Strong or a CSV export."
      onClose={onClose}
      wide
    >
      <div className="import-file-zone">
        <FolderInput size={27} />
        <div>
          <strong>{filename || "Choose your workout CSV"}</strong>
          <p>One row per set · up to 5 MB</p>
        </div>
        <button className="btn secondary" onClick={() => file.current?.click()}>
          <FileUp size={16} />
          {filename ? "Change file" : "Choose file"}
        </button>
        <input
          hidden
          ref={file}
          type="file"
          accept=".csv,.tsv,text/csv,text/tab-separated-values"
          aria-label="Workout history CSV"
          onChange={async (event) => {
            const f = event.target.files?.[0];
            event.target.value = "";
            if (!f) return;
            setError("");
            setParsed(null);
            setText("");
            setFilename("");
            try {
              if (f.size > 5 * 1024 * 1024)
                throw new Error("Use a CSV file smaller than 5 MB.");
              setText(await f.text());
              setFilename(f.name);
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        />
      </div>
      <div className="import-options">
        <label>
          Unlabelled weights
          <select
            value={options.weightUnit}
            onChange={(e) =>
              configure({
                weightUnit: e.target.value as ImportOptions["weightUnit"],
              })
            }
          >
            <option value="kg">Kilograms (kg)</option>
            <option value="lb">Pounds (lbs)</option>
          </select>
        </label>
        <label>
          Unlabelled distance
          <select
            value={options.distanceUnit}
            onChange={(e) =>
              configure({
                distanceUnit: e.target.value as ImportOptions["distanceUnit"],
              })
            }
          >
            <option value="km">Kilometres (km)</option>
            <option value="mi">Miles (mi)</option>
          </select>
        </label>
        <label>
          Slash date order
          <select
            value={options.dateOrder}
            onChange={(e) =>
              configure({
                dateOrder: e.target.value as ImportOptions["dateOrder"],
              })
            }
          >
            <option value="MDY">Month / day / year</option>
            <option value="DMY">Day / month / year</option>
          </select>
        </label>
      </div>
      <p className="instruction-text">
        Units named in the CSV take priority. Times without a timezone use this
        device’s local timezone.
      </p>
      <div className="import-file-actions">
        <button
          className="btn primary"
          disabled={!text}
          onClick={() => {
            try {
              const result = parseHistory(text, state, options);
              setParsed(result);
              setMappings(result.mappings);
              setError("");
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          Review import
        </button>
        <button className="text-btn" onClick={downloadTemplate}>
          <Download size={15} />
          Example CSV
        </button>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {parsed && preview && (
        <div className="history-import-preview">
          <div className="import-summary" role="status">
            <div>
              <strong>{num(preview.workouts.length)}</strong>
              <span>new workouts</span>
            </div>
            <div>
              <strong>{num(preview.duplicates.length)}</strong>
              <span>duplicates skipped</span>
            </div>
            <div>
              <strong>{num(preview.customExercises.length)}</strong>
              <span>new exercises</span>
            </div>
          </div>
          <h3>Match your exercises</h3>
          <p className="instruction-text">
            {parsed.format} format · {num(parsed.rowCount)} set rows. Review
            every match. New exercises need a muscle group.
          </p>
          <div className="import-mappings">
            {mappings.map((mapping, i) => (
              <article className="import-mapping" key={mapping.key}>
                <div className="mapping-title">
                  <strong>{mapping.name}</strong>
                  <small>
                    {mapping.tracking === "cardio"
                      ? "Time & distance"
                      : "Weight & reps"}
                  </small>
                </div>
                <label>
                  Save as
                  <select
                    aria-label={`Map ${mapping.name}`}
                    value={mapping.exerciseId}
                    onChange={(e) =>
                      changeMapping(i, { exerciseId: e.target.value })
                    }
                  >
                    <option value="">Create a new exercise</option>
                    {library
                      .filter(
                        (e) => (e.tracking ?? "strength") === mapping.tracking,
                      )
                      .map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.name} · {e.equipment}
                        </option>
                      ))}
                  </select>
                </label>
                {!mapping.exerciseId && (
                  <div className="new-import-exercise">
                    <label>
                      Exercise name
                      <input
                        aria-label={`Imported exercise ${i + 1} name`}
                        value={mapping.name}
                        maxLength={100}
                        onChange={(e) =>
                          changeMapping(i, { name: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      Primary muscle
                      <select
                        aria-label={`Imported exercise ${i + 1} muscle`}
                        value={mapping.muscle}
                        onChange={(e) =>
                          changeMapping(i, {
                            muscle: e.target.value as ImportMapping["muscle"],
                          })
                        }
                      >
                        <option value="">Choose muscle…</option>
                        {muscleGroups.map((m) => (
                          <option key={m}>{m}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Equipment
                      <select
                        aria-label={`Imported exercise ${i + 1} equipment`}
                        value={mapping.equipment}
                        onChange={(e) =>
                          changeMapping(i, {
                            equipment: e.target
                              .value as ImportMapping["equipment"],
                          })
                        }
                      >
                        {equipmentTypes.map((e) => (
                          <option key={e}>{e}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}
              </article>
            ))}
          </div>
          {!!preview.errors.length && (
            <div className="import-issues" role="alert">
              <strong>
                Resolve {preview.errors.length}{" "}
                {preview.errors.length === 1 ? "issue" : "issues"} before
                importing
              </strong>
              <ul>
                {preview.errors.slice(0, 10).map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
              {preview.errors.length > 10 && (
                <p>
                  + {preview.errors.length - 10} more. Correct the CSV or
                  mappings and review again.
                </p>
              )}
            </div>
          )}
          <details className="import-review-notes">
            <summary>Import notes & checks</summary>
            <ul>
              {[...parsed.warnings, ...preview.warnings].map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
            <p>
              Duplicate checks compare workout start time, matched exercises and
              actual sets. Review sessions if a changed timestamp or different
              exercise mapping creates another copy.
            </p>
          </details>
          <details className="import-session-preview" open>
            <summary>Preview sessions ({preview.workouts.length})</summary>
            <div>
              {preview.workouts.slice(0, 30).map((w) => (
                <article key={w.id}>
                  <span>
                    <strong>{w.name}</strong>
                    <small>{new Date(w.startedAt).toLocaleString()}</small>
                  </span>
                  <span>
                    {w.exercises.length} exercises ·{" "}
                    {w.exercises.reduce((n, e) => n + e.sets.length, 0)} sets
                  </span>
                </article>
              ))}
            </div>
            {preview.workouts.length > 30 && (
              <small>
                Showing 30 of {preview.workouts.length} sessions. All valid,
                non-duplicate sessions will be added.
              </small>
            )}
          </details>
          <p className="import-preservation">
            <Check size={16} />
            Adds completed workouts. Your routines, schedule and open workout
            drafts stay as saved.
          </p>
          <button
            className="btn primary full"
            disabled={!!preview.errors.length || !preview.workouts.length}
            onClick={() => {
              try {
                onImport(parsed, mappings);
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            Import {preview.workouts.length}{" "}
            {preview.workouts.length === 1 ? "workout" : "workouts"}
          </button>
        </div>
      )}
      {!parsed && (
        <details className="import-review-notes">
          <summary>Supported exports</summary>
          <p>
            Hevy workout CSV, Strong CSV (comma or semicolon separated), and the
            example layout above. Timed entries need duration in seconds.
            Unsupported or invalid rows block the import so sessions are never
            silently truncated.
          </p>
          <p>
            Get your file from{" "}
            <a
              href="https://help.hevyapp.com/hc/en-us/articles/43708290987415-Exporting-Your-Data-from-Hevy"
              target="_blank"
              rel="noreferrer"
            >
              Hevy’s export settings
            </a>{" "}
            or{" "}
            <a
              href="https://help.strongapp.io/article/235-export-workout-data"
              target="_blank"
              rel="noreferrer"
            >
              Strong’s export settings
            </a>
            .
          </p>
        </details>
      )}
    </Modal>
  );
}
