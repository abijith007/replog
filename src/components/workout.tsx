"use client";
import { progressionIncrement } from "@/lib/exercise-preferences";
import { InjuryEditor } from "./injury-note";
import { useWorkoutUndo } from "./use-workout-undo";
import WorkoutInputNavigation from "./workout-input-navigation";
import { useWorkoutPosition } from "./use-workout-position";
import { useScreenAwake } from "./use-screen-awake";
import { isTimedHold } from "@/lib/exercise-tracking";
import ExerciseVisual from "./exercise-visual";
import { recentExerciseIds } from "@/lib/recent-exercises";
import LastSessionPreview from "./last-session-preview";
import MachineSetupEditor, { MachineSetupSummary } from "./machine-setup";
import { savedMachineSetup, supportsMachineSetup } from "@/lib/machine-setups";
import { unfinishedSets, type UnfinishedSet } from "@/lib/unfinished-sets";
import { lastExerciseSession } from "@/lib/last-session";
import { latestExerciseWasLimited } from "@/lib/workout-context";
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
  ChevronRight,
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
  MoreHorizontal,
  HeartPulse,
  History,
  NotebookPen,
  Wrench,
  Lightbulb,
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
  latestRecordedSet,
  recentRecordedSet,
} from "@/lib/workout-pickers";
import {
  exerciseLoadConvention,
  exerciseLoadLabel,
  isBodyweightExercise,
} from "@/lib/exercise-load";
import { cappedRepTarget } from "@/lib/rep-targets";
import { exercisePriority } from "@/lib/routine-priority";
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
function time(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  if (hours >= 24) return `${Math.floor(hours / 24)}d ${hours % 24}h`;
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = String(Math.floor(seconds % 60)).padStart(2, "0");
  return hours
    ? `${hours}:${String(mins).padStart(2, "0")}:${secs}`
    : `${mins}:${secs}`;
}

function WorkoutElapsed({ startedAt }: { startedAt: string }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const ticker = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(ticker);
  }, []);
  return (
    <span>
      <Clock3 size={13} aria-hidden="true" />
      {time(Math.max(0, (now - Date.parse(startedAt)) / 1000))}
    </span>
  );
}

function WorkoutRest({
  endsAt,
  onSkip,
  fallback,
}: {
  endsAt: number;
  onSkip: () => void;
  fallback: ReactNode;
}) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= endsAt) window.clearInterval(timer);
    }, 250);
    return () => window.clearInterval(timer);
  }, [endsAt]);
  const remaining = Math.max(0, Math.ceil((endsAt - now) / 1000));
  if (!remaining) return fallback;
  return (
    <div className="workout-rest-countdown">
      <span role="timer" aria-label="Rest remaining">
        <Clock3 size={14} aria-hidden="true" />
        <span>Rest</span>
        <strong>{time(remaining)}</strong>
      </span>
      <button className="text-btn" onClick={onSkip}>
        Skip<span className="sr-only"> rest</span>
      </button>
    </div>
  );
}

const setKinds = [
  { value: "normal", label: "Working set", short: "" },
  { value: "warmup", label: "Warm-up", short: "W" },
  { value: "drop", label: "Drop set", short: "D" },
  { value: "failure", label: "Failure", short: "F" },
] as const;

