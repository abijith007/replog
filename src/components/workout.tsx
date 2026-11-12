"use client";
import { InjuryEditor } from "./injury-note";
import { useWorkoutUndo } from "./use-workout-undo";
import { isTimedHold } from "@/lib/exercise-tracking";
import ExerciseVisual from "./exercise-visual";
import { recentExerciseIds } from "@/lib/recent-exercises";
import LastSessionPreview from "./last-session-preview";
import ExerciseIncrement from "./exercise-increment";
import MachineSetupEditor, { MachineSetupSummary } from "./machine-setup";
import { savedMachineSetup, supportsMachineSetup } from "@/lib/machine-setups";
import { unfinishedSets, type UnfinishedSet } from "@/lib/unfinished-sets";
import { lastExerciseSession } from "@/lib/last-session";
import { latestExerciseWasLimited } from "@/lib/workout-context";
import {
  pickerIncrement,
  progressionIncrement,
} from "@/lib/exercise-preferences";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronUp,
  ChevronDown,
  Clock3,
  Dumbbell,
  Plus,
  Trash2,
  X,
  TrendingUp,
  Repeat2,
  Link2,
  SlidersHorizontal,
  Activity,
  Calculator,
  Focus,
  MoreHorizontal,
  HeartPulse,
} from "lucide-react";
import type {
  AppState,
  Draft,
  Exercise,
  SetEntry,
  ManualDraft,
} from "@/lib/model";
import { uid } from "@/lib/model";
import { progression, createWorkoutExercise } from "@/lib/training";
import { sessionTarget, swapWorkoutExercise } from "@/lib/flexible-routines";
import {
  getSessionUnit,
  setSessionUnit,
  toDisplay,
  toKg,
  unitLabel,
  toDisplayDistance,
  toKmDistance,
} from "@/lib/units";
import { manualExercise, swapManualExercise } from "@/lib/manual-workouts";
import { correctWorkoutExercise } from "@/lib/workout-history";
import { localDate } from "@/lib/training";
import { ExercisePicker } from "./editors";
import { Empty, Modal, num } from "./ui";
import NumberField from "./number-field";
import WorkoutNumber from "./workout-number";
import {
  recentExerciseWeights,
  latestEnteredWeight,
} from "@/lib/workout-pickers";
import {
  exerciseLoadConvention,
  isBodyweightExercise,
} from "@/lib/exercise-load";
import EquipmentOptions from "./equipment-options";
import PlateCalculator from "./plate-calculator";
import ProgressionTargets from "./progression-targets";
import { programExercise } from "@/lib/programs";
import { GymSwitcher } from "./gym-profiles";
import { nextWorkoutExercise } from "@/lib/training-upgrades";
import {
  exerciseSuggestions,
  commitEnteredSet,
  linkSuperset,
  unlinkSuperset,
  resetEntry,
  readyWorkoutDraft,
  availableEquipment,
} from "@/lib/session-tools";
const time = (n: number) =>
  `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, "0")}`;

