"use client";
import { useMemo, useState } from "react";
import { Check } from "lucide-react";
import { EXERCISES } from "@/lib/exercises";
import {
  mergeTrainingStates,
  sameState,
  type SyncChoices,
} from "@/lib/sync-merge";
import { exerciseLoadLabel } from "@/lib/exercise-load";
import type { AppState } from "@/lib/model";
import { toDisplay, unitLabel } from "@/lib/units";
import { Modal } from "./ui";

const date = (value: unknown) =>
  typeof value === "string" && Number.isFinite(Date.parse(value))
    ? new Date(
        value.length === 10 ? value + "T12:00:00" : value,
      ).toLocaleString(
        undefined,
        value.length === 10
          ? { month: "short", day: "numeric", year: "numeric" }
          : {
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
            },
      )
    : "";
const unwrap = (value: unknown): any =>
  value && typeof value === "object"
    ? ((value as any).workout ?? (value as any).draft ?? value)
    : value;
const friendly = (label: string) =>
  label
    .replace("Setting: weeklyGoal", "Weekly workout goal")
    .replace("Setting: dailyStepGoal", "Daily step goal")
    .replace("Setting: reportUnit", "Progress weight unit")
    .replace("Setting: bodyweightUnit", "Bodyweight unit")
    .replace("Setting: unit", "Workout weight unit")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/^Setting: /, "Preference: ");
function changeLabel(label: string, state: AppState) {
  const setup =
    /^Exercise preference: ([^.]+)\.machineSetups\.([^.]+)(?:\.(.+))?$/.exec(
      label,
    );
  if (!setup) return friendly(label);
  const exercise = [...EXERCISES, ...state.customExercises].find(
    (e) => e.id === setup[1],
  );
  const gym =
    setup[2] === "default"
      ? "Default setup"
      : (state.gyms?.find((g) => g.id === setup[2])?.name ?? "Gym setup");
  return `${exercise?.name ?? "Exercise"} · ${gym}${setup[3] ? ` · ${{ seat: "Seat position", grip: "Grip / handle", startingWeightKg: "Starting resistance" }[setup[3]] ?? friendly(setup[3])}` : ""}`;
}

