"use client";
import ExerciseVisual from "./exercise-visual";
import { exercisePriority } from "@/lib/routine-priority";
import {
  matchesExercise,
  exerciseSearchRank,
  exerciseSearchMatch,
} from "@/lib/exercise-search";
import { useRoutineDraft } from "./use-routine-draft";
import { useEffect, useId, useRef, useState } from "react";
import {
  Plus,
  Search,
  X,
  ChevronUp,
  ChevronDown,
  Check,
  ArrowLeft,
  Dumbbell,
  Repeat2,
  Pin,
} from "lucide-react";
import {
  type Routine,
  type Exercise,
  type AppState,
  uid,
  muscleGroups,
  equipmentTypes,
} from "@/lib/model";
import { Modal, Empty } from "./ui";
export function ExercisePicker({
  exercises,
  onSelect,
  onClose,
  title = "Find your next exercise",
  subtitle = "Choose a movement to add to your workout.",
  initialMuscle = "All muscles",
  excludeIds = [],
  onCreate,
  createLabel = "Create & add",
  availableEquipment,
  onSelectMany,
  selectionLimit = 40,
  recentIds = [],
  preferredIds = [],
  onTogglePreferred,
  intent = "add",
}: {
  exercises: Exercise[];
  onSelect: (id: string) => void;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  initialMuscle?: string;
  excludeIds?: string[];
  onCreate?: (exercise: Exercise) => void;
  createLabel?: string;
  availableEquipment?: Exercise["equipment"][];
  onSelectMany?: (ids: string[]) => void;
  selectionLimit?: number;
  recentIds?: string[];
  preferredIds?: string[];
  onTogglePreferred?: (id: string) => void;
  intent?: "add" | "swap";
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const multi = !!onSelectMany;
  const [creating, setCreating] = useState(false);
  const [q, setQ] = useState(""),
    [muscle, setMuscle] = useState(initialMuscle);
  const filtered = exercises
    .filter(
      (e) =>
        !excludeIds.includes(e.id) &&
        (!availableEquipment || availableEquipment.includes(e.equipment)) &&
        (muscle === "All muscles" || e.muscle === muscle) &&
        matchesExercise(e, q),
    )
    .sort(
      (a, b) =>
        exerciseSearchRank(a, q) - exerciseSearchRank(b, q) ||
        Number(preferredIds.includes(b.id)) -
          Number(preferredIds.includes(a.id)) ||
        (recentIds.includes(a.id) ? recentIds.indexOf(a.id) : Infinity) -
          (recentIds.includes(b.id) ? recentIds.indexOf(b.id) : Infinity),
    );
  if (creating && onCreate)
    return (
      <CustomExercise
        initialName={q.trim()}
        initialMuscle={
          muscleGroups.includes(muscle as Exercise["muscle"])
            ? (muscle as Exercise["muscle"])
            : undefined
        }
        submitLabel={createLabel}
        onClose={() => setCreating(false)}
        onSave={onCreate}
      />
    );
  return (
    <Modal
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      className={`exercise-picker-modal${intent === "swap" ? " exercise-swap-picker" : ""}`}
      footer={
        multi && (
          <div className="picker-selection-tray">
            <div>
              <strong role="status">{selected.length} selected</strong>
              <button
                className="text-btn"
                disabled={!selected.length}
                aria-label="Clear selection"
                onClick={() => setSelected([])}
              >
                Clear
              </button>
            </div>
            <button
              className="btn primary"
              disabled={!selected.length}
              onClick={() => onSelectMany?.(selected)}
            >
              {selected.length
                ? `Add ${selected.length} ${selected.length === 1 ? "exercise" : "exercises"}`
                : "Add exercises"}
            </button>
          </div>
        )
      }
    >
      <div className="filter-row">
        <div className="search-input">
          <Search size={17} />
          <input
            type="search"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="Search exercises…"
            aria-label="Search exercises"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <select
          aria-label="Filter muscle"
          value={muscle}
          onChange={(e) => setMuscle(e.target.value)}
        >
          {["All muscles", ...muscleGroups].map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </div>
      {availableEquipment && (
        <p className="picker-equipment-note">
          Matches your gym and target muscle.
        </p>
      )}
      {onTogglePreferred && (
        <p className="picker-equipment-note">Pin up to 8 alternatives.</p>
      )}
      <div className="picker-list">
        {filtered.map((e) => (
          <div
            className={
              onTogglePreferred ? "picker-preference-row" : "picker-option-row"
            }
            key={e.id}
          >
            <button
              onClick={() =>
                multi
                  ? setSelected((ids) =>
                      ids.includes(e.id)
                        ? ids.filter((id) => id !== e.id)
                        : ids.length < selectionLimit
                          ? [...ids, e.id]
                          : ids,
                    )
                  : onSelect(e.id)
              }
              aria-pressed={multi ? selected.includes(e.id) : undefined}
              disabled={
                multi &&
                selected.length >= selectionLimit &&
                !selected.includes(e.id)
              }
              className={
                "picker-item" + (selected.includes(e.id) ? " is-selected" : "")
              }
            >
              <span className="exercise-icon">
                <ExerciseVisual exercise={e} size={30} />
              </span>
              <span>
                <strong>{e.name}</strong>
                <small>
                  {preferredIds.includes(e.id) && (
                    <span className="preferred-exercise-label">
                      Preferred ·{" "}
                    </span>
                  )}
                  {!preferredIds.includes(e.id) &&
                    recentIds.includes(e.id) &&
                    !q.trim() && (
                      <span className="preferred-exercise-label">
                        Recent ·{" "}
                      </span>
                    )}
                  {e.muscle} · {e.equipment}
                </small>
                {q.trim() && exerciseSearchMatch(e, q) !== "exact" && (
                  <small className="exercise-search-hint">
                    {exerciseSearchMatch(e, q) === "close"
                      ? "Close name match"
                      : "Common name match"}
                  </small>
                )}
              </span>
              {selected.includes(e.id) ? (
                <Check size={18} />
              ) : intent === "swap" ? (
                <span className="picker-swap-label">
                  <Repeat2 size={15} /> Swap
                </span>
              ) : (
                <Plus size={18} />
              )}
            </button>
            {onTogglePreferred && (
              <button
                type="button"
                className="icon-btn preferred-exercise-pin"
                aria-label={`${preferredIds.includes(e.id) ? "Unpin" : "Pin"} ${e.name} as an alternative`}
                aria-pressed={preferredIds.includes(e.id)}
                disabled={
                  preferredIds.length >= 8 && !preferredIds.includes(e.id)
                }
                onClick={() => onTogglePreferred(e.id)}
              >
                <Pin size={17} />
              </button>
            )}
          </div>
        ))}
        {!filtered.length && (
          <Empty
            title="No exercises found"
            text="Create your own movement here, or adjust your search and filters."
            action={
              onCreate && !selected.length ? (
                <button
                  className="btn primary"
                  onClick={() => setCreating(true)}
                >
                  <Plus size={16} />
                  {q.trim() ? `Create “${q.trim()}”` : "Create custom exercise"}
                </button>
              ) : undefined
            }
          />
        )}
      </div>
      {!!filtered.length && onCreate && !selected.length && (
        <div className="picker-create-footer">
          <span>Missing a movement?</span>
          <button className="btn secondary" onClick={() => setCreating(true)}>
            <Plus size={16} />
            Create custom exercise
          </button>
        </div>
      )}
    </Modal>
  );
}
export function RoutineEditor({
  routine,
  recentIds = [],
  exercises,
  defaultRest,
  restDays = [],
  variation = false,
  onSave,
  onClose,
  onCreateExercise,
}: {
  routine?: Routine;
  recentIds?: string[];
  exercises: Exercise[];
  defaultRest: number;
  restDays?: number[];
  variation?: boolean;
  onSave: (r: Routine) => void;
  onCreateExercise: (exercise: Exercise) => void;
  onClose: () => void;
}) {
  const formId = useId();
  const weekdays = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ];
  const draft = useRoutineDraft(routine, variation);
  const r = draft.routine,
    setR = draft.change;
  const [leaving, setLeaving] = useState(false);
  const [picker, setPicker] = useState<"add" | number | null>(null),
    [error, setError] = useState("");
  const requestClose = () => (draft.dirty ? setLeaving(true) : onClose());
  const [dragged, setDragged] = useState<number | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  useEffect(() => {
    if (picker === null && expanded)
      document
        .getElementById(`${formId}-${expanded}-targets`)
        ?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [picker, expanded, formId]);
  const drag = useRef<{ from: number; to: number; y: number } | null>(null);
  function change(i: number, key: string, value: unknown) {
    setError("");
    setR({
      ...r,
      exercises: r.exercises.map((x, j) =>
        i === j ? { ...x, [key]: value } : x,
      ),
    });
  }
  function move(i: number, delta: number) {
    const a = [...r.exercises];
    [a[i], a[i + delta]] = [a[i + delta], a[i]];
    setR({ ...r, exercises: a });
  }
  function selectExercise(id: string) {
    const cardio = exercises.find((e) => e.id === id)?.tracking === "cardio";
    const timed = exercises.find((e) => e.id === id)?.timed;
    if (r.exercises.some((x) => x.exerciseId === id)) return;
    setR({
      ...r,
      exercises:
        typeof picker === "number"
          ? r.exercises.map((e, i) =>
              i === picker
                ? {
                    ...e,
                    exerciseId: id,
                    notes: "",
                    ...(timed
                      ? { repMin: 1, repMax: 1, rest: 0, duration: 30 }
                      : cardio
                        ? {
                            sets: 1,
                            repMin: 1,
                            repMax: 1,
                            rest: 0,
                            duration: 1200,
                          }
                        : {
                            duration: undefined,
                            ...(exercises.find((x) => x.id === e.exerciseId)
                              ?.tracking === "cardio" || e.duration
                              ? {
                                  sets: 3,
                                  repMin: 8,
                                  repMax: 10,
                                  rest: defaultRest,
                                }
                              : {}),
                          }),
                  }
                : e,
            )
          : [
              ...r.exercises,
              {
                exerciseId: id,
                notes: "",
                ...(cardio
                  ? { sets: 1, repMin: 1, repMax: 1, rest: 0, duration: 1200 }
                  : timed
                    ? { sets: 3, repMin: 1, repMax: 1, rest: 0, duration: 30 }
                    : { sets: 3, repMin: 8, repMax: 10, rest: defaultRest }),
              },
            ],
    });
    setPicker(null);
    setExpanded(id);
    setError("");
  }
  return (
    <>
      {picker === null && (
        <Modal
          title={
            variation
              ? `Edit variation: ${routine?.name}`
              : routine
                ? `Edit ${routine.name}`
                : "Create a routine"
          }

          onClose={requestClose}
          className="routine-editor-modal"
          wide
          footer={
            <div className="routine-editor-actions">
              {leaving ? (
                <>
                  <button
                    className="btn primary"
                    type="button"
                    onClick={() => setLeaving(false)}
                  >
                    Keep editing
                  </button>
                  <button
                    className="text-btn danger-text"
                    type="button"
                    onClick={() => {
                      draft.clear();
                      onClose();
                    }}
                  >
                    Discard changes
                  </button>
                </>
              ) : (
                <button
                  className="btn secondary"
                  type="button"
                  onClick={requestClose}
                >
                  Cancel
                </button>
              )}
              <button
                className="btn primary"
                type="submit"
                form={formId}
                disabled={Boolean(draft.stale)}
              >
                <Check size={17} /> {leaving ? "Save & close" : "Save routine"}
              </button>
            </div>
          }
        >
          {draft.stale && (
            <details className="routine-draft-recovery" open>
              <summary>A device draft is available</summary>
              <p>
                This routine changed since the draft was started. Review your
                device draft before saving over the current routine.
              </p>
              <div className="tool-actions">
                <button
                  type="button"
                  className="btn secondary"
                  onClick={draft.restore}
                >
                  Review device draft
                </button>
                <button
                  type="button"
                  className="text-btn"
                  onClick={draft.discardStale}
                >
                  Discard device draft
                </button>
              </div>
            </details>
          )}
          {draft.dirty && (
            <p className="routine-draft-status" role="status">
              {draft.status === "saved"
                ? "Draft saved on this device"
                : "Unsaved changes · keep this page open"}
            </p>
          )}
          {leaving && (
            <div className="routine-leave-notice" role="alert">
              <strong>Keep your changes?</strong>
              <p>
                Save this routine, continue editing, or discard the device
                draft.
              </p>
            </div>
          )}
          <form
            id={formId}
            inert={Boolean(draft.stale)}
            aria-disabled={Boolean(draft.stale)}
            onInvalidCapture={(event) => {
              const field = event.target as HTMLInputElement;
              const row = field.closest<HTMLElement>("[data-routine-exercise]");
              if (!row) return;
              event.preventDefault();
              setExpanded(row.dataset.routineExercise!);
              setError("Review the highlighted exercise target before saving.");
              requestAnimationFrame(() => field.focus());
            }}
            onSubmit={(e) => {
              e.preventDefault();
              const invalid = r.exercises.find((x) => x.repMax < x.repMin);
              if (invalid) {
                setExpanded(invalid.exerciseId);
                setError("Maximum reps must be at least minimum reps.");
                return;
              }
              try {
                onSave(r);
                draft.clear();
              } catch (error) {
                setError(
                  error instanceof Error
                    ? error.message
                    : "Unable to save this routine.",
                );
              }
            }}
          >
            <div className="form-grid">
              <label>
                {variation ? "Variation name" : "Routine name"}
                <input
                  autoFocus={!routine}
                  required
                  maxLength={100}
                  placeholder="e.g. Push day"
                  value={r.name}
                  onChange={(e) => setR({ ...r, name: e.target.value })}
                />
              </label>
              <label>
                Description (optional)
                <input
                  maxLength={150}
                  placeholder="What are we working on?"
                  value={r.description}
                  onChange={(e) => setR({ ...r, description: e.target.value })}
                />
              </label>
            </div>
            {!variation && (
              <>
                <section
                  className="routine-schedule"
                  aria-label="Weekly schedule"
                >
                  <div className="routine-schedule-heading">
                    <h3>Training days</h3>
                    <label className="routine-color-field">
                      Color
                      <input
                        type="color"
                        aria-label="Routine color"
                        value={r.color}
                        onChange={(e) => setR({ ...r, color: e.target.value })}
                      />
                    </label>
                  </div>
                  <div
                    className="day-options"
                    role="group"
                    aria-label="Training days"
                  >
                    {[0, 1, 2, 3, 4, 5, 6].map((i) => (
                      <button
                        type="button"
                        key={i}
                        disabled={restDays.includes(i)}
                        title={
                          restDays.includes(i)
                            ? "Rest day · change in Edit weekly plan"
                            : weekdays[i]
                        }
                        aria-description={weekdays[i]}
                        aria-pressed={r.days.includes(i)}
                        className={r.days.includes(i) ? "selected" : ""}
                        onClick={() =>
                          setR({
                            ...r,
                            days: r.days.includes(i)
                              ? r.days.filter((x) => x !== i)
                              : [...r.days, i],
                          })
                        }
                      >
                        {weekdays[i].slice(0, 3)}
                      </button>
                    ))}
                  </div>
                  {restDays.length > 0 && (
                    <p className="routine-schedule-note">
                      Rest days are disabled. Adjust in Edit weekly plan.
                    </p>
                  )}
                </section>
              </>
            )}
            {variation && (
              <p className="instruction-text">Uses this routine’s schedule.</p>
            )}
            <div className="routine-exercise-heading">
              <h3>
                Exercises <span>({r.exercises.length})</span>
              </h3>
              <button
                type="button"
                className="btn secondary"
                onClick={() => setPicker("add")}
              >
                <Plus size={16} />
                Add exercise
              </button>
            </div>
            {!r.exercises.length && (
              <p className="routine-empty-lineup">
                Add exercises now or during your workout.
              </p>
            )}
            <div className="routine-edit-exercises">
              {r.exercises.map((x, i) => (
                <div
                  className="routine-edit-item"
                  key={x.exerciseId}
                  data-routine-index={i}
                  data-routine-exercise={x.exerciseId}
                  data-expanded={expanded === x.exerciseId}
                  data-dragging={dragged === i || undefined}
                >
                  <button
                    type="button"
                    className="routine-drag-handle"
                    aria-label={`Reorder ${exercises.find((e) => e.id === x.exerciseId)?.name}`}
                    title="Drag to reorder, or use the up and down arrow keys"
                    onPointerDown={(event) => {
                      event.preventDefault();
                      drag.current = { from: i, to: i, y: event.clientY };
                      setDragged(i);
                      event.currentTarget.setPointerCapture(event.pointerId);
                    }}
                    onPointerMove={(event) => {
                      if (
                        !drag.current ||
                        Math.abs(event.clientY - drag.current.y) < 5
                      )
                        return;
                      const target = document
                        .elementFromPoint(event.clientX, event.clientY)
                        ?.closest<HTMLElement>("[data-routine-index]");
                      if (target?.dataset.routineIndex)
                        drag.current.to = Number(target.dataset.routineIndex);
                      const body = event.currentTarget.closest(".modal-body");
                      const box = body?.getBoundingClientRect();
                      if (body && box) {
                        if (event.clientY > box.bottom - 36)
                          body.scrollBy(0, 12);
                        else if (event.clientY < box.top + 36)
                          body.scrollBy(0, -12);
                      }
                    }}
                    onPointerUp={(event) => {
                      const current = drag.current;
                      drag.current = null;
                      setDragged(null);
                      event.currentTarget.releasePointerCapture(
                        event.pointerId,
                      );
                      if (!current || current.from === current.to) return;
                      setR((previous) => {
                        const list = [...previous.exercises];
                        const [item] = list.splice(current.from, 1);
                        list.splice(current.to, 0, item);
                        return { ...previous, exercises: list };
                      });
                    }}
                    onPointerCancel={() => {
                      drag.current = null;
                      setDragged(null);
                    }}
                    onKeyDown={(event) => {
                      const delta =
                        event.key === "ArrowUp"
                          ? -1
                          : event.key === "ArrowDown"
                            ? 1
                            : 0;
                      if (!delta) return;
                      event.preventDefault();
                      if (i + delta >= 0 && i + delta < r.exercises.length)
                        move(i, delta);
                    }}
                  >
                    ⠿
                  </button>
                  <div className="routine-edit-title">
                    <button
                      type="button"
                      className="routine-target-toggle"
                      aria-expanded={expanded === x.exerciseId}
                      aria-controls={`${formId}-${x.exerciseId}-targets`}
                      title={`Edit targets for ${exercises.find((e) => e.id === x.exerciseId)?.name}`}
                      onClick={() =>
                        setExpanded(
                          expanded === x.exerciseId ? null : x.exerciseId,
                        )
                      }
                    >
                      <span>
                        <strong>
                          <span>{String(i + 1).padStart(2, "0")}</span>
                          {exercises.find((e) => e.id === x.exerciseId)?.name}
                        </strong>
                        <small>
                          {x.sets}{" "}
                          {x.duration
                            ? exercises.find((e) => e.id === x.exerciseId)
                                ?.tracking === "cardio"
                              ? `intervals · ${Math.round(x.duration / 60)} min each`
                              : `holds · ${x.duration} sec each`
                            : `sets · ${x.repMin === x.repMax ? x.repMax : `${x.repMin}–${x.repMax}`} reps`}
                          {" · "}
                          {exercisePriority(
                            x,
                            exercises.find((e) => e.id === x.exerciseId),
                            i,
                          ) === "essential"
                            ? "Essential"
                            : "Optional"}
                        </small>
                      </span>
                      <ChevronDown size={17} />
                    </button>
                    <div
                      className="routine-target-actions"
                      hidden={expanded !== x.exerciseId}
                    >
                      <button
                        className="text-btn routine-swap"
                        type="button"
                        aria-label={`Swap ${exercises.find((e) => e.id === x.exerciseId)?.name} in routine`}
                        onClick={() => setPicker(i)}
                      >
                        <Repeat2 size={15} />
                        Swap
                      </button>
                      {i > 0 && (
                        <button
                          className="icon-btn"
                          type="button"
                          aria-label="Move exercise up"
                          onClick={() => move(i, -1)}
                        >
                          <ChevronUp size={16} />
                        </button>
                      )}
                      {i < r.exercises.length - 1 && (
                        <button
                          className="icon-btn"
                          type="button"
                          aria-label="Move exercise down"
                          onClick={() => move(i, 1)}
                        >
                          <ChevronDown size={16} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label="Remove exercise"
                        onClick={() =>
                          setR({
                            ...r,
                            exercises: r.exercises.filter((_, j) => j !== i),
                          })
                        }
                      >
                        <X size={16} />
                      </button>
                    </div>
                  </div>
                  <div
                    className="routine-target-fields"
                    id={`${formId}-${x.exerciseId}-targets`}
                    hidden={expanded !== x.exerciseId}
                  >
                    <label>
                      Session priority
                      <select
                        aria-label={`Priority for ${exercises.find((e) => e.id === x.exerciseId)?.name}`}
                        value={x.priority ?? "auto"}
                        onChange={(event) =>
                          change(
                            i,
                            "priority",
                            event.target.value === "auto"
                              ? undefined
                              : event.target.value,
                          )
                        }
                      >
                        <option value="auto">
                          Suggested (
                          {exercisePriority(
                            {},
                            exercises.find((e) => e.id === x.exerciseId),
                            i,
                          )}
                          )
                        </option>
                        <option value="essential">Essential</option>
                        <option value="optional">Optional</option>
                      </select>
                    </label>
                    {exercises.find((e) => e.id === x.exerciseId)?.tracking ===
                      "cardio" || !!x.duration ? (
                      <div className="exercise-config cardio-routine-config">
                        <label>
                          {exercises.find((e) => e.id === x.exerciseId)
                            ?.tracking === "cardio"
                            ? "Intervals"
                            : "Holds"}
                          <input
                            type="number"
                            min={1}
                            max={12}
                            required
                            value={x.sets}
                            onChange={(e) => change(i, "sets", +e.target.value)}
                          />
                        </label>
                        <label>
                          {exercises.find((e) => e.id === x.exerciseId)
                            ?.tracking === "cardio"
                            ? "Target minutes per interval"
                            : "Target seconds per hold"}
                          <input
                            type="number"
                            min={1}
                            max={1440}
                            required
                            value={
                              (x.duration ?? 1200) /
                              (exercises.find((e) => e.id === x.exerciseId)
                                ?.tracking === "cardio"
                                ? 60
                                : 1)
                            }
                            onChange={(e) =>
                              change(
                                i,
                                "duration",
                                +e.target.value *
                                  (exercises.find((e) => e.id === x.exerciseId)
                                    ?.tracking === "cardio"
                                    ? 60
                                    : 1),
                              )
                            }
                          />
                        </label>
                      </div>
                    ) : (
                      <>
                        {" "}
                        <div className="exercise-config">
                          <label>
                            Sets
                            <input
                              type="number"
                              min={1}
                              max={12}
                              required
                              value={x.sets}
                              onChange={(e) =>
                                change(i, "sets", +e.target.value)
                              }
                            />
                          </label>
                          <label>
                            Min reps
                            <input
                              type="number"
                              min={1}
                              max={100}
                              required
                              value={x.repMin}
                              onChange={(e) =>
                                change(i, "repMin", +e.target.value)
                              }
                            />
                          </label>
                          <label>
                            Max reps
                            <input
                              type="number"
                              min={1}
                              max={100}
                              required
                              value={x.repMax}
                              onChange={(e) =>
                                change(i, "repMax", +e.target.value)
                              }
                            />
                          </label>
                        </div>
                      </>
                    )}
                    <details className="routine-exercise-notes">
                      <summary>Notes</summary>
                      <input
                        aria-label="Exercise notes"
                        placeholder="Cues, setup, or a reminder for next time…"
                        maxLength={1000}
                        value={x.notes}
                        onChange={(e) => change(i, "notes", e.target.value)}
                      />
                    </details>
                  </div>
                </div>
              ))}
            </div>
            {r.exercises.length > 3 && (
              <button
                type="button"
                className="btn dashed full"
                aria-label="Add another exercise"
                onClick={() => setPicker("add")}
              >
                <Plus size={17} />
                Add exercise
              </button>
            )}
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
          </form>
        </Modal>
      )}
      {picker !== null && (
        <ExercisePicker
          exercises={exercises}
          recentIds={recentIds}
          title={
            typeof picker === "number" ? "Swap routine exercise" : undefined
          }
          subtitle={
            typeof picker === "number"
              ? "Keep this slot's set, rep and rest targets. Choose a different movement."
              : undefined
          }
          initialMuscle={
            typeof picker === "number"
              ? exercises.find((e) => e.id === r.exercises[picker].exerciseId)
                  ?.muscle
              : undefined
          }
          excludeIds={r.exercises.map((e) => e.exerciseId)}
          onClose={() => setPicker(null)}
          onCreate={(exercise) => {
            onCreateExercise(exercise);
            selectExercise(exercise.id);
          }}
          createLabel="Create & use"
          onSelect={selectExercise}
        />
      )}
    </>
  );
}
export function CustomExercise({
  onSave,
  onClose,
  initialName = "",
  initialMuscle = "Chest",
  submitLabel = "Create exercise",
}: {
  onSave: (e: Exercise) => void;
  onClose: () => void;
  initialName?: string;
  initialMuscle?: Exercise["muscle"];
  submitLabel?: string;
}) {
  const [error, setError] = useState("");
  const [tracking, setTracking] = useState<"strength" | "cardio">(
    initialMuscle === "Cardio" ? "cardio" : "strength",
  );
  return (
    <Modal
      title="Create a custom exercise"

      onClose={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          try {
            onSave({
              id: uid(),
              name: String(f.get("name")).trim(),
              muscle:
                tracking === "cardio"
                  ? "Cardio"
                  : (f.get("muscle") as Exercise["muscle"]),
              tracking,
              equipment: f.get("equipment") as Exercise["equipment"],
              instructions: String(f.get("instructions")),
              custom: true,
            });
          } catch (error) {
            setError(
              error instanceof Error
                ? error.message
                : "Unable to create exercise.",
            );
          }
        }}
      >
        <label>
          Exercise name
          <input
            name="name"
            autoFocus
            defaultValue={initialName}
            required
            maxLength={100}
            placeholder="e.g. Landmine press"
          />
        </label>
        <label>
          Tracking type
          <select
            aria-label="Tracking type"
            value={tracking}
            onChange={(e) =>
              setTracking(e.target.value as "strength" | "cardio")
            }
          >
            <option value="strength">Strength · weight & reps</option>
            <option value="cardio">Cardio · time & distance</option>
          </select>
        </label>
        <div className="form-grid">
          {tracking === "strength" && (
            <label>
              Primary muscle
              <select name="muscle" defaultValue={initialMuscle}>
                {muscleGroups
                  .filter((x) => x !== "Cardio")
                  .map((x) => (
                    <option key={x}>{x}</option>
                  ))}
              </select>
            </label>
          )}
          <label>
            Equipment
            <select name="equipment">
              {equipmentTypes.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        </div>
        <label>
          Movement notes
          <textarea
            name="instructions"
            maxLength={3000}
            placeholder="Setup, form cues, and useful reminders…"
          />
        </label>
        <p className="fineprint">
          {tracking === "cardio"
            ? "Cardio logs minutes and optional distance, separately from lifting volume."
            : "Dumbbell weights are per hand, not the pair combined. Barbells include the bar and plates; machines use their displayed load or total plates added. Bodyweight movements log added load only."}
        </p>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="modal-actions">
          <button className="btn primary">
            <Plus size={16} />
            {submitLabel}
          </button>
        </div>
      </form>
    </Modal>
  );
}