export default function WorkoutLogger({
  state: s,
  exercises,
  onChange: onDraftChange,
  onFinish,
  onCancel,
  onExit,
  manual = false,
  editing = false,
  metadata,
  saveStatus,
  onCreateExercise,
  onPreferences,
}: {
  state: AppState;
  exercises: Exercise[];
  onChange: (d: Draft) => void;
  onFinish: () => void | string;
  onCancel: () => void;
  onExit: () => void;
  manual?: boolean;
  editing?: boolean;
  metadata?: ReactNode;
  saveStatus?: ReactNode;
  onPreferences: (patch: Partial<AppState["settings"]>) => void;
  onCreateExercise: (exercise: Exercise, slot: "add" | number) => void;
}) {
  const source = s.draft!,
    unit = getSessionUnit(source, s.settings);
  const d = useMemo(
    () =>
      source.exercises.some((e) => e.unit !== undefined)
        ? setSessionUnit(source, unit)
        : source,
    [source, unit],
  );
  const root = useRef<HTMLDivElement>(null);
  const {
    change: onChange,
    undo,
    available: undoAction,
  } = useWorkoutUndo(d, onDraftChange);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [focusedExercise, setFocusedExercise] = useState<string | null>(null);
  const pointerButtonExercise = useRef<string | null>(null);
  useEffect(() => {
    const ready = manual ? d : readyWorkoutDraft(d);
    if (
      source !== d ||
      (!manual && (d.restEndsAt || d.pausedRest)) ||
      ready.exercises.some((e, i) =>
        e.sets.some((row, j) => row.done !== d.exercises[i].sets[j].done),
      )
    )
      onDraftChange(ready);
  }, [source, d, manual, onDraftChange]);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [injuryOpen, setInjuryOpen] = useState(false);
  const [incrementFor, setIncrementFor] = useState<string | null>(null);
  const [setupFor, setSetupFor] = useState<string | null>(null);
  const [finishIssues, setFinishIssues] = useState<UnfinishedSet[] | null>(
    null,
  );
  const [plateFor, setPlateFor] = useState<string | null>(null);
  const [targetFor, setTargetFor] = useState<string | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [lineupOpen, setLineupOpen] = useState(false);
  const [exerciseMenu, setExerciseMenu] = useState<string | null>(null);
  const [notesFor, setNotesFor] = useState<string | null>(null);
  const suggestionsPanelId = useId();
  const [suggestionsFor, setSuggestionsFor] = useState<string | null>(null);
  const suggestionsOpen = suggestionsFor === d.id;
  const [removedSet, setRemovedSet] = useState<{
    exerciseId: string;
    row: SetEntry;
    index: number;
  } | null>(null);
  const [removedExercise, setRemovedExercise] = useState<{
    exercise: Draft["exercises"][number];
    index: number;
  } | null>(null);
  const [phoneFocus, setPhoneFocus] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 760px)");
    const refresh = () => setPhoneFocus(query.matches);
    refresh();
    query.addEventListener("change", refresh);
    return () => query.removeEventListener("change", refresh);
  }, []);
  const focusMode = !manual && (s.settings.focusMode ?? phoneFocus);
  function removeSet(exerciseIndex: number, index: number) {
    const exercise = d.exercises[exerciseIndex];
    if (exercise.sets.length <= 1) return;
    setRemovedSet({
      exerciseId: exercise.exerciseId,
      row: exercise.sets[index],
      index,
    });
    setRemovedExercise(null);
    onDraftChange({
      ...d,
      exercises: d.exercises.map((entry, i) =>
        i === exerciseIndex
          ? { ...entry, sets: entry.sets.filter((_, j) => j !== index) }
          : entry,
      ),
    });
  }
  const nextExercise = nextWorkoutExercise(d);
  const activeId =
    focusedId && d.exercises.some((e) => e.exerciseId === focusedId)
      ? focusedId
      : (nextExercise?.exerciseId ?? d.exercises[0]?.exerciseId);
  const activeIndex = d.exercises.findIndex(
    (entry) => entry.exerciseId === activeId,
  );
  const menuIndex = d.exercises.findIndex(
    (entry) => entry.exerciseId === exerciseMenu,
  );
  const menuEntry = d.exercises[menuIndex];
  const menuDefinition = exercises.find(
    (exercise) => exercise.id === exerciseMenu,
  );
  function chooseExercise(id: string, keyboard = false) {
    const entry = d.exercises.find((item) => item.exerciseId === id);
    if (!entry) return;
    setFocusedId(id);
    setLineupOpen(false);
    setFocusedExercise(null);
    setExpanded((previous) => {
      const next = { ...previous };
      if (entry.sets.every((row) => row.done)) next[id] = true;
      else delete next[id];
      return next;
    });
    requestAnimationFrame(() => {
      const card = document.getElementById(`movement-${id}`);
      if (!card) return;
      const top =
        (root.current
          ?.querySelector(".workout-sticky-controls")
          ?.getBoundingClientRect().bottom ?? 0) + 8;
      const bounds = card.getBoundingClientRect();
      if (bounds.top < top || bounds.top > window.innerHeight - 160)
        window.scrollBy({ top: bounds.top - top, behavior: "instant" });
      if (keyboard)
        card
          .querySelector<HTMLButtonElement>(".exercise-accordion-toggle")
          ?.focus({ preventScroll: true });
    });
  }
  useEffect(() => {
    if (!notesFor) return;
    const tools = document.getElementById(
      `exercise-tools-${notesFor}`,
    ) as HTMLDetailsElement | null;
    if (tools) {
      tools.open = true;
      tools.scrollIntoView({ block: "center", behavior: "instant" });
      setNotesFor(null);
    }
  }, [notesFor, expanded]);
  function removeExercise(index: number) {
    const exercise = d.exercises[index];
    if (!exercise) return;
    setRemovedExercise({ exercise, index });
    setRemovedSet(null);
    onDraftChange({
      ...d,
      dismissedSuggestions: [
        ...new Set([...(d.dismissedSuggestions ?? []), exercise.exerciseId]),
      ],
      exercises: d.exercises.filter((_, i) => i !== index),
    });
  }
  const removedSetOwner =
    removedSet &&
    d.exercises.find((e) => e.exerciseId === removedSet.exerciseId);
  const canRestoreSet =
    removedSet &&
    removedSetOwner &&
    removedSetOwner.sets.length < 20 &&
    !removedSetOwner.sets.some((row) => row.id === removedSet.row.id);
  const canRestoreExercise =
    removedExercise &&
    d.exercises.length < 40 &&
    !d.exercises.some(
      (e) => e.exerciseId === removedExercise.exercise.exerciseId,
    );
  function undoRemoval() {
    if (canRestoreSet && removedSet && removedSetOwner) {
      const sets = [...removedSetOwner.sets];
      sets.splice(Math.min(removedSet.index, sets.length), 0, removedSet.row);
      onDraftChange({
        ...d,
        exercises: d.exercises.map((e) =>
          e.exerciseId === removedSet.exerciseId ? { ...e, sets } : e,
        ),
      });
      setRemovedSet(null);
    } else if (canRestoreExercise && removedExercise) {
      const list = [...d.exercises];
      list.splice(
        Math.min(removedExercise.index, list.length),
        0,
        removedExercise.exercise,
      );
      onDraftChange({
        ...d,
        exercises: list,
        dismissedSuggestions: d.dismissedSuggestions?.filter(
          (id) => id !== removedExercise.exercise.exerciseId,
        ),
      });
      setRemovedExercise(null);
    }
  }
  const distanceUnit = s.settings.distanceUnit ?? "km";
  const [equipmentOpen, setEquipmentOpen] = useState(false);
  const [supersetFor, setSupersetFor] = useState<string | null>(null);
  const [partner, setPartner] = useState("");
  const suggestions = exerciseSuggestions(
    s,
    d,
    manual
      ? new Date((d as ManualDraft).performedOn + "T23:59:59")
      : new Date(),
  );
  const supersetGroups = [
    ...new Set(
      d.exercises.flatMap((e) =>
        e.supersetId &&
        d.exercises.filter((x) => x.supersetId === e.supersetId).length > 1
          ? [e.supersetId]
          : [],
      ),
    ),
  ];
  function enter(
    i: number,
    j: number,
    field: "weight" | "reps" | "duration",
    value: number | null,
  ) {
    const exercise = d.exercises[i],
      row = exercise.sets[j];
    if (focusMode) setFocusedId(exercise.exerciseId);
    const valid =
      value !== null &&
      Number.isFinite(value) &&
      value >= 0 &&
      (field !== "reps" || (Number.isInteger(value) && value > 0));
    const acceptBodyweight =
      field === "reps" &&
      valid &&
      row.weight === 0 &&
      isBodyweightExercise(exercises.find((e) => e.id === exercise.exerciseId));
    const next = {
      ...d,
      exercises: d.exercises.map((e, k) =>
        k === i
          ? {
              ...e,
              sets: e.sets.map((r, n) =>
                n === j
                  ? {
                      ...r,
                      entered: {
                        ...(r.entered ?? {
                          weight: r.done || r.weight > 0,
                          reps: r.done || r.reps > 0,
                          duration: r.done || (r.duration ?? 0) > 0,
                        }),
                        ...(acceptBodyweight ? { weight: true } : {}),
                      },
                      [field]: value ?? 0,
                      ...(isTimedHold(e) && field === "duration"
                        ? { weight: 0, reps: value && value > 0 ? 1 : 0 }
                        : {}),
                    }
                  : r,
              ),
            }
          : e,
      ),
    };
    onChange(
      commitEnteredSet(next, exercise.exerciseId, row.id, field, valid, true),
      `${field === "weight" ? "Weight" : field === "reps" ? "Reps" : "Time"} edited`,
      `${exercise.exerciseId}:${row.id}:${field}`,
    );
    setError("");
  }
  const freshExercise = (
    id: string,
    target?: Draft["exercises"][number]["target"],
  ) => {
    const e = createWorkoutExercise(s, id, target);
    return d.programContext ? programExercise(e, d.programContext, unit) : e;
  };
  function addSuggested(id: string) {
    if (d.exercises.length >= 40) return;
    const suggested = suggestions.find((x) => x.exercise.id === id);
    onChange({
      ...d,
      exercises: [
        ...d.exercises,
        manual
          ? manualExercise(s, id, (d as ManualDraft).performedOn)
          : freshExercise(id, suggested?.target),
      ],
    });
    setSuggestionsFor(null);
    requestAnimationFrame(() =>
      document.getElementById(`movement-${id}`)?.scrollIntoView({
        block: "start",
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      }),
    );
  }

  const [now, setNow] = useState(Date.now()),
    [picker, setPicker] = useState<"add" | number | null>(null),
    [remove, setRemove] = useState<number | null>(null),
    [error, setError] = useState("");
  useEffect(() => {
    if (manual) return;
    const i = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(i);
  }, [manual]);
  const allSets = d.exercises.flatMap((x) => x.sets),
    completed = allSets.filter((x) => manual || x.done).length;
  const workingVolume = allSets
    .filter((x) => (manual || x.done) && x.kind !== "warmup")
    .reduce((n, x) => n + x.weight * x.reps, 0);
  const cardioSeconds = d.exercises
    .filter((e) => e.tracking === "cardio")
    .flatMap((e) => e.sets)
    .filter((row) => manual || row.done)
    .reduce((n, row) => n + (row.duration ?? 0), 0);
  const cardioOnly =
    d.exercises.length > 0 && d.exercises.every((e) => e.tracking === "cardio");
  function set(i: number, j: number, key: keyof SetEntry, value: unknown) {
    onChange({
      ...d,
      exercises: d.exercises.map((e, index) =>
        index === i
          ? {
              ...e,
              sets: e.sets.map((s, k) =>
                j === k ? { ...s, [key]: value } : s,
              ),
            }
          : e,
      ),
    });
  }
  function validInputs(container: Element | null) {
    const invalid = Array.from(container?.querySelectorAll("input") ?? []).find(
      (input) => !input.checkValidity(),
    );
    if (invalid) {
      invalid.reportValidity();
      setError("Check the highlighted set before continuing.");
      return false;
    }
    return true;
  }
  function finish() {
    attemptFinish();
  }
  function attemptFinish(omitIncomplete = false) {
    const ready = manual ? d : readyWorkoutDraft(d);
    if (!manual && !omitIncomplete) {
      const issues = unfinishedSets(d);
      for (const row of Array.from(
        root.current?.querySelectorAll<HTMLElement>(
          ".set-row, .cardio-interval",
        ) ?? [],
      )) {
        const invalid = Array.from(
          row.querySelectorAll<HTMLInputElement>("input"),
        ).some(
          (input) =>
            input.validity.badInput ||
            (!input.validity.valid && input.value !== ""),
        );
        if (
          !invalid ||
          !row.dataset.setId ||
          issues.some((issue) => issue.setId === row.dataset.setId)
        )
          continue;
        const entry = d.exercises.find(
          (e) => e.exerciseId === row.dataset.exerciseId,
        );
        const index =
          entry?.sets.findIndex((set) => set.id === row.dataset.setId) ?? -1;
        if (
          entry &&
          index >= 0 &&
          !ready.exercises.find((e) => e.exerciseId === entry.exerciseId)?.sets[
            index
          ].done
        )
          issues.push({
            exerciseId: entry.exerciseId,
            setId: row.dataset.setId,
            index,
            missing: "value",
          });
      }
      if (issues.length) {
        setFinishIssues(issues);
        return;
      }
    }
    if (
      !ready.exercises.some((e) => e.sets.some((row) => manual || row.done))
    ) {
      setError(
        manual
          ? "Add at least one exercise and set to save your workout."
          : "Enter weight and reps for a set, or a duration for cardio, then finish your workout.",
      );
      return;
    }
    for (const row of Array.from(
      root.current?.querySelectorAll(
        manual
          ? ".set-row, .cardio-interval"
          : ".set-row.complete, .cardio-interval.complete",
      ) ?? [],
    ))
      if (!validInputs(row)) return;
    setError("");
    setFinishIssues(null);
    if (!manual) onDraftChange(ready);
    const result = onFinish();
    if (typeof result === "string") setError(result);
  }
  const updateExercise = (i: number, patch: Partial<Draft["exercises"][0]>) =>
    onChange({
      ...d,
      exercises: d.exercises.map((e, j) => (i === j ? { ...e, ...patch } : e)),
    });
  const undoControl = (undoAction || canRestoreSet || canRestoreExercise) && (
    <div className="logger-undo" role="status">
      <span>
        {undoAction?.label ??
          (canRestoreSet ? "Set removed" : "Exercise removed")}
      </span>
      {undoAction && (manual || (!canRestoreSet && !canRestoreExercise)) && (
        <button
          className="text-btn"
          aria-label={undoAction.group === "swap" ? "Undo swap" : "Undo edit"}
          onClick={undo}
        >
          {manual
            ? undoAction.group === "swap"
              ? "Undo swap"
              : "Undo edit"
            : "Undo"}
        </button>
      )}
      {(canRestoreSet || canRestoreExercise) && (
        <button
          className="text-btn"
          aria-label="Undo removal"
          onClick={undoRemoval}
        >
          {manual ? "Undo removal" : "Undo"}
        </button>
      )}
    </div>
  );
  const activeEntry = d.exercises[activeIndex];
  const inlineWeightUnit = Boolean(
    focusMode &&
    activeEntry &&
    activeEntry.tracking !== "cardio" &&
    !isTimedHold(activeEntry),
  );
  const weightUnitControl = (
    <label className="workout-unit-control">
      <span className="sr-only">Workout weight unit</span>
      <select
        aria-label="Workout weight unit"
        value={unit}
        onChange={(event) =>
          onChange(setSessionUnit(d, event.target.value as "kg" | "lb"))
        }
      >
        <option value="kg">kg</option>
        <option value="lb">lbs</option>
      </select>
    </label>
  );
  return (
    <div
      className={
        "workout-page " +
        (manual ? "manual-entry-mode" : "") +
        (focusMode ? " focus-mode" : "")
      }
      ref={root}
    >
      <div className="workout-sticky-controls">
        <div
          className={`intro-row workout-sticky-header${manual ? "" : " live-workout-header"}`}
        >
          {manual ? (
            <>
              <div>
                <span className="eyebrow">
                  {editing ? "EDIT SAVED WORKOUT" : "LOG A COMPLETED WORKOUT"}
                </span>
                <input
                  className="workout-title"
                  value={d.name}
                  maxLength={100}
                  aria-label="Workout name"
                  onChange={(e) => onChange({ ...d, name: e.target.value })}
                />
                <p>
                  {saveStatus ??
                    "Enter the weights and reps you performed. Save when ready."}
                </p>
              </div>
              <button className="btn primary" onClick={finish}>
                <Check size={18} />
                {editing ? "Save changes" : "Save workout"}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="icon-btn live-workout-exit"
                aria-label="Save and leave workout"
                onClick={onExit}
              >
                <ArrowLeft size={18} />
              </button>
              <h1 className="eyebrow live-workout-label">
                <span className="live-dot" />
                Workout in progress
              </h1>
              <span className="live-workout-save">{saveStatus}</span>
              {!focusMode && weightUnitControl}
              <button
                className="icon-btn logger-controls-more"
                aria-label="Workout controls"
                onClick={() => setControlsOpen(true)}
              >
                <MoreHorizontal size={20} />
              </button>
            </>
          )}
        </div>
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        {manual && undoControl}
        {manual && (
          <div className="workout-toolbar">
            {weightUnitControl}
            <div className="workout-toolbar-actions">
              <button
                className="btn secondary add-exercise-top"
                disabled={d.exercises.length >= 40}
                onClick={() => setPicker("add")}
              >
                <Plus size={16} /> Add exercise
              </button>
              <button
                className="icon-btn logger-controls-more"
                aria-label="Workout controls"
                onClick={() => setControlsOpen(true)}
              >
                <SlidersHorizontal size={20} />
              </button>
            </div>
          </div>
        )}
        {!manual && (
          <div
            className="session-progress"
            role="progressbar"
            aria-label="Workout sets completed"
            aria-valuemin={0}
            aria-valuemax={Math.max(1, allSets.length)}
            aria-valuenow={completed}
          >
            <span
              style={{
                width: `${allSets.length ? (completed / allSets.length) * 100 : 0}%`,
              }}
            />
          </div>
        )}
      </div>
      {controlsOpen && (
        <Modal title="Workout controls" onClose={() => setControlsOpen(false)}>
          <div className="logger-controls-content">
            {focusMode && !inlineWeightUnit && weightUnitControl}
            {!manual && (
              <button
                className="btn secondary"
                onClick={() => {
                  setControlsOpen(false);
                  setInjuryOpen(true);
                }}
              >
                <HeartPulse size={17} />
                {d.injury ? "Edit pain note" : "Log injury or pain"}
              </button>
            )}
            {!manual && (
              <label>
                Workout name
                <input
                  aria-label="Workout name"
                  value={d.name}
                  maxLength={100}
                  onChange={(event) =>
                    onChange({ ...d, name: event.target.value })
                  }
                />
              </label>
            )}
            <label>
              Session notes
              <textarea
                aria-label="Session notes"
                value={d.notes}
                maxLength={3000}
                placeholder="Add a note for this session…"
                onChange={(e) => onChange({ ...d, notes: e.target.value })}
              />
            </label>
            <GymSwitcher
              settings={s.settings}
              gyms={s.gyms}
              onChange={(patch) => {
                onPreferences(patch);
                if (patch.activeGymId)
                  onChange({ ...d, gymId: patch.activeGymId });
              }}
            />
            {!manual && (
              <button
                className="btn secondary"
                aria-pressed={focusMode}
                onClick={() => {
                  onPreferences({ focusMode: !focusMode });
                  setFocusedId(null);
                  setControlsOpen(false);
                }}
              >
                <Focus size={17} />
                {focusMode ? "Show all exercises" : "Focus on one exercise"}
              </button>
            )}
            <button
              className="btn secondary"
              onClick={() => {
                setControlsOpen(false);
                onExit();
              }}
            >
              <ArrowLeft size={16} />
              Save &amp; close
            </button>
            <button
              className="btn secondary danger-text"
              onClick={() => {
                setControlsOpen(false);
                onCancel();
              }}
            >
              <Trash2 size={16} />
              {editing
                ? "Discard workout edits"
                : manual
                  ? "Discard workout entry"
                  : "Discard workout"}
            </button>
          </div>
        </Modal>
      )}
      {menuEntry && menuDefinition && (
        <Modal
          title={`${menuDefinition.name} options`}
          className="exercise-options-modal"
          onClose={() => setExerciseMenu(null)}
        >
          <div className="exercise-options-list">
            <button
              type="button"
              className="btn secondary"
              aria-label={`Swap ${menuDefinition.name}`}
              onClick={() => {
                setExerciseMenu(null);
                setPicker(menuIndex);
              }}
            >
              <Repeat2 size={16} />
              Swap exercise
            </button>
            <button
              type="button"
              className="btn secondary"
              onClick={() => {
                chooseExercise(menuEntry.exerciseId);
                setExerciseMenu(null);
                setNotesFor(menuEntry.exerciseId);
              }}
            >
              <SlidersHorizontal size={16} />
              Notes, cues & tools
            </button>
            <button
              type="button"
              className="btn secondary"
              aria-label={`Move ${menuDefinition.name} up`}
              disabled={menuIndex === 0}
              onClick={() => {
                const list = [...d.exercises];
                [list[menuIndex - 1], list[menuIndex]] = [
                  list[menuIndex],
                  list[menuIndex - 1],
                ];
                onChange({ ...d, exercises: list });
                setExerciseMenu(null);
              }}
            >
              <ChevronUp size={16} />
              Move earlier
            </button>
            <button
              type="button"
              className="btn secondary"
              aria-label={`Move ${menuDefinition.name} down`}
              disabled={menuIndex === d.exercises.length - 1}
              onClick={() => {
                const list = [...d.exercises];
                [list[menuIndex + 1], list[menuIndex]] = [
                  list[menuIndex],
                  list[menuIndex + 1],
                ];
                onChange({ ...d, exercises: list });
                setExerciseMenu(null);
              }}
            >
              <ChevronDown size={16} />
              Move later
            </button>
            {menuEntry.tracking === "cardio" && (
              <div
                className="unit-switch compact"
                role="group"
                aria-label={`${menuDefinition.name} distance unit`}
              >
                {(["km", "mi"] as const).map((value) => (
                  <button
                    key={value}
                    aria-pressed={distanceUnit === value}
                    className={distanceUnit === value ? "selected" : ""}
                    onClick={() => onPreferences({ distanceUnit: value })}
                  >
                    {value}
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              className="btn secondary danger-text"
              aria-label={`Remove ${menuDefinition.name}`}
              onClick={() => {
                setExerciseMenu(null);
                if (!manual && menuEntry.sets.some((row) => row.done))
                  setRemove(menuIndex);
                else removeExercise(menuIndex);
              }}
            >
              <Trash2 size={16} />
              Remove exercise
            </button>
          </div>
        </Modal>
      )}
      {metadata}
      {manual ? (
        <InjuryEditor
          value={d.injury}
          onChange={(injury) => onChange({ ...d, injury })}
        />
      ) : d.injury ? (
        <button
          className="live-injury-chip"
          onClick={() => setInjuryOpen(true)}
        >
          <HeartPulse size={14} /> Pain noted
          {d.injury.area ? ` · ${d.injury.area}` : ""}
          <ChevronDown size={14} />
        </button>
      ) : null}
      {injuryOpen && (
        <Modal
          title="Injury / pain"
          className="workout-injury-modal"
          onClose={() => setInjuryOpen(false)}
        >
          <InjuryEditor
            expanded
            value={d.injury}
            onChange={(injury) => onChange({ ...d, injury })}
          />
        </Modal>
      )}
      {focusMode && lineupOpen && (
        <Modal
          title="Workout exercises"
          className="workout-lineup-modal"
          onClose={() => setLineupOpen(false)}
        >
          <nav
            className="focus-exercise-picker focus-lineup"
            aria-label="Workout exercises"
          >
            <div className="focus-lineup-items" id="workout-exercise-lineup">
              {d.exercises.map((entry, index) => {
                const done = entry.sets.filter((row) => row.done).length;
                return (
                  <button
                    key={entry.exerciseId}
                    type="button"
                    aria-current={
                      entry.exerciseId === activeId ? "step" : undefined
                    }
                    aria-label={`Show ${exercises.find((x) => x.id === entry.exerciseId)?.name}: ${done} of ${entry.sets.length} sets complete`}
                    onClick={(event) =>
                      chooseExercise(entry.exerciseId, event.detail === 0)
                    }
                  >
                    <span className="lineup-position">
                      {done === entry.sets.length ? (
                        <Check size={14} />
                      ) : (
                        index + 1
                      )}
                    </span>
                    <span>
                      {exercises.find((x) => x.id === entry.exerciseId)?.name}
                    </span>
                    <small>
                      {done}/{entry.sets.length}
                    </small>
                  </button>
                );
              })}
            </div>
          </nav>
        </Modal>
      )}
      {d.programContext && (
        <div className="program-session-note">
          <strong>
            {d.programContext.name} · Week {d.programContext.week}
          </strong>
          <span>
            {d.programContext.label} · {d.programContext.loadPercent}% suggested
            load · {d.programContext.setsPercent}% working sets
          </span>
        </div>
      )}
      {!manual ? (
        <div
          className="workout-summary live-session-totals"
          aria-label="Session totals"
        >
          <span>
            <Clock3 size={14} aria-hidden="true" />
            <strong>
              {time(
                Math.max(0, (now - new Date(d.startedAt).getTime()) / 1000),
              )}
            </strong>
            <small>elapsed</small>
          </span>
          <span>
            <strong>
              {completed}
              <small> / {allSets.length}</small>
            </strong>
            <small>sets</small>
          </span>
          <span>
            <strong>
              {cardioOnly
                ? num(cardioSeconds / 60, 1)
                : num(toDisplay(workingVolume, unit))}
            </strong>
            <small>{cardioOnly ? "min cardio" : unitLabel(unit)}</small>
          </span>
        </div>
      ) : (
        <div className="workout-summary">
          {!manual && (
            <div>
              <Clock3 size={18} />
              <span>
                ELAPSED
                <strong>
                  {time(
                    Math.max(0, (now - new Date(d.startedAt).getTime()) / 1000),
                  )}
                </strong>
              </span>
            </div>
          )}
          <div>
            <Dumbbell size={18} />
            <span>
              {manual ? "ENTRIES TO LOG" : "ENTRIES DONE"}
              <strong>
                {completed}
                {!manual && <small> / {allSets.length}</small>}
              </strong>
            </span>
          </div>
          <div>
            <TrendingUp size={18} />
            <span>
              {cardioOnly ? "CARDIO TIME" : "VOLUME"}
              <strong>
                {cardioOnly
                  ? num(cardioSeconds / 60, 1)
                  : num(toDisplay(workingVolume, unit))}
                <small> {cardioOnly ? "min" : unitLabel(unit)}</small>
              </strong>
            </span>
          </div>
        </div>
      )}
      {!d.exercises.length && (
        <Empty
          title="Start with your first exercise"
          text={
            manual
              ? "Add the movements you performed, then enter your actual weights and reps. Every row will be logged."
              : "Pick a suggested movement below, or search your library. Enter a weight and reps to log a set."
          }
          action={
            <button className="btn primary" onClick={() => setPicker("add")}>
              <Plus size={17} />
              Choose an exercise
            </button>
          }
        />
      )}
      {d.exercises.map((e, i) => {
        const exercise = exercises.find((x) => x.id === e.exerciseId)!,
          cardio = e.tracking === "cardio",
          timed = isTimedHold(e),
          bodyweight = isBodyweightExercise(exercise),
          exerciseUnit = unit;
        const latestWeight = latestEnteredWeight(e);
        const anchorWeight =
          latestWeight === undefined
            ? undefined
            : toDisplay(latestWeight, exerciseUnit);
        const historyBefore = manual
          ? new Date(
              `${(d as ManualDraft).performedOn}T${(d as ManualDraft).finishedAt}:59`,
            ).getTime()
          : Date.parse(d.startedAt);
        const comparisonHistory = s.workouts.filter(
          (workout) =>
            workout.id !== d.id &&
            Date.parse(workout.completedAt) <= historyBefore &&
            workout.gymId === d.gymId,
        );
        const lastSession = lastExerciseSession(
          comparisonHistory,
          e.exerciseId,
          historyBefore,
          d.id,
        );
        const prev = lastSession?.sets ?? [],
          recentWeights = recentExerciseWeights(
            s.workouts,
            e.exerciseId,
            manual
              ? new Date((d as ManualDraft).performedOn + "T23:59:59").getTime()
              : Date.now(),
          ).map((weight) => toDisplay(weight, exerciseUnit)),
          doneSets = e.sets.filter((s) => s.done).length;
        const complete = e.sets.length > 0 && e.sets.every((row) => row.done);
        const collapsed =
          expanded[e.exerciseId] === false ||
          (complete &&
            expanded[e.exerciseId] !== true &&
            focusedExercise !== e.exerciseId);
        const target = sessionTarget(s, d, e);
        const advice =
          target && !cardio && !timed
            ? progression(
                comparisonHistory,
                { ...target, exerciseId: e.exerciseId, notes: e.notes },
                progressionIncrement(s, e.exerciseId),
              )
            : null;
        const targetPaused =
          Boolean(d.injury) ||
          latestExerciseWasLimited(comparisonHistory, e.exerciseId);
        const lighterSession = Boolean(
          d.programContext &&
          (d.programContext.loadPercent !== 100 ||
            d.programContext.setsPercent !== 100),
        );
        const firstWorkingSet = prev.find((row) => row.kind === "normal");
        const repAim =
          target &&
          firstWorkingSet &&
          firstWorkingSet.reps >= target.repMin &&
          firstWorkingSet.reps < target.repMax
            ? firstWorkingSet.reps + 1
            : null;
        const loadText = (weight: number) =>
          bodyweight && weight === 0
            ? "bodyweight"
            : `${bodyweight ? "+" : ""}${num(toDisplay(weight, exerciseUnit), 2)} ${unitLabel(exerciseUnit)}`;
        const nextSet = e.sets.findIndex((row) => !row.done);
        const exerciseOptions = (
          <button
            type="button"
            className="icon-btn exercise-options-trigger"
            aria-label={`${exercise.name} exercise options`}
            aria-haspopup="dialog"
            onClick={() => setExerciseMenu(e.exerciseId)}
          >
            <MoreHorizontal size={19} />
          </button>
        );
        return (
          <section
            className={
              "card workout-exercise " +
              (!manual && e.exerciseId === nextExercise?.exerciseId
                ? "current-exercise "
                : "") +
              (!manual && doneSets === e.sets.length
                ? "exercise-completed"
                : "")
            }
            key={e.exerciseId}
            hidden={focusMode && e.exerciseId !== activeId}
            id={`movement-${e.exerciseId}`}
            onFocusCapture={(event) => {
              if ((event.target as Element).matches("input, select, textarea"))
                setFocusedExercise(e.exerciseId);
            }}
            onBlurCapture={(event) => {
              if (pointerButtonExercise.current === e.exerciseId) return;
              if (
                !event.currentTarget.contains(
                  event.relatedTarget as Node | null,
                )
              )
                setFocusedExercise(null);
            }}
          >
            <div className="workout-exercise-head">
              {focusMode && (
                <button
                  type="button"
                  className="focus-step-button previous-step"
                  aria-label="Previous exercise"
                  disabled={activeIndex <= 0}
                  onClick={(event) =>
                    chooseExercise(
                      d.exercises[activeIndex - 1].exerciseId,
                      event.detail === 0,
                    )
                  }
                >
                  <ArrowLeft size={17} />
                  <span>Previous</span>
                </button>
              )}
              <span className="exercise-icon">
                {!manual && doneSets === e.sets.length ? (
                  <Check size={23} />
                ) : (
                  <ExerciseVisual exercise={exercise} size={30} />
                )}
              </span>
              <div className="exercise-title">
                {focusMode && (
                  <small className="exercise-position">
                    Exercise {i + 1} of {d.exercises.length}
                  </small>
                )}
                <h3>
                  <button
                    className="exercise-accordion-toggle"
                    aria-label={
                      focusMode
                        ? `Choose exercise: ${exercise.name}, ${i + 1} of ${d.exercises.length}`
                        : undefined
                    }
                    aria-haspopup={focusMode ? "dialog" : undefined}
                    aria-expanded={focusMode ? lineupOpen : !collapsed}
                    aria-controls={
                      focusMode
                        ? "workout-exercise-lineup"
                        : `exercise-body-${e.exerciseId}`
                    }
                    onClick={() => {
                      if (focusMode) {
                        setLineupOpen(true);
                        return;
                      }
                      setExpanded((previous) => ({
                        ...previous,
                        [e.exerciseId]:
                          previous[e.exerciseId] === undefined
                            ? complete
                            : !previous[e.exerciseId],
                      }));
                      setFocusedExercise(null);
                    }}
                  >
                    {exercise.name}
                    <ChevronDown size={18} />
                  </button>
                </h3>
                <p>
                  {exercise.muscle} ·{" "}
                  {timed
                    ? "Timed holds · seconds"
                    : cardio
                      ? "Time & optional distance"
                      : target
                        ? `${target.repMin}–${target.repMax} reps`
                        : exercise.equipment}
                  <span className="exercise-done-count">
                    {manual ? e.sets.length : `${doneSets}/${e.sets.length}`}{" "}
                    {e.sets.length === 1 ? "set" : "sets"}
                  </span>
                </p>
              </div>
              {focusMode ? (
                <button
                  type="button"
                  className="focus-step-button next-step"
                  aria-label="Next exercise"
                  disabled={activeIndex >= d.exercises.length - 1}
                  onClick={(event) =>
                    chooseExercise(
                      d.exercises[activeIndex + 1].exerciseId,
                      event.detail === 0,
                    )
                  }
                >
                  <ArrowRight size={17} />
                  <span>Next</span>
                </button>
              ) : (
                exerciseOptions
              )}
            </div>
            <div
              id={`exercise-body-${e.exerciseId}`}
              hidden={collapsed}
              onPointerDownCapture={(event) => {
                if ((event.target as Element).closest("button"))
                  pointerButtonExercise.current = e.exerciseId;
              }}
              onClick={() => {
                if (pointerButtonExercise.current === e.exerciseId) {
                  pointerButtonExercise.current = null;
                  setFocusedExercise(null);
                }
              }}
              onPointerCancelCapture={() => {
                pointerButtonExercise.current = null;
              }}
            >
              {!cardio &&
                !timed &&
                supportsMachineSetup(exercise) &&
                savedMachineSetup(s, e.exerciseId, d.gymId) && (
                  <MachineSetupSummary
                    state={s}
                    exercise={exercise}
                    unit={unit}
                    gymId={d.gymId}
                    onEdit={() => setSetupFor(e.exerciseId)}
                  />
                )}
              {!manual && !cardio && !timed && (
                <div
                  className="live-exercise-target"
                  data-kind={targetPaused ? "paused" : "target"}
                >
                  {targetPaused ? (
                    <HeartPulse size={14} />
                  ) : (
                    <TrendingUp size={14} />
                  )}
                  <span>
                    {targetPaused ? (
                      "Targets paused · pain noted"
                    ) : lighterSession ? (
                      "Lighter session · follow your planned loads"
                    ) : advice?.mode === "increase" ? (
                      <>
                        Next step:{" "}
                        <strong>
                          {loadText(advice.weight)} × {target?.repMin}
                        </strong>
                      </>
                    ) : repAim && firstWorkingSet ? (
                      <>
                        Aim for{" "}
                        <strong>
                          {repAim} reps at {loadText(firstWorkingSet.weight)}
                        </strong>
                      </>
                    ) : firstWorkingSet ? (
                      "Build on your last session with control"
                    ) : (
                      "Build your baseline · start with a comfortable load"
                    )}
                  </span>
                </div>
              )}
              {cardio || timed ? (
                <div
                  className={
                    "cardio-entry-table" + (timed ? " timed-hold-table" : "")
                  }
                >
                  <div className="cardio-entry-heading">
                    {focusMode && exerciseOptions}
                    <Activity size={16} />
                    <span>
                      {timed
                        ? "Enter the seconds held to log each set."
                        : "Time is required. Distance is optional."}
                    </span>
                  </div>
                  {timed && e.notes && (
                    <p className="timed-hold-guidance">{e.notes}</p>
                  )}
                  {e.sets.map((row, j) => (
                    <div
                      className={
                        "cardio-interval " +
                        (row.done && !manual ? "complete" : "")
                      }
                      key={row.id}
                      id={`entry-${row.id}`}
                      data-set-id={row.id}
                      data-exercise-id={e.exerciseId}
                    >
                      <span className="cardio-interval-label">
                        {timed ? "Hold" : "Interval"} {j + 1}
                      </span>
                      <div className="cardio-entry-fields">
                        <label>
                          {timed ? "Hold (seconds)" : "Time (minutes)"}
                          <NumberField
                            aria-label={
                              timed
                                ? `${exercise.name} hold ${j + 1} seconds`
                                : `${exercise.name} interval ${j + 1} minutes`
                            }
                            inputMode="decimal"
                            min={timed ? 1 : 0.01}
                            max={timed ? 86400 : 1440}
                            step="any"
                            required
                            value={
                              row.duration
                                ? row.duration / (timed ? 1 : 60)
                                : null
                            }
                            placeholder="0"
                            onValueChange={(value) =>
                              enter(
                                i,
                                j,
                                "duration",
                                value === null
                                  ? null
                                  : value * (timed ? 1 : 60),
                              )
                            }
                          />
                        </label>
                        {!timed && (
                          <label>
                            Distance ({distanceUnit})
                            <NumberField
                              key={distanceUnit}
                              aria-label={`${exercise.name} interval ${j + 1} distance`}
                              inputMode="decimal"
                              min={0}
                              max={toDisplayDistance(1000, distanceUnit)}
                              step="any"
                              value={
                                row.distance
                                  ? toDisplayDistance(
                                      row.distance,
                                      distanceUnit,
                                    )
                                  : null
                              }
                              placeholder="Optional"
                              onValueChange={(value) =>
                                set(
                                  i,
                                  j,
                                  "distance",
                                  value === null
                                    ? 0
                                    : toKmDistance(value, distanceUnit),
                                )
                              }
                            />
                          </label>
                        )}
                      </div>
                      <div className="cardio-interval-actions">
                        <button
                          className="icon-btn"
                          disabled={e.sets.length === 1}
                          aria-label={`Remove ${exercise.name} interval ${j + 1}`}
                          onClick={() => removeSet(i, j)}
                        >
                          <X size={16} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <>
                  {" "}
                  <div className="set-table">
                    <div className="set-table-head">
                      <span>SET</span>
                      <span>PREVIOUS</span>
                      <span className="set-weight-heading">
                        {bodyweight ? <small>ADDED</small> : null}
                        {focusMode && activeId === e.exerciseId
                          ? weightUnitControl
                          : unitLabel(exerciseUnit).toUpperCase()}
                        {exercise.equipment === "Dumbbell" ? (
                          <small>EACH</small>
                        ) : null}
                      </span>
                      <span>REPS</span>
                      <span className="set-actions-heading">
                        {focusMode && !collapsed ? exerciseOptions : null}
                      </span>
                    </div>
                    {e.sets.map((v, j) => (
                      <div
                        className={
                          "set-row " +
                          (!manual && v.done ? "complete" : "") +
                          (!manual && !v.done && j === nextSet
                            ? " next-set"
                            : "")
                        }
                        key={v.id}
                        id={`entry-${v.id}`}
                        data-set-id={v.id}
                        data-exercise-id={e.exerciseId}
                        aria-current={
                          !manual && !v.done && j === nextSet
                            ? "step"
                            : undefined
                        }
                      >
                        <select
                          className="set-type-select"
                          aria-label={`${exercise.name} set ${j + 1} type`}
                          value={v.kind}
                          onChange={(ev) => set(i, j, "kind", ev.target.value)}
                        >
                          <option value="normal">{j + 1}</option>
                          <option value="warmup">W</option>
                          <option value="drop">D</option>
                          <option value="failure">F</option>
                        </select>
                        <span
                          className={
                            "previous-set " + (!prev[j] ? "empty" : "")
                          }
                        >
                          {prev[j] ? (
                            <>
                              <span className="previous-set-caption">
                                Last:{" "}
                              </span>
                              {`${bodyweight && prev[j].weight === 0 ? "BW" : `${bodyweight ? "+" : ""}${num(toDisplay(prev[j].weight, exerciseUnit), 2)}`} × ${prev[j].reps}`}
                              {!manual &&
                                !targetPaused &&
                                v.done &&
                                v.kind === "normal" &&
                                prev[j].kind === "normal" &&
                                (v.weight === prev[j].weight &&
                                v.reps > prev[j].reps ? (
                                  <small className="set-improvement">
                                    +{v.reps - prev[j].reps}{" "}
                                    {v.reps - prev[j].reps === 1
                                      ? "rep"
                                      : "reps"}
                                  </small>
                                ) : v.weight > prev[j].weight &&
                                  v.reps >= prev[j].reps ? (
                                  <small className="set-improvement">
                                    +
                                    {num(
                                      toDisplay(
                                        v.weight - prev[j].weight,
                                        exerciseUnit,
                                      ),
                                      2,
                                    )}{" "}
                                    {unitLabel(exerciseUnit)}
                                  </small>
                                ) : null)}
                            </>
                          ) : (
                            "—"
                          )}
                        </span>
                        <WorkoutNumber
                          key={exerciseUnit}
                          label={`${exercise.name} set ${j + 1} ${bodyweight ? "added weight" : "weight"}`}
                          kind="weight"
                          bodyweight={bodyweight}
                          unit={exerciseUnit}
                          max={toDisplay(2000, exerciseUnit)}
                          value={
                            manual ||
                            v.done ||
                            v.entered?.weight ||
                            (!v.entered && v.weight > 0)
                              ? toDisplay(v.weight, exerciseUnit)
                              : null
                          }
                          suggestion={toDisplay(v.weight, exerciseUnit)}
                          history={recentWeights}
                          anchorWeight={anchorWeight}
                          increment={pickerIncrement(
                            s,
                            e.exerciseId,
                            exerciseUnit,
                          )}
                          onChange={(value) =>
                            enter(
                              i,
                              j,
                              "weight",
                              value === null ? null : toKg(value, exerciseUnit),
                            )
                          }
                        />
                        <WorkoutNumber
                          label={`${exercise.name} set ${j + 1} reps`}
                          kind="reps"
                          max={999}
                          value={
                            manual ||
                            v.done ||
                            v.entered?.reps ||
                            (!v.entered && v.weight > 0)
                              ? v.reps > 0
                                ? v.reps
                                : null
                              : null
                          }
                          suggestion={v.reps}
                          onChange={(value) => enter(i, j, "reps", value)}
                        />
                        <button
                          className="icon-btn delete-set"
                          disabled={e.sets.length === 1}
                          aria-label={`Remove ${exercise.name} set ${j + 1}`}
                          onClick={() => removeSet(i, j)}
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}
              <button
                className="add-set"
                disabled={e.sets.length >= 20}
                onClick={() =>
                  updateExercise(i, {
                    sets: [...e.sets, resetEntry(e.sets.at(-1)!)],
                  })
                }
              >
                <Plus size={14} />
                {timed ? "Add hold" : cardio ? "Add interval" : "Add set"}
              </button>
              <details
                className="exercise-cues"
                id={`exercise-tools-${e.exerciseId}`}
              >
                <summary>Notes, cues & tools</summary>
                <LastSessionPreview
                  exercise={exercise}
                  unit={exerciseUnit}
                  session={lastSession}
                />

                {!cardio && !timed && (
                  <>
                    <details className="load-convention">
                      <summary>
                        {bodyweight
                          ? "Added weight · 0 means bodyweight"
                          : exerciseLoadConvention(exercise)?.short}
                      </summary>
                      <p>{exerciseLoadConvention(exercise)?.hint}</p>
                    </details>
                  </>
                )}
                {!cardio && !timed && (
                  <div className="exercise-session-tools">
                    <button
                      className="text-btn"
                      onClick={() => setIncrementFor(e.exerciseId)}
                    >
                      Weight increments
                    </button>
                    {supportsMachineSetup(exercise) && (
                      <button
                        className="text-btn"
                        onClick={() => setSetupFor(e.exerciseId)}
                      >
                        Machine setup
                      </button>
                    )}
                    {!manual && (
                      <button
                        className="text-btn"
                        onClick={() => setTargetFor(e.exerciseId)}
                      >
                        <TrendingUp size={14} />
                        Review targets
                      </button>
                    )}
                    {exercise.equipment === "Barbell" && (
                      <button
                        className="text-btn"
                        onClick={() => setPlateFor(e.exerciseId)}
                      >
                        <Calculator size={14} />
                        Plates
                      </button>
                    )}
                    {e.supersetId && supersetGroups.includes(e.supersetId) && (
                      <span className="superset-badge">
                        {String.fromCharCode(
                          65 + supersetGroups.indexOf(e.supersetId),
                        )}
                        {d.exercises
                          .filter((x) => x.supersetId === e.supersetId)
                          .findIndex((x) => x.exerciseId === e.exerciseId) +
                          1}{" "}
                        · Superset
                      </span>
                    )}
                    <button
                      className="text-btn"
                      onClick={() => {
                        setSupersetFor(e.exerciseId);
                        setPartner(
                          d.exercises.find(
                            (x) =>
                              x.exerciseId !== e.exerciseId &&
                              x.tracking !== "cardio",
                          )?.exerciseId ?? "",
                        );
                      }}
                    >
                      <Link2 size={14} />
                      {e.supersetId && supersetGroups.includes(e.supersetId)
                        ? "Edit superset"
                        : "Superset with…"}
                    </button>
                  </div>
                )}

                <textarea
                  aria-label={`${exercise.name} form cues`}
                  value={e.notes}
                  placeholder="Your setup, tempo, or a reminder for next time…"
                  maxLength={3000}
                  onChange={(ev) =>
                    updateExercise(i, { notes: ev.target.value })
                  }
                />
                <p>{exercise.instructions}</p>
              </details>
            </div>
            {focusMode && (
              <div className="focused-exercise-footer">
                {complete && (
                  <div className="exercise-logged-note" role="status">
                    <Check size={15} />
                    <strong>
                      {e.sets.length}{" "}
                      {timed ? "holds" : cardio ? "intervals" : "sets"} logged
                    </strong>
                    <button
                      className="text-btn"
                      onClick={() => {
                        setExpanded((previous) => ({
                          ...previous,
                          [e.exerciseId]: collapsed,
                        }));
                        setFocusedExercise(null);
                      }}
                    >
                      {collapsed ? "Review sets" : "Collapse"}
                    </button>
                    {collapsed && exerciseOptions}
                  </div>
                )}
              </div>
            )}
          </section>
        );
      })}
      {d.routineId && (
        <section
          className="card session-suggestions"
          data-expanded={suggestionsOpen}
        >
          <button
            type="button"
            className="suggestions-toggle"
            aria-expanded={suggestionsOpen}
            aria-controls={suggestionsPanelId}
            onClick={() => setSuggestionsFor(suggestionsOpen ? null : d.id)}
          >
            <span>
              Exercise suggestions <small>{suggestions.length}</small>
            </span>
            <ChevronDown size={16} aria-hidden="true" />
          </button>
          <div id={suggestionsPanelId} hidden={!suggestionsOpen}>
            {suggestionsOpen && (
              <>
                <div className="suggestions-heading">
                  <h3 className="sr-only">Exercise suggestions</h3>
                  <button
                    className="icon-btn"
                    aria-label="Choose gym equipment"
                    onClick={() => setEquipmentOpen(true)}
                  >
                    <SlidersHorizontal size={18} />
                  </button>
                </div>
                <div className="suggestion-list">
                  {suggestions.map(({ exercise, reason }) => (
                    <article key={exercise.id}>
                      <span className="exercise-icon">
                        <ExerciseVisual exercise={exercise} size={28} />
                      </span>
                      <div>
                        <h4>{exercise.name}</h4>
                        <p>
                          {exercise.equipment} · {exercise.muscle}
                        </p>
                        <small>{reason}</small>
                      </div>
                      <button
                        className="btn secondary"
                        disabled={d.exercises.length >= 40}
                        aria-label={`Add suggested ${exercise.name}`}
                        onClick={() => addSuggested(exercise.id)}
                      >
                        <Plus size={16} />
                        <span>Add</span>
                      </button>
                      <button
                        className="icon-btn"
                        aria-label={`Dismiss suggestion ${exercise.name}`}
                        onClick={() =>
                          onChange({
                            ...d,
                            dismissedSuggestions: [
                              ...(d.dismissedSuggestions ?? []),
                              exercise.id,
                            ],
                          })
                        }
                      >
                        <X size={16} />
                      </button>
                    </article>
                  ))}
                </div>
                {!suggestions.length && (
                  <p className="suggestions-empty">
                    {availableEquipment(s).length
                      ? "No more suggestions."
                      : "Select gym equipment for suggestions."}
                  </p>
                )}
              </>
            )}
          </div>
        </section>
      )}
      {manual && (
        <div className="workout-end">
          <p>Remove unused rows before saving.</p>
          {completed > 0 && (
            <button className="btn secondary" onClick={finish}>
              <Check size={16} />
              {editing ? "Save changes" : "Save workout"}
            </button>
          )}
        </div>
      )}
      {picker !== null && (
        <ExercisePicker
          recentIds={recentExerciseIds(s.workouts)}
          key={picker}
          exercises={exercises}
          title={
            typeof picker === "number"
              ? `Swap ${exercises.find((e) => e.id === d.exercises[picker].exerciseId)?.name}`
              : "Add exercises"
          }
          subtitle={
            typeof picker === "number"
              ? editing
                ? "Correct this exercise while keeping its recorded sets, weights and reps."
                : !manual && d.exercises[picker].sets.some((set) => set.done)
                  ? "Your logged sets stay. The new movement is added below with its own previous weights."
                  : "For this workout only. Previous weights come from the movement you choose."
              : "Select the exercises you plan to do, then add them together."
          }
          onSelectMany={
            picker === "add"
              ? (ids) => {
                  const additions = [...new Set(ids)]
                    .filter(
                      (id) => !d.exercises.some((e) => e.exerciseId === id),
                    )
                    .slice(0, 40 - d.exercises.length);
                  onChange({
                    ...d,
                    exercises: [
                      ...d.exercises,
                      ...additions.map((id) =>
                        manual
                          ? manualExercise(
                              s,
                              id,
                              (d as ManualDraft).performedOn,
                            )
                          : freshExercise(id),
                      ),
                    ],
                  });
                  setPicker(null);
                  setError("");
                }
              : undefined
          }
          selectionLimit={40 - d.exercises.length}
          preferredIds={
            typeof picker === "number"
              ? s.settings.exercisePreferences?.[d.exercises[picker].exerciseId]
                  ?.alternatives
              : undefined
          }
          onTogglePreferred={
            typeof picker === "number"
              ? (id) => {
                  const sourceId = d.exercises[picker].exerciseId;
                  const ids =
                    s.settings.exercisePreferences?.[sourceId]?.alternatives ??
                    [];
                  onPreferences({
                    exercisePreferences: {
                      [sourceId]: {
                        alternatives: ids.includes(id)
                          ? ids.filter((value) => value !== id)
                          : [...ids, id].slice(0, 8),
                      },
                    },
                  });
                }
              : undefined
          }
          availableEquipment={
            typeof picker === "number" ? availableEquipment(s) : undefined
          }
          initialMuscle={
            typeof picker === "number"
              ? exercises.find((e) => e.id === d.exercises[picker].exerciseId)
                  ?.muscle
              : undefined
          }
          excludeIds={d.exercises.map((e) => e.exerciseId)}
          onCreate={(exercise) => {
            onCreateExercise(exercise, picker);
            setPicker(null);
            setError("");
          }}
          createLabel={
            typeof picker === "number" ? "Create & swap" : "Create & add"
          }
          onClose={() => setPicker(null)}
          onSelect={(id) => {
            try {
              if (d.exercises.some((e) => e.exerciseId === id)) return;
              if (typeof picker === "number") {
                const next = editing
                  ? correctWorkoutExercise(s, d, picker, id)
                  : manual
                    ? swapManualExercise(s, d as ManualDraft, picker, id)
                    : swapWorkoutExercise(s, d, picker, id);
                onChange(
                  next,
                  `Swapped to ${exercises.find((e) => e.id === id)?.name}`,
                  "swap",
                );
              } else
                onChange({
                  ...d,
                  exercises: [
                    ...d.exercises,
                    manual
                      ? manualExercise(s, id, (d as ManualDraft).performedOn)
                      : freshExercise(id),
                  ],
                });
              setError("");
              setPicker(null);
            } catch (error) {
              setError(
                error instanceof Error
                  ? error.message
                  : "Unable to swap this exercise.",
              );
              setPicker(null);
            }
          }}
        />
      )}
      {!manual && (
        <div
          className="workout-finish-banner"
          role="region"
          aria-label="Workout completion"
        >
          <button
            type="button"
            className="btn secondary live-add-exercise"
            disabled={d.exercises.length >= 40}
            onClick={() => setPicker("add")}
          >
            <Plus size={15} />
            Add exercise
          </button>
          <div className="workout-finish-copy">
            {undoControl || (
              <>
                <strong className="banner-progress-full">
                  {!allSets.length
                    ? "Add exercises to begin"
                    : completed === allSets.length
                      ? "All entries logged"
                      : `${completed} / ${allSets.length} entries logged`}
                </strong>
                <strong className="banner-progress-short">
                  {completed}/{allSets.length} sets
                </strong>
              </>
            )}
          </div>
          <button
            className="btn primary"
            aria-label="Finish workout"
            onClick={finish}
          >
            <Check size={16} />
            Finish
          </button>
        </div>
      )}
      {plateFor && (
        <PlateCalculator
          settings={s.settings}
          initialKg={
            d.exercises
              .find((e) => e.exerciseId === plateFor)
              ?.sets.find((row) => !row.done)?.weight ??
            d.exercises.find((e) => e.exerciseId === plateFor)?.sets[0]
              ?.weight ??
            60
          }
          initialUnit={unit}
          onSave={(plateProfile) => onPreferences({ plateProfile })}
          onClose={() => setPlateFor(null)}
        />
      )}
      {targetFor && (
        <ProgressionTargets
          state={s}
          draft={d}
          exerciseId={targetFor}
          name={exercises.find((e) => e.id === targetFor)?.name ?? "exercise"}
          bodyweight={isBodyweightExercise(
            exercises.find((e) => e.id === targetFor),
          )}
          unit={unit}
          onApply={onChange}
          onClose={() => setTargetFor(null)}
        />
      )}
      {incrementFor && (
        <ExerciseIncrement
          state={s}
          exerciseId={incrementFor}
          name={
            exercises.find((e) => e.id === incrementFor)?.name ?? "exercise"
          }
          unit={unit}
          onPreferences={onPreferences}
          onClose={() => setIncrementFor(null)}
        />
      )}
      {setupFor && (
        <MachineSetupEditor
          state={s}
          exercise={exercises.find((e) => e.id === setupFor)!}
          unit={unit}
          gymId={d.gymId}
          onPreferences={onPreferences}
          onClose={() => setSetupFor(null)}
        />
      )}
      {finishIssues && (
        <Modal
          title="A few entries are unfinished"
          subtitle="Complete the missing values, or finish without these entries. Untouched rows are ignored."
          onClose={() => setFinishIssues(null)}
          className="unfinished-sets-modal"
          footer={
            <div className="unfinished-actions">
              <button
                className="btn secondary"
                onClick={() => setFinishIssues(null)}
              >
                Keep logging
              </button>
              <button
                className="btn primary"
                disabled={
                  !readyWorkoutDraft(d).exercises.some((e) =>
                    e.sets.some((row) => row.done),
                  )
                }
                onClick={() => attemptFinish(true)}
              >
                Finish without these
              </button>
            </div>
          }
        >
          <ul className="unfinished-set-list">
            {finishIssues.map((issue) => (
              <li key={issue.setId}>
                <button
                  onClick={() => {
                    setFinishIssues(null);
                    setFocusedId(issue.exerciseId);
                    setExpanded((old) => ({
                      ...old,
                      [issue.exerciseId]: true,
                    }));
                    requestAnimationFrame(() => {
                      const row = document.getElementById(
                        `entry-${issue.setId}`,
                      );
                      row?.scrollIntoView({
                        block: "center",
                        behavior: "instant",
                      });
                      const field =
                        issue.missing === "weight"
                          ? "weight"
                          : issue.missing === "reps"
                            ? "reps"
                            : issue.missing === "duration"
                              ? "duration"
                              : "";
                      const target =
                        issue.missing === "value"
                          ? Array.from(
                              row?.querySelectorAll<HTMLInputElement>(
                                "input",
                              ) ?? [],
                            ).find((input) => !input.validity.valid)
                          : [
                              ...Array.from(
                                row?.querySelectorAll<HTMLElement>("select") ??
                                  [],
                              ),
                              ...Array.from(
                                row?.querySelectorAll<HTMLElement>("input") ??
                                  [],
                              ),
                            ].find((input) =>
                              issue.missing === "duration"
                                ? /minutes|seconds/i.test(
                                    input.getAttribute("aria-label") ?? "",
                                  )
                                : (input.getAttribute("aria-label") ?? "")
                                    .toLowerCase()
                                    .includes(field),
                            );
                      target?.focus({ preventScroll: true });
                    });
                  }}
                >
                  <span>
                    <strong>
                      {exercises.find((e) => e.id === issue.exerciseId)?.name} ·
                      Set {issue.index + 1}
                    </strong>
                    <small>
                      {issue.missing === "value"
                        ? "Check the entered value"
                        : issue.missing === "duration"
                          ? "Time is missing"
                          : issue.missing === "weight"
                            ? "Weight is missing"
                            : "Reps are missing"}
                    </small>
                  </span>
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          {!readyWorkoutDraft(d).exercises.some((e) =>
            e.sets.some((row) => row.done),
          ) && (
            <p className="fineprint">
              Complete at least one entry to finish this workout.
            </p>
          )}
        </Modal>
      )}
      {equipmentOpen && (
        <Modal
          title="Your gym equipment"
          subtitle="Keep suggestions useful wherever you train."
          onClose={() => setEquipmentOpen(false)}
        >
          <EquipmentOptions
            value={s.settings.equipment}
            onChange={(equipment) => onPreferences({ equipment })}
          />
          <div className="modal-actions">
            <button
              className="btn primary"
              onClick={() => setEquipmentOpen(false)}
            >
              Done
            </button>
          </div>
        </Modal>
      )}
      {supersetFor && (
        <Modal
          title="Build a superset"
          subtitle="Group movements together for this session."
          onClose={() => setSupersetFor(null)}
        >
          {d.exercises.filter((e) => e.tracking !== "cardio").length > 1 ? (
            <label>
              Pair with
              <select
                aria-label="Superset partner"
                value={partner}
                onChange={(event) => setPartner(event.target.value)}
              >
                {d.exercises
                  .filter(
                    (e) =>
                      e.exerciseId !== supersetFor && e.tracking !== "cardio",
                  )
                  .map((e) => (
                    <option key={e.exerciseId} value={e.exerciseId}>
                      {exercises.find((x) => x.id === e.exerciseId)?.name}
                    </option>
                  ))}
              </select>
            </label>
          ) : (
            <p>Add another strength exercise to pair it with this movement.</p>
          )}
          <div className="modal-actions">
            {d.exercises.find((e) => e.exerciseId === supersetFor)
              ?.supersetId && (
              <button
                className="btn secondary"
                onClick={() => {
                  onChange(unlinkSuperset(d, supersetFor));
                  setSupersetFor(null);
                }}
              >
                Ungroup exercises
              </button>
            )}
            {d.exercises.filter((e) => e.tracking !== "cardio").length > 1 && (
              <button
                className="btn primary"
                onClick={() => {
                  try {
                    onChange(linkSuperset(d, supersetFor, partner));
                    setSupersetFor(null);
                  } catch (e) {
                    setError(
                      e instanceof Error
                        ? e.message
                        : "Unable to group exercises.",
                    );
                    setSupersetFor(null);
                  }
                }}
              >
                Save superset
              </button>
            )}
          </div>
        </Modal>
      )}
      {remove !== null && (
        <Modal title="Remove logged exercise?" onClose={() => setRemove(null)}>
          <p className="instruction-text">
            This exercise contains completed sets. Removing it also removes
            those sets from this workout.
          </p>
          <div className="modal-actions">
            <button className="btn secondary" onClick={() => setRemove(null)}>
              Keep exercise
            </button>
            <button
              className="btn danger"
              onClick={() => {
                removeExercise(remove);
                setRemove(null);
              }}
            >
              Remove exercise and sets
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