function summary(value: unknown) {
  if (value == null) return "Removed / no entry";
  if (typeof value !== "object")
    return typeof value === "boolean" ? (value ? "On" : "Off") : String(value);
  if ((value as any).status === "deleted") return "Moved to Recently deleted";
  const row = unwrap(value);
  if (Array.isArray(row)) return `${row.length} selected`;
  if (typeof row.steps === "number")
    return `${row.steps.toLocaleString()} steps · ${date(row.date)}`;
  if (typeof row.weight === "number" && row.date) return date(row.date);
  if (Array.isArray(row.exercises)) {
    const sets = row.exercises.reduce(
      (n: number, e: any) =>
        n +
        (Array.isArray(e.sets)
          ? e.sets.filter(
              (s: any) => s.done || s.entered?.weight || s.entered?.reps,
            ).length
          : e.sets),
      0,
    );
    return [
      row.name,
      date(row.completedAt ?? row.startedAt),
      `${row.exercises.length} ${row.exercises.length === 1 ? "exercise" : "exercises"} · ${sets} ${sets === 1 ? "set" : "sets"}`,
    ]
      .filter(Boolean)
      .join(" · ");
  }
  return row.name ?? "Saved preferences";
}
function describe(value: unknown, state: AppState, other: unknown) {
  if (value == null || (value as any)?.status === "deleted")
    return summary(value);
  const row = unwrap(value),
    compare = unwrap(other);
  if (typeof row?.seat === "string" && "startingWeightKg" in row)
    return (
      [
        row.seat && `Seat: ${row.seat}`,
        row.grip && `Grip / handle: ${row.grip}`,
        row.startingWeightKg !== null &&
          `Starting resistance: ${toDisplay(row.startingWeightKg, state.settings.unit).toLocaleString(undefined, { maximumFractionDigits: 2 })} ${unitLabel(state.settings.unit)}`,
      ]
        .filter(Boolean)
        .join("\n") || "No setup notes"
    );
  if (typeof row?.steps === "number") return summary(value);
  if (row?.date && typeof row.weight === "number")
    return exerciseLoadLabel(
      row.weight,
      state.settings.bodyweightUnit ?? state.settings.unit,
    );
  if (typeof row !== "object" || row == null) return summary(value);
  if (Array.isArray(row))
    return row
      .map(
        (id) =>
          [...state.routines, ...EXERCISES, ...state.customExercises].find(
            (r) => r.id === id,
          )?.name ?? String(id),
      )
      .join(", ");
  if (Array.isArray(row.restDays))
    return [
      `Rest days: ${row.restDays.map((day: number) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][day]).join(", ") || "None"}`,
      `Starts: ${date(row.startsOn)}`,
      row.carryForward
        ? "Missed sessions move to the next training day"
        : "Missed sessions stay on their planned day",
      ...(row.exceptions ?? []).map(
        (entry: any) =>
          `${state.routines.find((r) => r.id === entry.routineId)?.name ?? "Session"}: ${date(entry.originalDate)} ${entry.date ? `→ ${date(entry.date)}` : "· removed / skipped"}`,
      ),
    ].join("\n");
  if (Array.isArray(row.exercises)) {
    const lookup = [...EXERCISES, ...state.customExercises];
    const details: string[] = [];
    if (!sameState(row.notes, compare?.notes) && row.notes)
      details.push(`Notes: ${row.notes}`);
    if (typeof row.duration === "number" && row.duration !== compare?.duration)
      details.push(
        `Duration: ${row.durationRecorded === false ? "Not logged" : `${Math.round(row.duration / 60)} min`}`,
      );
    if (row.injury && !sameState(row.injury, compare?.injury))
      details.push(
        `Pain / injury: ${row.injury.area || "Recorded"}${row.injury.cutShort ? " · cut short" : ""}${row.injury.notes ? `\n${row.injury.notes}` : ""}\nStrength trends: ${row.injury.excludeFromPerformance ? "excluded" : "included"}`,
      );
    else if (row.injury === null && compare?.injury)
      details.push("Pain / injury note removed");
    else if (row.injury === undefined && compare?.injury)
      details.push("Existing pain / injury context is kept");
    for (const entry of row.exercises) {
      const previous = compare?.exercises?.find(
        (e: any) => e.exerciseId === entry.exerciseId,
      );
      if (sameState(entry, previous)) continue;
      const definition = lookup.find((e) => e.id === entry.exerciseId);
      const sets = Array.isArray(entry.sets)
        ? entry.sets
            .flatMap((set: any, index: number) => {
              if (
                sameState(
                  set,
                  previous?.sets?.find((s: any) => s.id === set.id),
                )
              )
                return [];
              return [
                `Set ${index + 1}: ${set.duration ? `${set.duration} sec` : `${exerciseLoadLabel(set.weight, state.settings.reportUnit ?? state.settings.unit, definition)} × ${set.reps || "—"}`}${set.kind === "warmup" ? " · warm-up" : set.kind === "drop" ? " · drop set" : set.kind === "failure" ? " · to failure" : ""}`,
              ];
            })
            .join("\n")
        : `${entry.sets} sets · ${entry.repMin}–${entry.repMax} reps`;
      if (sets) details.push(`${definition?.name ?? "Exercise"}\n${sets}`);
    }
    return (
      details.join("\n\n") ||
      "Set values are the same. The workout's name, timing or other context differs."
    );
  }
  return Object.entries(row)
    .filter(([key]) => key !== "id")
    .map(
      ([key, value]) =>
        `${friendly(key)}: ${typeof value === "object" ? (Array.isArray(value) ? value.join(", ") : "Updated") : String(value)}`,
    )
    .join("\n");
}
function download(state: AppState, source: string) {
  const url = URL.createObjectURL(
    new Blob(
      [
        JSON.stringify(
          {
            format: "replog-backup",
            exportedAt: new Date().toISOString(),
            state,
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    ),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = `replog-${source}-backup.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export default function SyncConflict({
  local,
  remote,
  base,
  onClose,
  onApply,
  saving,
  error,
}: {
  local: AppState;
  base?: AppState;
  remote: AppState;
  onClose: () => void;
  onApply: (choices: SyncChoices | "local" | "remote") => void;
  saving: boolean;
  error: string;
}) {
  const [choices, setChoices] = useState<SyncChoices>({});
  const [complete, setComplete] = useState<"local" | "remote" | null>(null);
  const mixed = useMemo(
    () => mergeTrainingStates(base, local, remote, choices),
    [base, local, remote, choices],
  );
  const source = complete === "local" ? local : remote;
  const preview =
    mixed.structural && complete
      ? mergeTrainingStates(source, source, source, choices)
      : mixed;
  const changes = preview.changes;
  const resolved = changes.filter((change) => !!choices[change.key]).length;
  const combined = !mixed.structural;
  const canSave =
    !saving && (combined || !!complete) && resolved === changes.length;
  return (
    <Modal
      title="Review unsynced changes"
      subtitle={
        combined
          ? "Pick the correct saves below. Your other entries are kept."
          : complete
            ? `You selected the complete ${complete === "local" ? "device" : "online"} copy. Both previous copies will be kept for recovery.`
            : "Review the differences below before syncing."
      }
      className="sync-review-modal"
      onClose={onClose}
      canClose={!saving}
      footer={
        <div className="sync-review-footer">
          <button className="btn secondary" disabled={saving} onClick={onClose}>
            Decide later
          </button>
          <button
            className="btn primary"
            disabled={!canSave}
            onClick={() =>
              onApply(combined ? choices : { ...choices, $complete: complete! })
            }
          >
            {saving ? "Saving recovery copy…" : "Save choices"}
          </button>
        </div>
      }
    >
      {changes.length > 0 && (
        <div className="sync-review-progress">
          <span>
            {resolved} of {changes.length} resolved
          </span>
        </div>
      )}
      <div className="sync-review-list">
        {changes.map((change, index) => (
          <fieldset key={change.key} className="sync-review-item">
            <legend>
              {index + 1}.{" "}
              {change.duplicate
                ? "Possible repeat save"
                : change.label.startsWith("Steps: ")
                  ? `Daily steps · ${date(change.label.slice(7))}`
                  : changeLabel(change.label, local)}
            </legend>
            {change.duplicate && (
              <p className="sync-review-explain">
                These look like two saves of the same workout. Keep the correct
                entries; other copies move to Recently deleted.
              </p>
            )}
            <div className="sync-review-options">
              {(change.duplicate
                ? change.duplicate.map((workout, i) => ({
                    value: `keep:${workout.id}`,
                    title: `Keep save ${i + 1}`,
                    data: workout,
                    state: local,
                    compare: change.duplicate!.find((w) => w.id !== workout.id),
                  }))
                : [
                    {
                      value: "local",
                      title: "This device",
                      data: change.local,
                      state: local,
                      compare: change.remote,
                    },
                    {
                      value: "remote",
                      title: "Saved online",
                      data: change.remote,
                      state: remote,
                      compare: change.local,
                    },
                  ]
              ).map((option) => {
                const details =
                  change.label.endsWith(".startingWeightKg") &&
                  typeof option.data === "number"
                    ? `${toDisplay(option.data, option.state.settings.unit).toLocaleString(undefined, { maximumFractionDigits: 2 })} ${unitLabel(option.state.settings.unit)}`
                    : describe(option.data, option.state, option.compare);
                const more =
                  details.length > 200 || details.split("\n").length > 5;
                return (
                  <div
                    className={
                      "sync-review-option " +
                      (choices[change.key] === option.value ? "selected" : "")
                    }
                    key={option.value}
                  >
                    <label>
                      <input
                        type="radio"
                        name={change.key}
                        value={option.value}
                        checked={choices[change.key] === option.value}
                        disabled={saving}
                        onChange={() =>
                          setChoices((old) => ({
                            ...old,
                            [change.key]: option.value,
                          }))
                        }
                      />
                      <span>
                        <strong>{option.title}</strong>
                        <span>{summary(option.data)}</span>
                      </span>
                      {choices[change.key] === option.value && (
                        <Check size={16} aria-hidden="true" />
                      )}
                    </label>
                    {details !== summary(option.data) && (
                      <p
                        className={
                          "sync-review-values" + (more ? " truncated" : "")
                        }
                      >
                        {details}
                      </p>
                    )}
                    {more && (
                      <details>
                        <summary>All differences</summary>
                        <p>{details}</p>
                      </details>
                    )}
                  </div>
                );
              })}
            </div>
            {change.duplicate && (
              <label className="sync-review-separate">
                <input
                  type="radio"
                  name={change.key}
                  value="separate"
                  checked={choices[change.key] === "separate"}
                  disabled={saving}
                  onChange={() =>
                    setChoices((old) => ({ ...old, [change.key]: "separate" }))
                  }
                />
                <span>
                  <strong>Keep as separate sessions</strong>
                  <small>
                    Use this if you intentionally logged more than one workout.
                  </small>
                </span>
              </label>
            )}
          </fieldset>
        ))}
      </div>
      {!combined && (
        <section className="sync-review-fallback">
          <h3>These changes depend on each other</h3>
          <p>
            A routine or exercise was removed in one copy and is still used in
            the other. Adjust the choices above, or choose one complete copy
            below.
          </p>
          {(["local", "remote"] as const).map((source) => (
            <label key={source}>
              <input
                type="radio"
                name="complete-copy"
                checked={complete === source}
                onChange={() => setComplete(source)}
                disabled={saving}
              />
              <span>
                <strong>
                  {source === "local"
                    ? "Use this device's complete copy"
                    : "Use the complete online copy"}
                </strong>
                <small>
                  {(source === "local" ? local : remote).workouts.length}{" "}
                  workouts ·{" "}
                  {(source === "local" ? local : remote).routines.length}{" "}
                  routines
                </small>
              </span>
            </label>
          ))}
          <p className="fineprint">
            A complete copy does not combine separate changes. Both original
            copies will be saved on this device for recovery.
          </p>
        </section>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <details className="sync-review-backups">
        <summary>Recovery copies</summary>
        <p>
          Before applying your choices, RepLog saves both original copies on
          this device. You can also download them here.
        </p>
        <div>
          <button
            className="text-btn"
            onClick={() => download(local, "device")}
          >
            Download device copy
          </button>
          <button
            className="text-btn"
            onClick={() => download(remote, "online")}
          >
            Download online copy
          </button>
        </div>
      </details>
    </Modal>
  );
}