type SetInputField = "weight" | "reps" | "duration";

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
  onActiveExercise,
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
  onActiveExercise?: (selection: {
    workoutId: string;
    exerciseId?: string;
  }) => void;
  onCreateExercise: (
    exercise: Exercise,
    slot: "add" | number,
    replaceLoggedSets?: boolean,
  ) => void;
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
  const screen = useScreenAwake(!manual && !editing);
  const cursor = useWorkoutPosition(d, !manual);
  const resumePosition = useRef(cursor.position);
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
      (!manual && (ready.restEndsAt !== (d.restEndsAt ?? 0) || d.pausedRest)) ||
      ready.exercises.some((e, i) =>
        e.sets.some((row, j) => row.done !== d.exercises[i].sets[j].done),
      )
    )
      onDraftChange(ready);
  }, [source, d, manual, onDraftChange]);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [injuryOpen, setInjuryOpen] = useState(false);
  const [setupFor, setSetupFor] = useState<string | null>(null);
  const [finishIssues, setFinishIssues] = useState<UnfinishedSet[] | null>(
    null,
  );
  const [plateFor, setPlateFor] = useState<string | null>(null);
  const [targetFor, setTargetFor] = useState<string | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(
    cursor.position?.exerciseId ?? null,
  );
  const [comparisonFor, setComparisonFor] = useState<{
    exerciseId: string;
    index: number;
  } | null>(null);
  const [exerciseMenu, setExerciseMenu] = useState<string | null>(null);
  const [setMenu, setSetMenu] = useState<{
    exerciseId: string;
    setId: string;
  } | null>(null);
  const [notesFor, setNotesFor] = useState<string | null>(null);
  const [historyFor, setHistoryFor] = useState<string | null>(null);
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
  const focusMode = !manual;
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
  useEffect(() => {
    onActiveExercise?.({ workoutId: d.id, exerciseId: activeId });
  }, [activeId, d.id, onActiveExercise]);
  const menuIndex = d.exercises.findIndex(
    (entry) => entry.exerciseId === exerciseMenu,
  );
  const menuEntry = d.exercises[menuIndex];
  const menuDefinition = exercises.find(
    (exercise) => exercise.id === exerciseMenu,
  );
  const setMenuExerciseIndex = d.exercises.findIndex(
    (entry) => entry.exerciseId === setMenu?.exerciseId,
  );
  const setMenuExercise = d.exercises[setMenuExerciseIndex];
  const setMenuIndex =
    setMenuExercise?.sets.findIndex((row) => row.id === setMenu?.setId) ?? -1;
  const setMenuRow = setMenuExercise?.sets[setMenuIndex];
  const nextUnloggedSet =
    setMenuExercise?.sets.findIndex(
      (row, index) =>
        index > setMenuIndex &&
        !row.done &&
        !(row.entered?.weight ?? row.weight > 0),
    ) ?? -1;
  const setMenuName = exercises.find(
    (entry) => entry.id === setMenu?.exerciseId,
  )?.name;
  const sessionNotePreview = d.notes.trim().replace(/\s+/g, " ");
  function scrollToExercise(id: string) {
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
    });
  }
  useEffect(() => {
    const position = resumePosition.current;
    if (manual || !position || position.workoutId !== d.id) return;
    resumePosition.current = null;
    if (
      d.exercises
        .find((entry) => entry.exerciseId === position.exerciseId)
        ?.sets.every((row) => row.done)
    )
      setExpanded((previous) => ({ ...previous, [position.exerciseId]: true }));
    const frame = requestAnimationFrame(() => {
      const row = position.setId
        ? document.getElementById(`entry-${position.setId}`)
        : null;
      const card = document.getElementById(`movement-${position.exerciseId}`);
      const target = row ?? card;
      if (!target) return;
      const top =
        root.current
          ?.querySelector(".workout-sticky-controls")
          ?.getBoundingClientRect().bottom ?? 0;
      window.scrollBy({
        top: target.getBoundingClientRect().top - top - 12,
        behavior: "instant",
      });
      const input =
        position.field !== "exercise"
          ? target.querySelector<HTMLElement>(
              `.workout-number[data-kind="${position.field}"] > :is(input:not([tabindex="-1"]), select)`,
            )
          : null;
      input?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [d.id, manual]);
  useEffect(() => {
    if (!manual || !notesFor) return;
    const tools = document.getElementById(
      `exercise-tools-${notesFor}`,
    ) as HTMLDetailsElement | null;
    if (tools) {
      tools.open = true;
      tools.scrollIntoView({ block: "center", behavior: "instant" });
      setNotesFor(null);
    }
  }, [notesFor, expanded, manual]);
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
  function applySetInput(
    draft: Draft,
    i: number,
    j: number,
    field: SetInputField,
    value: number | null,
    now: number,
  ) {
    const exercise = draft.exercises[i],
      row = exercise.sets[j];
    const valid =
      value !== null &&
      Number.isFinite(value) &&
      value >= 0 &&
      (field !== "reps" || (Number.isInteger(value) && value > 0));
    const acceptBodyweight =
      field === "reps" &&
      valid &&
      (row.entered ? !row.entered.weight : row.weight === 0) &&
      isBodyweightExercise(exercises.find((e) => e.id === exercise.exerciseId));
    const next = {
      ...draft,
      exercises: draft.exercises.map((e, k) =>
        k === i
          ? {
              ...e,
              sets: e.sets.map((r, n) =>
                n === j
                  ? {
                      ...r,
                      entered: {
                        ...(r.entered ?? {
                          weight: r.done || (r.weight > 0 && r.reps > 0),
                          reps: r.done || r.reps > 0,
                          duration: r.done || (r.duration ?? 0) > 0,
                        }),
                        ...(acceptBodyweight ? { weight: true } : {}),
                      },
                      [field]: value ?? 0,
                      ...(acceptBodyweight ? { weight: 0 } : {}),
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
    return commitEnteredSet(
      next,
      exercise.exerciseId,
      row.id,
      field,
      valid,
      true,
      now,
      s.settings.defaultRest,
    );
  }
  function enter(
    i: number,
    j: number,
    field: SetInputField,
    value: number | null,
  ) {
    const exercise = d.exercises[i];
    const row = exercise.sets[j];
    if (focusMode) setFocusedId(exercise.exerciseId);
    if (!manual)
      cursor.remember({
        exerciseId: exercise.exerciseId,
        setId: row.id,
        field,
      });
    onChange(
      applySetInput(d, i, j, field, value, Date.now()),
      `${field === "weight" ? "Weight" : field === "reps" ? "Reps" : "Time"} edited`,
      `${exercise.exerciseId}:${row.id}:${field}`,
    );
    setError("");
  }
  const [quickSet, setQuickSet] = useState<string>();
  function fillLastWeights(
    exerciseIndex: number,
    weights: { setIndex: number; weight: number }[],
  ) {
    if (!weights.length) return;
    const now = Date.now();
    const next = weights.reduce(
      (draft, { setIndex, weight }) =>
        applySetInput(draft, exerciseIndex, setIndex, "weight", weight, now),
      d,
    );
    const exercise = next.exercises[exerciseIndex];
    const firstUnlogged = weights.find(
      ({ setIndex }) => !exercise.sets[setIndex].done,
    );
    const resumeRow = exercise.sets[(firstUnlogged ?? weights[0]).setIndex];
    setFocusedId(exercise.exerciseId);
    cursor.remember({
      exerciseId: exercise.exerciseId,
      setId: resumeRow.id,
      field: "reps",
    });
    onChange(
      next,
      `${weights.length} ${weights.length === 1 ? "weight" : "weights"} filled`,
      `last-weights:${exercise.exerciseId}`,
    );
    setError("");
    requestAnimationFrame(() =>
      document
        .getElementById(`entry-${resumeRow.id}`)
        ?.querySelector<HTMLSelectElement>(".live-rep-picker > select")
        ?.focus({ preventScroll: true }),
    );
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
    if (!manual) setFocusedId(id);
    requestAnimationFrame(() =>
      document.getElementById(`movement-${id}`)?.scrollIntoView({
        block: "start",
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      }),
    );
  }

  const [picker, setPicker] = useState<"add" | { exerciseId: string } | null>(
      null,
    ),
    [remove, setRemove] = useState<number | null>(null),
    [error, setError] = useState("");
  const [pendingSwap, setPendingSwap] = useState<{
    sourceId: string;
    choice: Exercise | string;
  } | null>(null);
  const pendingSource = d.exercises.find(
    (entry) => entry.exerciseId === pendingSwap?.sourceId,
  );
  const notesIndex = d.exercises.findIndex(
    (entry) => entry.exerciseId === notesFor,
  );
  const notesExercise = exercises.find((exercise) => exercise.id === notesFor);
  const pickerIndex =
    typeof picker === "object" && picker
      ? d.exercises.findIndex((entry) => entry.exerciseId === picker.exerciseId)
      : -1;
  const pickerSource = d.exercises[pickerIndex];
  function applySwap(
    index: number,
    choice: Exercise | string,
    replaceLoggedSets = false,
  ) {
    const id = typeof choice === "string" ? choice : choice.id;
    const name =
      typeof choice === "string"
        ? exercises.find((exercise) => exercise.id === id)?.name
        : choice.name;
    if (typeof choice !== "string") {
      onCreateExercise(choice, index, replaceLoggedSets);
    } else {
      const next = editing
        ? correctWorkoutExercise(s, d, index, id)
        : manual
          ? swapManualExercise(s, d as ManualDraft, index, id)
          : swapWorkoutExercise(s, d, index, id, replaceLoggedSets);
      onChange(
        next,
        editing
          ? `Changed to ${name} · entered sets preserved`
          : `Swapped to ${name}`,
        "swap",
      );
    }
    if (!manual) {
      setFocusedId(id);
      setFocusedExercise(null);
      setExpanded((previous) => ({ ...previous, [id]: true }));
      scrollToExercise(id);
    }
  }
  function chooseExercise(choice: Exercise | string) {
    if (picker === null) return;
    try {
      if (picker !== "add") {
        if (!pickerSource)
          throw new Error("This exercise is no longer in your workout.");
        if (!manual && pickerSource.sets.some((row) => row.done)) {
          setPendingSwap({ sourceId: pickerSource.exerciseId, choice });
        } else {
          applySwap(pickerIndex, choice);
        }
      } else if (typeof choice !== "string") {
        onCreateExercise(choice, "add");
        if (!manual) {
          setFocusedId(choice.id);
          scrollToExercise(choice.id);
        }
      } else if (!d.exercises.some((entry) => entry.exerciseId === choice)) {
        onChange({
          ...d,
          exercises: [
            ...d.exercises,
            manual
              ? manualExercise(s, choice, (d as ManualDraft).performedOn)
              : freshExercise(choice),
          ],
        });
      }
      setError("");
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to update this exercise.",
      );
    }
    setPicker(null);
  }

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
  const pendingRemoval = canRestoreSet || canRestoreExercise;
  const filledLastWeights = undoAction?.group?.startsWith("last-weights:");
  const undoControl = (undoAction || pendingRemoval) && (
    <div className="logger-undo" role="status">
      <span>
        {undoAction?.label ??
          (canRestoreSet ? "Set removed" : "Exercise removed")}
      </span>
      {undoAction && (manual || !pendingRemoval) && (
        <button
          className="text-btn"
          aria-label={
            undoAction.group === "swap"
              ? "Undo swap"
              : filledLastWeights
                ? "Undo weight fill"
                : "Undo edit"
          }
          onClick={undo}
        >
          {manual
            ? undoAction.group === "swap"
              ? "Undo swap"
              : "Undo edit"
            : "Undo"}
        </button>
      )}
      {pendingRemoval && (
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
  const liveUndo =
    undoAction?.group === "swap" || filledLastWeights || pendingRemoval;
  const finishCount = (
    <span className="session-finish-count">
      {completed} of {allSets.length} sets logged
    </span>
  );
  const inlineUnitExerciseId = focusMode
    ? d.exercises.find(
        (entry) =>
          entry.tracking !== "cardio" &&
          !isTimedHold(entry) &&
          expanded[entry.exerciseId] !== false,
      )?.exerciseId
    : undefined;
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
  const suggestionContent = (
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
  );
  return (
    <div
      className={
        "workout-page " +
        (manual ? "manual-entry-mode" : "") +
        (focusMode ? " focus-mode session-layout" : "")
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
          <div className="live-session-meta">
            <WorkoutElapsed startedAt={d.startedAt} />
            {d.exercises.length > 0 && (
              <button
                type="button"
                className="text-btn session-add-exercise"
                aria-label="Add exercise"
                disabled={d.exercises.length >= 40}
                onClick={() => setPicker("add")}
              >
                <Plus size={15} /> Add exercise
              </button>
            )}
          </div>
        )}
      </div>
      {controlsOpen && (
        <Modal
          title="Workout controls"
          subtitle={
            manual
              ? undefined
              : cardioOnly
                ? `${num(cardioSeconds / 60, 1)} min cardio logged`
                : `${num(toDisplay(workingVolume, unit))} ${unitLabel(unit)} logged`
          }
          className="workout-controls-sheet"
          onClose={() => setControlsOpen(false)}
          footer={
            <button
              className="btn primary"
              onClick={() => {
                setControlsOpen(false);
                onExit();
              }}
            >
              Save &amp; close
            </button>
          }
        >
          {focusMode && !inlineUnitExerciseId && weightUnitControl}
          <div className="workout-control-rows">
            {!manual && (
              <label className="workout-control-row workout-control-field">
                <span>Workout name</span>
                <input
                  value={d.name}
                  maxLength={100}
                  onChange={(event) =>
                    onChange({ ...d, name: event.target.value })
                  }
                />
              </label>
            )}
            <GymSwitcher
              settings={s.settings}
              gyms={s.gyms}
              onChange={(patch) => {
                onPreferences(patch);
                if (patch.activeGymId)
                  onChange({ ...d, gymId: patch.activeGymId });
              }}
            />
            <details className="workout-control-notes">
              <summary className="workout-control-row">
                <span>Session notes</span>
                {sessionNotePreview && (
                  <span className="workout-note-preview">
                    {sessionNotePreview}
                  </span>
                )}
                <ChevronDown size={16} aria-hidden="true" />
              </summary>
              <textarea
                aria-label="Session notes"
                value={d.notes}
                maxLength={3000}
                placeholder="Add a note…"
                onChange={(event) =>
                  onChange({ ...d, notes: event.target.value })
                }
              />
            </details>
            {!manual && (
              <label className="workout-control-row workout-auto-rest">
                <span>Auto-start rest timer</span>
                <input
                  className="sr-only"
                  type="checkbox"
                  role="switch"
                  checked={Boolean(d.autoRest)}
                  onChange={(event) =>
                    onChange({
                      ...d,
                      autoRest: event.currentTarget.checked || undefined,
                      restEndsAt: 0,
                      pausedRest: 0,
                    })
                  }
                />
                <span className="workout-awake-track" aria-hidden="true" />
              </label>
            )}
            {!manual && !editing && screen.supported && (
              <div className="workout-control-awake">
                <label className="workout-control-row">
                  <span>Keep screen awake</span>
                  <input
                    className="sr-only"
                    type="checkbox"
                    role="switch"
                    checked={screen.enabled}
                    onChange={(event) =>
                      screen.setEnabled(event.currentTarget.checked)
                    }
                  />
                  <span className="workout-awake-track" aria-hidden="true" />
                </label>
                {screen.enabled && (
                  <small
                    className={screen.active ? "sr-only" : undefined}
                    role="status"
                  >
                    {screen.active ? "Active" : "Unavailable right now"}
                  </small>
                )}
              </div>
            )}
            {!manual && (
              <button
                className="workout-control-row workout-control-injury"
                onClick={() => {
                  setControlsOpen(false);
                  setInjuryOpen(true);
                }}
              >
                <span>
                  <HeartPulse size={17} />
                  {d.injury ? "Edit pain note" : "Log injury or pain"}
                </span>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            )}
            <details className="workout-control-actions">
              <summary className="workout-control-row">
                <span>Session actions</span>
                <ChevronDown size={16} aria-hidden="true" />
              </summary>
              <button
                className="text-btn danger-text"
                onClick={() => {
                  setControlsOpen(false);
                  onCancel();
                }}
              >
                <Trash2 size={15} />
                {editing
                  ? "Discard workout edits"
                  : manual
                    ? "Discard workout entry"
                    : "Discard workout"}
              </button>
            </details>
          </div>
        </Modal>
      )}
      {menuEntry && menuDefinition && (
        <Modal
          title={`${menuDefinition.name} options`}
          className={
            manual
              ? "exercise-options-modal"
              : "exercise-options-modal live-exercise-options"
          }
          onClose={() => setExerciseMenu(null)}
        >
          <div
            className={manual ? "exercise-options-list" : "live-exercise-menu"}
          >
            {!manual && (
              <>
                <div className="live-exercise-menu-quick">
                  <button
                    type="button"
                    onClick={() => {
                      setExerciseMenu(null);
                      setHistoryFor(menuEntry.exerciseId);
                    }}
                  >
                    <History size={17} /> History
                    <ChevronRight size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExerciseMenu(null);
                      setNotesFor(menuEntry.exerciseId);
                    }}
                  >
                    <NotebookPen size={17} /> Notes & cues
                    <ChevronRight size={15} />
                  </button>
                </div>
                <details className="live-exercise-menu-group">
                  <summary>
                    <Wrench size={16} /> Training tools{" "}
                    <ChevronDown size={15} />
                  </summary>
                  <div>
                    {supportsMachineSetup(menuDefinition) && (
                      <button
                        type="button"
                        onClick={() => {
                          setExerciseMenu(null);
                          setSetupFor(menuEntry.exerciseId);
                        }}
                      >
                        Machine setup
                      </button>
                    )}
                    {menuDefinition.equipment === "Barbell" && (
                      <button
                        type="button"
                        onClick={() => {
                          setExerciseMenu(null);
                          setPlateFor(menuEntry.exerciseId);
                        }}
                      >
                        Plate calculator
                      </button>
                    )}
                    {menuEntry.tracking !== "cardio" &&
                      !isTimedHold(menuEntry) && (
                        <button
                          type="button"
                          onClick={() => {
                            setExerciseMenu(null);
                            setTargetFor(menuEntry.exerciseId);
                          }}
                        >
                          Review targets
                        </button>
                      )}
                    <button
                      type="button"
                      onClick={() => {
                        setExerciseMenu(null);
                        setSuggestionsFor(d.id);
                      }}
                    >
                      Workout suggestions
                    </button>
                  </div>
                </details>
              </>
            )}
            <details
              className="live-exercise-menu-group"
              open={manual || undefined}
            >
              <summary>
                <SlidersHorizontal size={16} /> Manage exercise{" "}
                <ChevronDown size={15} />
              </summary>
              <div>
                <button
                  type="button"
                  className="btn secondary"
                  aria-label={`Swap ${menuDefinition.name}`}
                  onClick={() => {
                    setExerciseMenu(null);
                    setPicker({ exerciseId: menuEntry.exerciseId });
                  }}
                >
                  <Repeat2 size={16} />
                  Swap exercise
                </button>
                {manual && (
                  <button
                    type="button"
                    className="btn secondary"
                    onClick={() => {
                      setExpanded((previous) => ({
                        ...previous,
                        [menuEntry.exerciseId]: true,
                      }));
                      setExerciseMenu(null);
                      setNotesFor(menuEntry.exerciseId);
                    }}
                  >
                    <SlidersHorizontal size={16} />
                    Notes, cues & tools
                  </button>
                )}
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
                  Move down one
                </button>
                {!manual &&
                  menuEntry.tracking !== "cardio" &&
                  !isTimedHold(menuEntry) && (
                    <button
                      type="button"
                      className="btn secondary"
                      onClick={() => {
                        setExerciseMenu(null);
                        setPartner(
                          d.exercises.find(
                            (entry) =>
                              entry.exerciseId !== menuEntry.exerciseId &&
                              entry.tracking !== "cardio",
                          )?.exerciseId ?? "",
                        );
                        setSupersetFor(menuEntry.exerciseId);
                      }}
                    >
                      <Link2 size={16} />
                      {menuEntry.supersetId ? "Edit superset" : "Link superset"}
                    </button>
                  )}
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
            </details>
          </div>
        </Modal>
      )}
      {!manual && notesExercise && notesIndex >= 0 && (
        <Modal
          title={`${notesExercise.name} notes`}
          className="live-exercise-notes"
          onClose={() => setNotesFor(null)}
        >
          <label className="exercise-notes-field">
            Your notes
            <textarea
              aria-label={`${notesExercise.name} form cues`}
              value={d.exercises[notesIndex].notes}
              placeholder="Setup, tempo, or a reminder"
              maxLength={3000}
              onChange={(event) =>
                updateExercise(notesIndex, { notes: event.target.value })
              }
            />
          </label>
          {(notesExercise.instructions ||
            exerciseLoadConvention(notesExercise)) && (
            <details className="live-exercise-menu-group">
              <summary>
                <Lightbulb size={16} /> Form & load cues{" "}
                <ChevronDown size={15} />
              </summary>
              <div>
                {notesExercise.instructions && (
                  <p>{notesExercise.instructions}</p>
                )}
                {exerciseLoadConvention(notesExercise) && (
                  <p>{exerciseLoadConvention(notesExercise)?.hint}</p>
                )}
              </div>
            </details>
          )}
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
      {manual && (
        <div className="workout-summary">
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
        const historyBefore = manual
          ? new Date(
              `${(d as ManualDraft).performedOn}T${(d as ManualDraft).finishedAt}:59`,
            ).getTime()
          : Date.parse(d.startedAt);
        const recorded =
          manual && !cardio && !timed
            ? (latestRecordedSet(e) ??
              recentRecordedSet(s.workouts, e.exerciseId, historyBefore, d.id))
            : undefined;
        const latestWeight =
          recorded?.weight ?? (manual ? latestEnteredWeight(e) : undefined);
        const anchorWeight =
          latestWeight === undefined
            ? undefined
            : toDisplay(latestWeight, exerciseUnit);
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
        let previousWorkingSet = 0;
        const prev = manual
            ? (lastSession?.sets ?? [])
            : e.sets.map((set) =>
                set.kind === "warmup"
                  ? undefined
                  : lastSession?.sets[previousWorkingSet++],
              ),
          latestReps = manual ? recorded?.reps : latestRecordedSet(e)?.reps,
          recentWeights = manual
            ? recentExerciseWeights(
                s.workouts,
                e.exerciseId,
                new Date(
                  (d as ManualDraft).performedOn + "T23:59:59",
                ).getTime(),
              ).map((weight) => toDisplay(weight, exerciseUnit))
            : undefined,
          doneSets = e.sets.filter((s) => s.done).length;
        const blankWeights =
          manual || cardio || timed
            ? []
            : e.sets.flatMap((row, setIndex) => {
                const last = prev[setIndex];
                const hasWeight =
                  row.entered?.weight ?? (row.weight > 0 && row.reps > 0);
                return last && !row.done && !hasWeight
                  ? [{ setIndex, weight: last.weight }]
                  : [];
              });
        const complete = e.sets.length > 0 && e.sets.every((row) => row.done);
        const collapsed =
          expanded[e.exerciseId] === false ||
          (manual &&
            complete &&
            expanded[e.exerciseId] !== true &&
            focusedExercise !== e.exerciseId);
        const sourceTarget = sessionTarget(s, d, e);
        const target = sourceTarget ? cappedRepTarget(sourceTarget) : undefined;
        const advice =
          target && !cardio && !timed
            ? progression(
                comparisonHistory,
                {
                  ...target,
                  exerciseId: e.exerciseId,
                  notes: e.notes,
                },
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
        const firstWorkingSet = lastSession?.sets.find(
          (row) => row.kind === "normal",
        );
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
        const win =
          !manual && !targetPaused && !cardio && !timed
            ? e.sets
                .flatMap((row, index) => {
                  const prior = prev[index];
                  if (
                    !row.done ||
                    row.kind !== "normal" ||
                    prior?.kind !== "normal"
                  )
                    return [];
                  if (row.weight === prior.weight && row.reps > prior.reps)
                    return [
                      `Set ${index + 1}: +${row.reps - prior.reps} ${row.reps - prior.reps === 1 ? "rep" : "reps"} at ${loadText(row.weight)}${exercise.equipment === "Dumbbell" ? " each" : ""}`,
                    ];
                  if (row.weight > prior.weight && row.reps >= prior.reps)
                    return [
                      `Set ${index + 1}: +${num(toDisplay(row.weight - prior.weight, exerciseUnit), 2)} ${unitLabel(exerciseUnit)} at ${row.reps} reps`,
                    ];
                  return [];
                })
                .at(-1)
            : undefined;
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
            data-active={
              focusMode && e.exerciseId === activeId ? "true" : undefined
            }
            id={`movement-${e.exerciseId}`}
            onFocusCapture={(event) => {
              if (
                !manual &&
                (event.target as Element).matches(
                  "input, select, .exercise-accordion-toggle",
                )
              ) {
                setFocusedId(e.exerciseId);
              }
              if ((event.target as Element).matches("input, select, textarea"))
                setFocusedExercise(e.exerciseId);
              const field = (event.target as Element).closest<HTMLElement>(
                ".workout-number",
              )?.dataset.kind;
              const row = (event.target as Element).closest<HTMLElement>(
                "[data-set-id]",
              );
              if (
                !manual &&
                row?.dataset.setId &&
                (field === "weight" || field === "reps")
              )
                cursor.remember({
                  exerciseId: e.exerciseId,
                  setId: row.dataset.setId,
                  field,
                });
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
              {manual && (
                <span className="exercise-icon">
                  <ExerciseVisual exercise={exercise} size={30} />
                </span>
              )}
              <div className="exercise-title">
                <h3>
                  <button
                    className="exercise-accordion-toggle"
                    aria-expanded={!collapsed}
                    aria-controls={`exercise-body-${e.exerciseId}`}
                    onClick={() => {
                      setExpanded((previous) => ({
                        ...previous,
                        [e.exerciseId]: collapsed,
                      }));
                      setFocusedExercise(null);
                    }}
                  >
                    {!manual && (
                      <span
                        className="session-exercise-thumbnail"
                        aria-hidden="true"
                      >
                        <ExerciseVisual exercise={exercise} size={24} />
                      </span>
                    )}
                    <span className="exercise-name">{exercise.name}</span>
                    {!manual && (
                      <span
                        className="exercise-done-count"
                        data-complete={complete}
                      >
                        {doneSets}/{e.sets.length}{" "}
                        {timed ? "holds" : cardio ? "intervals" : "sets"}
                      </span>
                    )}
                    <ChevronDown size={18} aria-hidden="true" />
                  </button>
                </h3>
                <p hidden={!manual && collapsed}>
                  <span>
                    {exercise.muscle} ·{" "}
                    {timed
                      ? "Timed holds"
                      : cardio
                        ? "Time & distance"
                        : exercise.equipment === "Dumbbell"
                          ? "Weight per hand"
                          : exercise.equipment}
                  </span>
                  {manual && (
                    <span className="exercise-done-count">
                      {e.sets.length}{" "}
                      {timed ? "holds" : cardio ? "intervals" : "sets"}
                    </span>
                  )}
                  {!manual && (
                    <span
                      className="exercise-priority"
                      data-priority={exercisePriority(
                        target ?? {},
                        exercise,
                        i,
                      )}
                    >
                      {exercisePriority(target ?? {}, exercise, i) ===
                      "essential"
                        ? "Essential"
                        : "Optional"}
                    </span>
                  )}
                </p>
              </div>
              <div
                className="exercise-title-actions"
                hidden={!manual && collapsed}
              >
                <button
                  type="button"
                  className={
                    manual
                      ? "btn secondary live-swap-exercise"
                      : "text-btn live-swap-exercise session-swap-action"
                  }
                  aria-label={
                    manual
                      ? `Swap ${exercise.name}`
                      : `Swap exercise: ${exercise.name}`
                  }
                  aria-haspopup="dialog"
                  onClick={() => {
                    setFocusedId(e.exerciseId);
                    setFocusedExercise(null);
                    setPicker({ exerciseId: e.exerciseId });
                  }}
                >
                  <Repeat2 size={16} /> {manual ? "Swap" : "Swap exercise"}
                </button>
                {manual && exerciseOptions}
              </div>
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
              {!manual &&
                !cardio &&
                !timed &&
                (targetPaused ||
                  lighterSession ||
                  advice?.mode === "increase" ||
                  repAim) && (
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
                          <strong>
                            Use the next smallest weight increase available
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
                      aria-current={
                        !manual && j === nextSet ? "step" : undefined
                      }
                    >
                      <span className="cardio-interval-label">
                        {timed ? "Hold" : "Interval"} {j + 1}
                        {!manual && row.done && (
                          <>
                            <Check size={14} aria-hidden="true" />
                            <span className="sr-only">Logged</span>
                          </>
                        )}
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
                      {blankWeights.length > 0 ? (
                        <button
                          type="button"
                          className="set-fill-weights"
                          aria-label={`Use last weights for ${exercise.name}`}
                          onClick={() => fillLastWeights(i, blankWeights)}
                        >
                          Use last
                          <br />
                          weights
                        </button>
                      ) : (
                        <span>{manual ? "PREVIOUS" : "LAST SET"}</span>
                      )}
                      <span className="set-weight-heading">
                        {bodyweight ? <small>ADDED</small> : null}
                        {inlineUnitExerciseId === e.exerciseId
                          ? weightUnitControl
                          : unitLabel(exerciseUnit).toUpperCase()}
                        {exercise.equipment === "Dumbbell" ? (
                          <small>EACH</small>
                        ) : null}
                      </span>
                      <span>REPS</span>
                      {manual && <span className="set-actions-heading"></span>}
                    </div>
                    {e.sets.map((v, j) => (
                      <div
                        className={`set-row${!manual && v.done ? " complete" : ""}`}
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
                        {manual ? (
                          <select
                            className="set-type-select"
                            aria-label={`${exercise.name} set ${j + 1} type`}
                            value={v.kind}
                            onChange={(ev) =>
                              set(i, j, "kind", ev.target.value)
                            }
                          >
                            {setKinds.map((kind) => (
                              <option key={kind.value} value={kind.value}>
                                {kind.short || j + 1}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <button
                            type="button"
                            className="set-options-trigger"
                            aria-haspopup="dialog"
                            aria-label={`${exercise.name} set ${j + 1} options${v.done ? ", logged" : ""}`}
                            onClick={() =>
                              setSetMenu({
                                exerciseId: e.exerciseId,
                                setId: v.id,
                              })
                            }
                          >
                            {setKinds.find((kind) => kind.value === v.kind)
                              ?.short || j + 1}
                            {v.done ? (
                              <Check size={11} aria-hidden="true" />
                            ) : (
                              <ChevronDown size={10} aria-hidden="true" />
                            )}
                          </button>
                        )}
                        <span
                          className={
                            "previous-set " + (!prev[j] ? "empty" : "")
                          }
                        >
                          {prev[j] ? (
                            <button
                              type="button"
                              className="previous-set-button"
                              data-copy-weight={
                                !manual && !v.done ? "" : undefined
                              }
                              onClick={(event) => {
                                const lastSet = prev[j];
                                if (!manual && !v.done && lastSet) {
                                  enter(i, j, "weight", lastSet.weight);
                                  setQuickSet(v.id);
                                  return;
                                }
                                setComparisonFor({
                                  exerciseId: e.exerciseId,
                                  index: j,
                                });
                                setHistoryFor(e.exerciseId);
                              }}
                            >
                              <span className="sr-only">
                                {!manual && !v.done
                                  ? `Use previous weight for ${exercise.name} set ${j + 1}: `
                                  : `Compare ${exercise.name} set ${j + 1} with last session: `}
                              </span>
                              <span className="previous-set-caption">
                                Last:{" "}
                              </span>
                              <span className="previous-set-value">
                                {`${bodyweight && prev[j].weight === 0 ? "BW" : `${bodyweight ? "+" : ""}${num(toDisplay(prev[j].weight, exerciseUnit), 2)}`} × ${prev[j].reps}`}
                              </span>
                              {!manual && !v.done && (
                                <ArrowRight size={10} aria-hidden="true" />
                              )}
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
                            </button>
                          ) : (
                            "—"
                          )}
                        </span>
                        <WorkoutNumber
                          compact={!manual}
                          direct={!manual}
                          key={exerciseUnit}
                          label={`${exercise.name} set ${j + 1} ${bodyweight ? "added weight" : "weight"}`}
                          kind="weight"
                          onEditingChange={(editing) =>
                            setFocusedExercise(editing ? e.exerciseId : null)
                          }
                          bodyweight={bodyweight}
                          unit={exerciseUnit}
                          max={toDisplay(2000, exerciseUnit)}
                          value={
                            manual || v.done || v.entered?.weight
                              ? toDisplay(v.weight, exerciseUnit)
                              : null
                          }
                          suggestion={toDisplay(v.weight, exerciseUnit)}
                          history={recentWeights}
                          anchorWeight={anchorWeight}
                          recordedAnchor={recorded !== undefined}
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
                          compact={!manual}
                          liveRepPicker={!manual}
                          label={`${exercise.name} set ${j + 1} reps`}
                          kind="reps"
                          last={j === e.sets.length - 1}
                          onEditingChange={(editing) =>
                            setFocusedExercise(editing ? e.exerciseId : null)
                          }
                          max={999}
                          value={
                            manual || v.done || v.entered?.reps
                              ? v.reps > 0
                                ? v.reps
                                : null
                              : null
                          }
                          suggestion={manual ? v.reps : 0}
                          anchorReps={
                            manual ? latestReps : (prev[j]?.reps ?? latestReps)
                          }
                          recordedAnchor={recorded !== undefined}
                          onChange={(value) => enter(i, j, "reps", value)}
                        />
                        {!manual && !v.done && quickSet === v.id && (
                          <div className="pt-reps">
                            <small>Reps</small>
                            {Array.from(
                              { length: 5 },
                              (_, k) =>
                                Math.max(
                                  1,
                                  Math.min(
                                    6,
                                    (latestReps || prev[j]?.reps || 8) - 2,
                                  ),
                                ) + k,
                            ).map((n) => (
                              <button
                                type="button"
                                key={n}
                                onClick={() => {
                                  enter(i, j, "reps", n);
                                  setQuickSet(undefined);
                                }}
                              >
                                {n}
                              </button>
                            ))}
                          </div>
                        )}
                        {manual && (
                          <button
                            className="icon-btn delete-set"
                            disabled={e.sets.length === 1}
                            aria-label={`Remove ${exercise.name} set ${j + 1}`}
                            onClick={() => removeSet(i, j)}
                          >
                            <X size={14} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              )}
              {manual && !cardio && !timed && (
                <WorkoutInputNavigation exerciseId={e.exerciseId} />
              )}
              {win && (
                <p className="live-set-win">
                  <TrendingUp size={14} />
                  <span>{win}</span>
                </p>
              )}
              <div className={!manual ? "live-exercise-tools" : undefined}>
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
                {manual ? (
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
                        {supportsMachineSetup(exercise) && (
                          <button
                            className="text-btn"
                            onClick={() => setSetupFor(e.exerciseId)}
                          >
                            Machine setup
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
                        {e.supersetId &&
                          supersetGroups.includes(e.supersetId) && (
                            <span className="superset-badge">
                              {String.fromCharCode(
                                65 + supersetGroups.indexOf(e.supersetId),
                              )}
                              {d.exercises
                                .filter((x) => x.supersetId === e.supersetId)
                                .findIndex(
                                  (x) => x.exerciseId === e.exerciseId,
                                ) + 1}{" "}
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

                    <label className="exercise-notes-field">
                      Notes
                      <textarea
                        aria-label={`${exercise.name} form cues`}
                        value={e.notes}
                        placeholder="Setup, tempo, or a reminder"
                        maxLength={3000}
                        onChange={(ev) =>
                          updateExercise(i, { notes: ev.target.value })
                        }
                      />
                    </label>
                    <p>{exercise.instructions}</p>
                  </details>
                ) : (
                  <button
                    type="button"
                    className="text-btn live-exercise-more"
                    aria-label={`More for ${exercise.name}`}
                    aria-haspopup="dialog"
                    onClick={() => setExerciseMenu(e.exerciseId)}
                  >
                    More <MoreHorizontal size={16} aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
            {historyFor === e.exerciseId && (
              <Modal
                title={
                  comparisonFor?.exerciseId === e.exerciseId
                    ? `${exercise.name} · Set ${comparisonFor.index + 1}`
                    : `${exercise.name} history`
                }
                className="workout-history-modal"
                onClose={() => {
                  setHistoryFor(null);
                  setComparisonFor(null);
                }}
              >
                {lastSession &&
                  comparisonFor?.exerciseId === e.exerciseId &&
                  (() => {
                    const before = prev[comparisonFor.index];
                    const current = e.sets[comparisonFor.index];
                    const load = (row: SetEntry) =>
                      timed
                        ? `${row.duration ?? 0} sec`
                        : `${exerciseLoadLabel(row.weight, exerciseUnit, exercise)} × ${row.reps}`;
                    return (
                      <div
                        className="set-comparison"
                        aria-label="Set comparison"
                      >
                        <div>
                          <span>
                            Last ·{" "}
                            {new Date(
                              lastSession.workout.completedAt,
                            ).toLocaleDateString(undefined, {
                              month: "short",
                              day: "numeric",
                            })}
                          </span>
                          <strong>
                            {before ? load(before) : "No matching set"}
                          </strong>
                        </div>
                        <div>
                          <span>This session</span>
                          <strong>
                            {current?.done ? load(current) : "Not logged yet"}
                          </strong>
                        </div>
                        {before && current?.done && !timed && (
                          <p>
                            {current.weight === before.weight
                              ? `${current.reps - before.reps > 0 ? "+" : ""}${current.reps - before.reps} ${Math.abs(current.reps - before.reps) === 1 ? "rep" : "reps"} at the same load`
                              : `${current.weight > before.weight ? "+" : ""}${num(toDisplay(current.weight - before.weight, exerciseUnit), 2)} ${unitLabel(exerciseUnit)} load change · ${current.reps - before.reps > 0 ? "+" : ""}${current.reps - before.reps} ${Math.abs(current.reps - before.reps) === 1 ? "rep" : "reps"}`}
                          </p>
                        )}
                      </div>
                    );
                  })()}
                {lastSession ? (
                  <LastSessionPreview
                    expanded
                    session={lastSession}
                    exercise={exercise}
                    unit={exerciseUnit}
                  />
                ) : (
                  <p className="fineprint">
                    No previous session for this exercise at this gym.
                  </p>
                )}
              </Modal>
            )}
          </section>
        );
      })}
      {manual && d.routineId && (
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
            <ChevronDown size={16} />
          </button>
          <div id={suggestionsPanelId} hidden={!suggestionsOpen}>
            {suggestionsOpen && suggestionContent}
          </div>
        </section>
      )}
      {!manual && suggestionsOpen && (
        <Modal
          title="Exercise suggestions"
          className="session-suggestions-modal"
          onClose={() => setSuggestionsFor(null)}
        >
          {suggestionContent}
        </Modal>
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
      {setMenuRow && setMenuName && (
        <Modal
          title={`${setMenuName} · Set ${setMenuIndex + 1}`}
          className="workout-set-sheet"
          onClose={() => setSetMenu(null)}
        >
          <label className="workout-set-type">
            Set type
            <select
              value={setMenuRow.kind}
              onChange={(event) =>
                set(
                  setMenuExerciseIndex,
                  setMenuIndex,
                  "kind",
                  event.target.value,
                )
              }
            >
              {setKinds.map((kind) => (
                <option key={kind.value} value={kind.value}>
                  {kind.label}
                </option>
              ))}
            </select>
          </label>
          {setMenuRow.done && nextUnloggedSet >= 0 && (
            <button
              type="button"
              className="workout-set-action"
              onClick={() => {
                const nextId = setMenuExercise.sets[nextUnloggedSet].id;
                enter(
                  setMenuExerciseIndex,
                  nextUnloggedSet,
                  "weight",
                  setMenuRow.weight,
                );
                setSetMenu(null);
                requestAnimationFrame(() =>
                  document
                    .getElementById(`entry-${nextId}`)
                    ?.querySelector<HTMLSelectElement>(
                      ".live-rep-picker > select",
                    )
                    ?.focus(),
                );
              }}
            >
              <ArrowRight size={16} aria-hidden="true" />
              Copy weight to set {nextUnloggedSet + 1}
            </button>
          )}
          {setMenuExercise.sets.length > 1 && (
            <button
              type="button"
              className="workout-set-action danger-text"
              title={`Remove ${setMenuName} set ${setMenuIndex + 1}`}
              onClick={() => {
                setSetMenu(null);
                removeSet(setMenuExerciseIndex, setMenuIndex);
              }}
            >
              <Trash2 size={16} aria-hidden="true" /> Remove set
            </button>
          )}
        </Modal>
      )}
      {picker !== null && (picker === "add" || pickerSource) && (
        <ExercisePicker
          intent={pickerSource ? "swap" : "add"}
          recentIds={recentExerciseIds(s.workouts)}
          key={pickerSource?.exerciseId ?? "add"}
          exercises={exercises}
          title={
            pickerSource
              ? `Swap ${exercises.find((e) => e.id === pickerSource.exerciseId)?.name}`
              : "Add exercises"
          }
          subtitle={
            pickerSource
              ? editing
                ? "Correct this exercise while keeping its recorded sets, weights and reps."
                : "Choose a replacement for this workout."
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
                  if (!manual && additions.length) {
                    setFocusedId(additions[0]);
                    scrollToExercise(additions[0]);
                  }
                  setPicker(null);
                  setError("");
                }
              : undefined
          }
          selectionLimit={40 - d.exercises.length}
          preferredIds={
            pickerSource
              ? s.settings.exercisePreferences?.[pickerSource.exerciseId]
                  ?.alternatives
              : undefined
          }
          onTogglePreferred={
            pickerSource
              ? (id) => {
                  const sourceId = pickerSource.exerciseId;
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
          availableEquipment={pickerSource ? availableEquipment(s) : undefined}
          initialMuscle={
            pickerSource
              ? exercises.find((e) => e.id === pickerSource.exerciseId)?.muscle
              : undefined
          }
          excludeIds={d.exercises.map((e) => e.exerciseId)}
          onCreate={chooseExercise}
          createLabel={pickerSource ? "Create & swap" : "Create & add"}
          onClose={() => setPicker(null)}
          onSelect={chooseExercise}
        />
      )}
      {pendingSwap && pendingSource && (
        <Modal
          title="Replace logged exercise?"
          onClose={() => setPendingSwap(null)}
          footer={
            <div className="modal-actions live-swap-confirm-actions">
              <button
                type="button"
                className="btn secondary"
                onClick={() => setPendingSwap(null)}
              >
                Keep exercise
              </button>
              <button
                type="button"
                className="btn danger"
                onClick={() => {
                  const index = d.exercises.indexOf(pendingSource);
                  try {
                    applySwap(index, pendingSwap.choice, true);
                    setError("");
                  } catch (error) {
                    setError(
                      error instanceof Error
                        ? error.message
                        : "Unable to swap this exercise.",
                    );
                  }
                  setPendingSwap(null);
                }}
              >
                Replace exercise
              </button>
            </div>
          }
        >
          <p className="instruction-text">
            Replacing{" "}
            {exercises.find((item) => item.id === pendingSource.exerciseId)
              ?.name ?? "this exercise"}{" "}
            removes its logged sets from this workout.
          </p>
        </Modal>
      )}
      {!manual && (
        <div
          className="workout-finish-banner session-action-bar"
          role="region"
          aria-label="Workout completion"
        >
          {allSets.length > 0 && (
            <div
              className="session-progress"
              role="progressbar"
              aria-label="Workout sets completed"
              aria-valuemin={0}
              aria-valuemax={allSets.length}
              aria-valuenow={completed}
            >
              <span
                style={{ width: `${(completed / allSets.length) * 100}%` }}
              />
            </div>
          )}
          <div className="session-action-feedback">
            {liveUndo ? (
              undoControl
            ) : d.autoRest && d.restEndsAt && completed < allSets.length ? (
              <WorkoutRest
                endsAt={d.restEndsAt}
                onSkip={() => onChange({ ...d, restEndsAt: 0 })}
                fallback={finishCount}
              />
            ) : (
              finishCount
            )}
          </div>
          <div className="session-end-actions">
            <button
              type="button"
              className={
                completed
                  ? "text-btn session-stop"
                  : "btn secondary danger-text session-stop"
              }
              aria-label="Stop workout"
              onClick={onCancel}
            >
              {completed ? "Stop" : "Stop workout"}
            </button>
            {completed > 0 && (
              <button
                className="btn primary session-finish"
                aria-label="Finish workout"
                onClick={finish}
              >
                Finish
              </button>
            )}
          </div>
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
