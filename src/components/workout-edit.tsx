"use client";
import { useEffect, useMemo, useState, useRef, type ComponentProps } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Plus,
  Repeat2,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import {
  uid,
  type AppState,
  type ManualDraft,
  type Exercise,
  type Workout,
  type WorkoutExercise,
  type SetEntry,
} from "@/lib/model";
import {
  correctWorkoutExercise,
  editWorkoutDraft,
  saveWorkoutEdit,
} from "@/lib/workout-history";
import { manualExercise } from "@/lib/manual-workouts";
import { sameRecordedSet, workoutReview, type WorkoutReviewChange } from "@/lib/workout-review";
import { exerciseLoadConvention, exerciseLoadLabel } from "@/lib/exercise-load";
import { isTimedHold } from "@/lib/exercise-tracking";
import { sameState } from "@/lib/sync-merge";
import { localDate } from "@/lib/training";
import { getSessionUnit, getExerciseUnit, toDisplay, toKg } from "@/lib/units";
import { ExercisePicker } from "./editors";
import ExerciseVisual from "./exercise-visual";
import { InjuryEditor } from "./injury-note";
import { Modal } from "./ui";
import NumberField from "./number-field";
import { useWorkoutUndo } from "./use-workout-undo";
import { useEditorKeyboard } from "./use-editor-keyboard";
import { focusNextWorkoutInput } from "./workout-input-navigation";

function CorrectionNumber(props: ComponentProps<typeof NumberField>) {
  return (
    <div className="workout-number">
      <NumberField
        {...props}
        onFocus={(event) => event.currentTarget.select()}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            focusNextWorkoutInput(event.currentTarget);
          }
        }}
      />
    </div>
  );
}

export default function WorkoutEdit({
  state,
  workout,
  initialSetId,
  exercises,
  onSave,
  onClose,
  onCreateExercise,
  onDraftChange,
  onDiscard,
}: {
  state: AppState;
  workout: Workout;
  initialSetId?: string;
  exercises: Exercise[];
  onSave: (fn: (s: AppState) => AppState) => void;
  onClose: () => void;
  onCreateExercise: (exercise: Exercise) => void;
  onPreferences: (patch: Partial<AppState["settings"]>) => void;
  onDraftChange: (draft: ManualDraft) => void;
  onDiscard: () => void;
}) {
  const root = useRef<HTMLDivElement>(null),
    baseline = useRef(workout);
  const draft = state.historyEdit?.draft ?? editWorkoutDraft(workout),
    unit = getSessionUnit(draft, state.settings);
  const recorded = useMemo(
    () => new Map(workout.exercises.flatMap((entry) =>
      entry.sets.filter((set) => set.done).map((set) => [set.id, set] as const),
    )),
    [workout.exercises],
  );
  const draftSets = draft.exercises.flatMap((entry) => entry.sets);
  const draftSetIds = new Set(draftSets.map((set) => set.id));
  const changedSetCount = draftSets.filter((set) => {
    const previous = recorded.get(set.id);
    return !previous || !sameRecordedSet(previous, set);
  }).length + [...recorded.keys()].filter((id) => !draftSetIds.has(id)).length;
  const undo = useWorkoutUndo(draft, (next) =>
    onDraftChange(next as ManualDraft),
  );
  const [error, setError] = useState("");
  const [review, setReview] = useState<{
    changes: WorkoutReviewChange[];
    draft: ManualDraft;
    original: Workout;
  } | null>(null);
  const [picker, setPicker] = useState<number | "add" | null>(null),
    [discard, setDiscard] = useState(false);
  const [open, setOpen] = useState(() => {
    const first =
      draft.exercises.find((entry) =>
        entry.sets.some((set) => set.id === initialSetId),
      ) ?? draft.exercises[0];
    return new Set(first ? [first.exerciseId] : []);
  });
  const [metadata, setMetadata] = useState(false),
    [saving, setSaving] = useState(false);
  const { active, keyboard } = useEditorKeyboard(root);
  useEffect(() => {
    if (!initialSetId) return;
    const frame = requestAnimationFrame(() => {
      const row = root.current?.querySelector(
        `[data-set-id="${CSS.escape(initialSetId)}"]`,
      );
      row
        ?.querySelector<HTMLInputElement>("input")
        ?.focus({ preventScroll: true });
      row?.scrollIntoView({ block: "center", behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [initialSetId]);
  const change = (
    next: ManualDraft,
    label = "Workout edited",
    group?: string,
  ) => {
    setReview(null);
    setError("");
    undo.change(next, label, group);
  };
  const editEntry = (index: number, patch: Partial<WorkoutExercise>) =>
    change({
      ...draft,
      exercises: draft.exercises.map((e, i) =>
        i === index ? { ...e, ...patch } : e,
      ),
    });
  function editSet(
    index: number,
    row: number,
    patch: Partial<SetEntry>,
    field: string,
  ) {
    change(
      {
        ...draft,
        exercises: draft.exercises.map((e, i) =>
          i === index
            ? {
                ...e,
                ...(field === "weight"
                  ? { weightAnchorSetId: e.sets[row].id }
                  : {}),
                sets: e.sets.map((s, j) =>
                  j === row ? { ...s, ...patch } : s,
                ),
              }
            : e,
        ),
      },
      "Set edited",
      `${draft.exercises[index].sets[row].id}:${field}`,
    );
  }
  function reviewChanges() {
    const invalid = [
      ...(root.current?.querySelectorAll<HTMLInputElement>("input,textarea") ??
        []),
    ].find((i) => !i.checkValidity());
    if (invalid) {
      if (invalid.closest(".correction-metadata")) setMetadata(true);
      const entry = invalid.closest(".correction-exercise");
      if (entry)
        setOpen((current) =>
          new Set(current).add(entry.id.slice("movement-".length)),
        );
      requestAnimationFrame(() => invalid.reportValidity());
      return;
    }
    try {
      if (!sameState(baseline.current, workout))
        throw new Error(
          "This workout changed elsewhere. Return to History and reopen it before applying corrections.",
        );
      const candidate = saveWorkoutEdit(state, workout.id, draft).workouts.find(
        (w) => w.id === workout.id,
      )!;
      const changes = workoutReview(workout, candidate, exercises);
      if (!changes.length) {
        setError("No changes to apply.");
        return;
      }
      if (document.activeElement instanceof HTMLElement)
        document.activeElement.blur();
      setReview({
        changes,
        draft: structuredClone(draft),
        original: structuredClone(workout),
      });
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function apply() {
    if (!review || saving) return;
    try {
      if (
        !sameState(review.original, workout) ||
        !sameState(review.draft, draft)
      )
        throw new Error(
          "The workout changed during review. Review the latest corrections again.",
        );
      setSaving(true);
      onSave((s) => {
        if (
          !sameState(
            s.workouts.find((w) => w.id === workout.id),
            review.original,
          )
        )
          throw new Error(
            "This workout changed on another device. Reopen it before saving.",
          );
        return saveWorkoutEdit(s, workout.id, review.draft);
      });
      onClose();
    } catch (e) {
      setSaving(false);
      setReview(null);
      setError((e as Error).message);
    }
  }
  function selectMany(ids: string[], libraryState = state) {
    try {
      const next =
        typeof picker === "number"
          ? correctWorkoutExercise(libraryState, draft, picker, ids[0])
          : {
              ...draft,
              exercises: [
                ...draft.exercises,
                ...ids.map((id) =>
                  manualExercise(libraryState, id, draft.performedOn),
                ),
              ],
            };
      change(next, "Exercises edited");
      setOpen((current) => new Set([...current, ...ids]));
      setPicker(null);
      requestAnimationFrame(() =>
        document.getElementById(`movement-${ids[0]}`)?.scrollIntoView({
          block: "start",
          behavior: "instant",
        }),
      );
    } catch (e) {
      setError((e as Error).message);
      setPicker(null);
    }
  }
  return (
    <div
      className="workout-edit-page correction-page"
      ref={root}
      data-keyboard={keyboard}
    >
      <header className="correction-header">
        <button
          className="text-btn"
          onClick={onClose}
          aria-label="Save edit draft and return to History"
        >
          <ArrowLeft size={17} />
          History
        </button>
        <h1>Edit workout</h1>
        <button
          className="icon-btn"
          aria-label="Discard workout edits"
          onClick={() => setDiscard(true)}
        >
          <Trash2 size={17} />
        </button>
      </header>
      <details
        className="correction-metadata"
        open={metadata}
        onToggle={(e) => setMetadata(e.currentTarget.open)}
      >
        <summary>
          <span className="correction-title">
            <strong>{draft.name || "Workout"}</strong>
            <small>
              {new Date(`${draft.performedOn}T12:00:00`).toLocaleDateString(
                undefined,
                { month: "short", day: "numeric" },
              )}
              {draft.durationMinutes !== null
                ? ` · ${draft.durationMinutes} min`
                : ""}
            </small>
          </span>
          <span className="correction-details-label">
            Details <ChevronDown size={16} aria-hidden="true" />
          </span>
        </summary>
        <div className="correction-metadata-grid">
          <label className="correction-name">
            Workout name
            <input
              aria-label="Workout name"
              value={draft.name}
              required
              maxLength={100}
              onChange={(e) =>
                change(
                  { ...draft, name: e.target.value },
                  "Name edited",
                  "name",
                )
              }
            />
          </label>
          <label>
            Date finished
            <input
              aria-label="Edit workout date"
              type="date"
              min="2000-01-01"
              max={localDate()}
              required
              value={draft.performedOn}
              onChange={(e) =>
                e.target.value &&
                change({ ...draft, performedOn: e.target.value })
              }
            />
          </label>
          <label>
            Finish time
            <input
              aria-label="Edit workout finish time"
              type="time"
              value={draft.finishedAt}
              required
              onChange={(e) =>
                e.target.value &&
                change({ ...draft, finishedAt: e.target.value })
              }
            />
          </label>
          <label>
            Minutes
            <NumberField
              aria-label="Edit workout duration"
              value={draft.durationMinutes}
              min={1}
              max={10080}
              decimals={0}
              step={1}
              inputMode="numeric"
              placeholder="Optional"
              onValueChange={(v) =>
                change(
                  { ...draft, durationMinutes: v },
                  "Duration edited",
                  "duration",
                )
              }
            />
          </label>
          <label className="correction-name">
            Session notes
            <textarea
              aria-label="Session notes"
              value={draft.notes}
              maxLength={3000}
              onChange={(e) =>
                change(
                  { ...draft, notes: e.target.value },
                  "Notes edited",
                  "notes",
                )
              }
            />
          </label>
        </div>
        <InjuryEditor
          value={draft.injury}
          onChange={(injury) => change({ ...draft, injury })}
        />
      </details>
      <div className="correction-section-heading">
        <h2>
          Exercises <small>{draft.exercises.length}</small>
        </h2>
        <button
          className="text-btn"
          onClick={() => setPicker("add")}
          disabled={draft.exercises.length >= 40}
        >
          <Plus size={16} />
          Add exercise
        </button>
      </div>
      <div className="correction-exercises">
        {draft.exercises.map((entry, index) => {
          const exercise = exercises.find((e) => e.id === entry.exerciseId),
            name = exercise?.name ?? "Unknown exercise",
            exerciseUnit = getExerciseUnit(entry, unit),
            cardio = entry.tracking === "cardio",
            timed = isTimedHold(entry) || exercise?.timed;
          const expanded = open.has(entry.exerciseId);
          const firstSet = entry.sets[0];
          const firstResult =
            firstSet &&
            (cardio
              ? `${firstSet.duration ?? 0}s${firstSet.distance ? ` · ${firstSet.distance} km` : ""}`
              : timed
                ? `${firstSet.duration ?? firstSet.reps}s`
                : `${exerciseLoadLabel(firstSet.weight, exerciseUnit, exercise)} × ${firstSet.reps}`);
          return (
            <article
              key={entry.exerciseId}
              id={`movement-${entry.exerciseId}`}
              className="workout-exercise correction-exercise"
            >
              <button
                className="correction-exercise-toggle"
                aria-expanded={expanded}
                aria-controls={`correction-${entry.exerciseId}`}
                onClick={() =>
                  setOpen((current) => {
                    const next = new Set(current);
                    if (expanded) next.delete(entry.exerciseId);
                    else next.add(entry.exerciseId);
                    return next;
                  })
                }
              >
                <span className="correction-thumbnail">
                  <ExerciseVisual exercise={exercise} size={24} />
                </span>
                <span>
                  <strong role="heading" aria-level={3}>
                    {name}
                  </strong>
                  <small>
                    {entry.sets.length}{" "}
                    {cardio
                      ? entry.sets.length === 1
                        ? "interval"
                        : "intervals"
                      : entry.sets.length === 1
                        ? "set"
                        : "sets"}
                    {!expanded && firstResult && ` · ${firstResult}`}
                  </small>
                </span>
                <ChevronDown size={17} aria-hidden="true" />
              </button>
              <div id={`correction-${entry.exerciseId}`} hidden={!expanded}>
                <div className="correction-exercise-actions">
                  <details className="load-convention">
                    <summary>
                      {exerciseLoadConvention(exercise)?.short ??
                        "Cardio intervals"}
                    </summary>
                    <p>
                      {exerciseLoadConvention(exercise)?.hint ??
                        "Time in seconds; distance in kilometres."}
                    </p>
                  </details>
                  <button
                    className="text-btn"
                    aria-label={`Swap exercise: ${name}`}
                    onClick={() => setPicker(index)}
                  >
                    <Repeat2 size={16} />
                    Swap exercise
                  </button>
                </div>
                <div className="correction-sets">
                  <div className="correction-set-head">
                    <span>Set</span>
                    {!cardio ? (
                      <>
                        <label>
                          <select
                            aria-label={`Weight unit for ${name}`}
                            value={exerciseUnit}
                            onChange={(e) =>
                              editEntry(index, {
                                unit: e.target.value as "kg" | "lb",
                              })
                            }
                          >
                            <option value="kg">kg</option>
                            <option value="lb">lbs</option>
                          </select>
                        </label>
                        <span>{timed ? "Seconds" : "Reps"}</span>
                      </>
                    ) : (
                      <>
                        <span>Seconds</span>
                        <span>km</span>
                      </>
                    )}
                    <span />
                  </div>
                  {entry.sets.map((set, row) => {
                    const previous = recorded.get(set.id);
                    const changed = !previous || !sameRecordedSet(previous, set);
                    const original = previous && (cardio
                      ? `${previous.duration ?? 0} sec${previous.distance == null ? "" : ` · ${previous.distance} km`}`
                      : `${exerciseLoadLabel(previous.weight, exerciseUnit, exercise)} × ${timed ? `${previous.duration ?? previous.reps} sec` : previous.reps}`);
                    return (
                      <div
                        className="correction-set-row"
                        key={set.id}
                        data-set-id={set.id}
                        data-changed={changed || undefined}
                      >
                        <span className="correction-set-index">
                          {row + 1}
                          {set.kind !== "normal" && (
                            <small>
                              {set.kind === "warmup"
                                ? "W"
                                : set.kind === "drop"
                                  ? "D"
                                  : "F"}
                            </small>
                          )}
                        </span>
                        {!cardio ? (
                          <>
                            <CorrectionNumber
                              required
                              aria-label={`${name} set ${row + 1} weight`}
                              value={
                                set.entered?.weight === false
                                  ? null
                                  : toDisplay(set.weight, exerciseUnit)
                              }
                              min={0}
                              max={toDisplay(2000, exerciseUnit)}
                              step="any"
                              inputMode="decimal"
                              enterKeyHint="next"
                              onValueChange={(v) =>
                                editSet(
                                  index,
                                  row,
                                  {
                                    weight:
                                      v === null ? 0 : toKg(v, exerciseUnit),
                                    entered: {
                                      weight: v !== null,
                                      reps: set.reps > 0,
                                    },
                                  },
                                  "weight",
                                )
                              }
                            />
                            <CorrectionNumber
                              required
                              aria-label={`${name} set ${row + 1} ${timed ? "seconds" : "reps"}`}
                              value={
                                ((timed ? set.duration : undefined) ??
                                  set.reps) ||
                                null
                              }
                              min={1}
                              max={
                                timed && set.duration !== undefined ? 86400 : 999
                              }
                              step={
                                timed && set.duration !== undefined ? "any" : 1
                              }
                              decimals={
                                timed && set.duration !== undefined ? 2 : 0
                              }
                              inputMode={
                                timed && set.duration !== undefined
                                  ? "decimal"
                                  : "numeric"
                              }
                              enterKeyHint={
                                row === entry.sets.length - 1 ? "done" : "next"
                              }
                              onValueChange={(v) =>
                                editSet(
                                  index,
                                  row,
                                  timed && set.duration !== undefined
                                    ? {
                                        duration: v ?? 0,
                                        reps:
                                          v === null ? 0 : Math.max(1, set.reps),
                                      }
                                    : { reps: v ?? 0 },
                                  timed ? "duration" : "reps",
                                )
                              }
                            />
                          </>
                        ) : (
                          <>
                            <CorrectionNumber
                              aria-label={`${name} set ${row + 1} seconds`}
                              value={set.duration || null}
                              required
                              min={1}
                              max={86400}
                              step="any"
                              inputMode="decimal"
                              enterKeyHint="next"
                              onValueChange={(v) =>
                                editSet(
                                  index,
                                  row,
                                  { duration: v ?? 0 },
                                  "duration",
                                )
                              }
                            />
                            <CorrectionNumber
                              aria-label={`${name} set ${row + 1} distance`}
                              value={set.distance ?? null}
                              min={0}
                              max={1000}
                              decimals={3}
                              step="any"
                              enterKeyHint={
                                row === entry.sets.length - 1 ? "done" : "next"
                              }
                              onValueChange={(v) =>
                                editSet(
                                  index,
                                  row,
                                  { distance: v ?? 0 },
                                  "distance",
                                )
                              }
                            />
                          </>
                        )}
                        <button
                          className="icon-btn"
                          aria-label={`Remove ${name} set ${row + 1}`}
                          disabled={entry.sets.length === 1}
                          onClick={() =>
                            editEntry(index, {
                              sets: entry.sets.filter((s) => s.id !== set.id),
                            })
                          }
                        >
                          <X size={15} />
                        </button>
                        {changed && <span className="correction-recorded">
                          {original ? `Recorded: ${original}` : "New set"}
                        </span>}
                      </div>
                    );
                  })}
                </div>
                <div className="correction-set-tools">
                  <button
                    className="text-btn correction-add-set"
                    disabled={entry.sets.length >= 20}
                    onClick={() =>
                      editEntry(index, {
                        sets: [
                          ...entry.sets,
                          {
                            id: uid(),
                            weight: 0,
                            reps: 0,
                            kind: "normal",
                            rpe: null,
                            done: false,
                            ...(cardio || timed ? { duration: 0 } : {}),
                            ...(cardio ? { distance: 0 } : {}),
                          },
                        ],
                      })
                    }
                  >
                    <Plus size={15} />
                    Add set
                  </button>
                  <details className="correction-tools">
                    <summary>
                      Notes & options{" "}
                      <ChevronDown size={14} aria-hidden="true" />
                    </summary>
                    <label>
                      Exercise notes
                      <textarea
                        aria-label={`${name} exercise notes`}
                        value={entry.notes}
                        maxLength={3000}
                        onChange={(e) =>
                          editEntry(index, { notes: e.target.value })
                        }
                      />
                    </label>
                    <div className="correction-kind-options">
                      {entry.sets.map((s, j) => (
                        <label key={s.id}>
                          Set {j + 1} type
                          <select
                            aria-label={`${name} set ${j + 1} type`}
                            value={s.kind}
                            onChange={(e) =>
                              editSet(
                                index,
                                j,
                                { kind: e.target.value as SetEntry["kind"] },
                                "kind",
                              )
                            }
                          >
                            <option value="normal">Working</option>
                            <option value="warmup">Warm-up</option>
                            <option value="drop">Drop</option>
                            <option value="failure">Failure</option>
                          </select>
                        </label>
                      ))}
                    </div>
                    <div className="correction-options-actions">
                      <button
                        className="text-btn"
                        disabled={index === 0}
                        onClick={() => {
                          const entries = [...draft.exercises];
                          [entries[index - 1], entries[index]] = [
                            entries[index],
                            entries[index - 1],
                          ];
                          change({ ...draft, exercises: entries });
                        }}
                      >
                        Move up
                      </button>
                      <button
                        className="text-btn"
                        disabled={index === draft.exercises.length - 1}
                        onClick={() => {
                          const entries = [...draft.exercises];
                          [entries[index + 1], entries[index]] = [
                            entries[index],
                            entries[index + 1],
                          ];
                          change({ ...draft, exercises: entries });
                        }}
                      >
                        Move down
                      </button>
                      <button
                        className="text-btn danger-text"
                        onClick={() =>
                          change({
                            ...draft,
                            exercises: draft.exercises.filter(
                              (_, i) => i !== index,
                            ),
                          })
                        }
                      >
                        Remove exercise
                      </button>
                    </div>
                  </details>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      {error && (
        <p className="form-error correction-error" role="alert">
          {error}
        </p>
      )}
      <footer className="correction-footer">
        {keyboard && active ? (
          <>
            <span className="fineprint">Editing set</span>
            <div>
              <button
                className="text-btn"
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => focusNextWorkoutInput(active)}
              >
                Next
                <ArrowRight size={15} />
              </button>
              <button
                className="text-btn"
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => active.blur()}
              >
                <Check size={15} />
                Done
              </button>
            </div>
          </>
        ) : (
          <>
            <span className="fineprint">
              {changedSetCount ? `${changedSetCount} ${changedSetCount === 1 ? "set" : "sets"} changed · Draft saved` : "Edits saved as draft"}
            </span>
            <div>
              {undo.available && (
                <button
                  className="text-btn"
                  onClick={undo.undo}
                  aria-label="Undo edit"
                >
                  <RotateCcw size={15} />
                  Undo
                </button>
              )}
              <button className="btn primary" onClick={reviewChanges}>
                Review changes
                <ArrowRight size={16} />
              </button>
            </div>
          </>
        )}
      </footer>
      {picker !== null && (
        <ExercisePicker
          createLabel={
            typeof picker === "number" ? "Create & swap" : "Create & add"
          }
          intent={typeof picker === "number" ? "swap" : "add"}
          title={
            typeof picker === "number"
              ? `Swap ${exercises.find((e) => e.id === draft.exercises[picker].exerciseId)?.name ?? "exercise"}`
              : "Add exercises"
          }
          subtitle={
            typeof picker === "number"
              ? "Correct this exercise while keeping its recorded sets, weights and reps."
              : "Choose the exercises you performed."
          }
          exercises={exercises}
          excludeIds={draft.exercises.map((e) => e.exerciseId)}
          selectionLimit={40 - draft.exercises.length}
          onClose={() => setPicker(null)}
          onSelect={(id) => selectMany([id])}
          onSelectMany={picker === "add" ? (ids) => selectMany(ids) : undefined}
          onCreate={(exercise) => {
            onCreateExercise(exercise);
            selectMany([exercise.id], {
              ...state,
              customExercises: [...state.customExercises, exercise],
            });
          }}
        />
      )}
      {discard && (
        <Modal
          title="Discard workout edits?"
          subtitle="Any corrections saved in this draft will be lost."
          onClose={() => setDiscard(false)}
        >
          <div className="modal-actions">
            <button className="btn secondary" onClick={() => setDiscard(false)}>
              Keep editing
            </button>
            <button className="btn danger" onClick={onDiscard}>
              Discard edits
            </button>
          </div>
        </Modal>
      )}
      {review && (
        <Modal
          title="Review workout changes"
          className="workout-review-modal"
          onClose={() => setReview(null)}
          footer={
            <div className="modal-actions">
              <button className="btn secondary" onClick={() => setReview(null)}>
                Keep editing
              </button>
              <button className="btn primary" disabled={saving} onClick={apply}>
                <Check size={16} />
                Save changes
              </button>
            </div>
          }
        >
          <p className="fineprint">
            {review.changes.length}{" "}
            {review.changes.length === 1 ? "change" : "changes"} ·{" "}
            {workout.name}
          </p>
          <ol className="workout-review-list">
            {review.changes.map((c, i) => (
              <li key={i}>
                <strong>{c.label}</strong>
                <div>
                  <span>{c.before}</span>
                  <ArrowRight size={15} />
                  <b>{c.after}</b>
                </div>
              </li>
            ))}
          </ol>
        </Modal>
      )}
    </div>
  );
}
