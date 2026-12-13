"use client";
import ManualEntryActions from "./manual-entry-actions";
import { performanceEligible } from "@/lib/workout-context";
import ExerciseVisual from "./exercise-visual";
import { exercisePriority } from "@/lib/routine-priority";
import type { User } from "./auth-screen";
import HistorySessionRow from "./history-session-row";
import SearchField from "./search-field";
import BodyweightStrength from "./bodyweight-strength";
import type { TrainingPeriod } from "@/lib/training-overview";
import TrainingAnalytics from "./training-analytics";
import WeeklySetPlan from "./weekly-set-plan";
import ProgressOverview from "./progress-overview";
import PairedTrend from "./paired-trend";
import { planningFor, nextPlannedSession, rotationOrder } from "@/lib/planning";
import WorkCapacity from "./exercise-performance";
import { sessionPerformance } from "@/lib/session-performance";
import { qualifiesForStrength } from "@/lib/strength-sets";
import ProgressFocus from "./progress-focus";
import { exerciseLoadLabel, exerciseLoadConvention } from "@/lib/exercise-load";
import { repRangeBests } from "@/lib/rep-range-bests";
import RepRangeBestCards from "./rep-range-bests";
import MachineSetupEditor, { MachineSetupSummary } from "./machine-setup";
import { supportsMachineSetup } from "@/lib/machine-setups";
import { useState, useRef, useEffect, useMemo, useId } from "react";
import { useViewState } from "./view-memory";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Copy,
  Dumbbell,
  Footprints,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  Ruler,
  Trash2,
  TrendingUp,
  Trophy,
  Repeat2,
  Share2,
  Upload,
  X,
} from "lucide-react";
import { getReportUnit, unitLabel, toDisplayDistance } from "@/lib/units";
import type { AppState, Exercise, Routine, Workout } from "@/lib/model";
import { uid } from "@/lib/model";
import {
  e1rm,
  localDate,
  toDisplay,
  volume,
  workSets,
  weekStart,
} from "@/lib/training";
import { Chart, Empty, Modal, num, SectionTitle } from "./ui";
import {
  matchesExercise,
  exerciseSearchRank,
  exerciseSearchMatch,
} from "@/lib/exercise-search";
import { useWorkoutPosition } from "./use-workout-position";
import { workoutResumeSummary } from "@/lib/workout-resume";
import { FIVE_DAY_SPLIT } from "@/lib/flexible-routines";
import { equipmentTypes, muscleGroups } from "@/lib/model";
import { records, weeklyVolumes } from "./dashboard";
import TrainingGoals from "./training-goals";
import { StepsCard } from "./daily-steps";
import Pagination from "./pagination";
import { TrainingCalendar } from "./training-calendar";
export function RoutinesView({
  state: s,
  exercises,
  start,
  edit,
  remove,
  copy,
  onSplit,
  onVariations,
  onPrograms,
  onShare,
  onImport,
  onEmpty,
  onLog,
  onDiscardEntry,
  onExercises,
  onPlan,
  onPlanDay,
  onHistory,
  onShort,
}: {
  state: AppState;
  exercises: Exercise[];
  start: (id: string, plannedSessionId?: string) => void;
  onEmpty: () => void;
  onLog: () => void;
  onDiscardEntry: () => void;
  onExercises: () => void;
  onPlan: () => void;
  onPlanDay: (date: string) => void;
  onHistory: (id: string) => void;
  onShort: (id: string) => void;
  edit: (r?: Routine) => void;
  remove: (r: Routine) => void;
  copy: (r: Routine) => void;
  onSplit: () => void;
  onVariations: (routineId: string) => void;
  onPrograms: () => void;
  onShare: (routine: Routine) => void;
  onImport: (file: File) => void;
}) {
  const importFile = useRef<HTMLInputElement>(null);
  const cursor = useWorkoutPosition(s.draft);
  const resume = workoutResumeSummary(s.draft, exercises, cursor.position);
  const [tools, setTools] = useState(false);
  const order = rotationOrder(s.routines, planningFor(s));
  const planned = nextPlannedSession(s);
  const pos = Math.max(
    0,
    order.findIndex((r) => r.id === planned?.routine.id),
  );
  const queue = order.slice(pos).concat(order.slice(0, pos));
  const next = !s.draft && s.routines.find((r) => r.id === planned?.routine.id);
  const previewRef = useRef<HTMLDetailsElement>(null);
  const featuredId = next ? next.id : undefined;
  useEffect(() => {
    if (previewRef.current)
      previewRef.current.open = window.matchMedia(
        "(min-width: 1050px)",
      ).matches;
  }, [featuredId]);
  const scheduled = queue.length
    ? queue
    : s.routines.filter((r) => r.days.length);
  const primary = scheduled.length ? scheduled : s.routines;
  const ordered =
    next && !queue.length && primary.includes(next)
      ? primary
          .slice(primary.indexOf(next))
          .concat(primary.slice(0, primary.indexOf(next)))
      : primary;
  const upcoming = ordered.filter((r) => r !== next);
  const others = s.routines.filter((r) => !primary.includes(r) && r !== next);
  const last =
    next &&
    s.workouts
      .filter((w) => !w.sample && w.routineId === next.id)
      .sort((a, b) => b.completedAt.localeCompare(a.completedAt))[0];
  const routineCard = (r: Routine, index: number) => {
    const featured = r === next;
    const sets = r.exercises.reduce((sum, e) => sum + e.sets, 0);
    const meta = (
      <span className="launch-meta">
        {r.exercises.length}{" "}
        {r.exercises.length === 1 ? "exercise" : "exercises"} · {sets}{" "}
        {sets === 1 ? "set" : "sets"}
        {featured &&
          last &&
          last.durationRecorded !== false &&
          last.duration >= 60 && (
            <> · Last time {Math.round(last.duration / 60)} min</>
          )}
      </span>
    );
    return (
      <article
        className={featured ? "launch-feature" : "launch-item"}
        key={r.id}
      >
        {featured && (
          <>
            <div className="launch-label">
              {queue.length ? "Next in rotation" : "Next session"}{" "}
              {queue.length ? (
                <Repeat2 size={17} />
              ) : (
                <CalendarDays size={17} />
              )}
            </div>
            <h2>{r.name}</h2>
            {meta}
            <button
              className="btn primary launch-start"
              onClick={() => start(r.id, planned?.id)}
            >
              <Play size={16} />
              Start workout
            </button>
          </>
        )}
        <details
          className="launch-preview"
          ref={featured ? previewRef : undefined}
        >
          <summary aria-label={featured ? "Preview " + r.name : r.name}>
            {featured ? (
              <>
                <span>Preview</span>
                <span>Hide</span>
              </>
            ) : (
              <>
                <span className="launch-number">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span>
                  <strong>{r.name}</strong>
                  {meta}
                </span>
                <ChevronRight size={16} />
              </>
            )}
          </summary>
          <div className="routine-options">
            {!featured && !s.draft && (
              <button
                className="btn secondary launch-other"
                onClick={() => start(r.id)}
              >
                <Play size={15} />
                Start {r.name}
              </button>
            )}
            {r.exercises.length > 0 && (
              <div className="routine-preview">
                {r.exercises.map((entry, index) => {
                  const exercise = exercises.find(
                    (item) => item.id === entry.exerciseId,
                  );
                  return (
                    <div key={entry.exerciseId}>
                      <span>
                        {exercise?.name ?? "Saved exercise"}
                        <small className="routine-priority">
                          {exercisePriority(entry, exercise, index) ===
                          "essential"
                            ? "Essential"
                            : "Optional"}
                        </small>
                      </span>
                      <b>
                        {exercise?.tracking === "cardio"
                          ? entry.duration
                            ? `${num(entry.duration / 60)} min target`
                            : "Time & distance"
                          : entry.duration
                            ? `${entry.sets} holds · ${entry.duration} sec`
                            : `${entry.sets} × ${entry.repMin}–${entry.repMax}`}
                      </b>
                    </div>
                  );
                })}
              </div>
            )}
            {r.description && <p>{r.description}</p>}
            <div className="routine-secondary-tools">
              <button
                className="text-btn routine-edit"
                aria-label={`Edit ${r.name}`}
                onClick={() => edit(r)}
              >
                <Pencil size={14} /> Edit routine
              </button>
              {r.exercises.length > 0 && (
                <button className="text-btn" onClick={() => onShort(r.id)}>
                  <Clock3 size={15} /> Short workout
                </button>
              )}
              <button className="text-btn" onClick={() => onHistory(r.id)}>
                Version history
              </button>
            </div>
            <button
              className="routine-variations-link"
              onClick={() => onVariations(r.id)}
            >
              <Copy size={15} />
              {r.variations?.length
                ? `${r.variations.length} saved variations`
                : "Create a variation"}
              <ArrowRight size={14} />
            </button>
            <div className="routine-card-footer">
              <button
                className="btn secondary danger-text"
                aria-label={`Delete ${r.name}`}
                onClick={() => remove(r)}
              >
                <Trash2 size={14} /> Delete
              </button>
              <button
                className="icon-btn"
                aria-label={`Share ${r.name}`}
                onClick={() => onShare(r)}
              >
                <Share2 size={17} />
              </button>
              <button
                className="icon-btn"
                aria-label={`Duplicate ${r.name}`}
                onClick={() => copy(r)}
              >
                <Copy size={17} />
              </button>
            </div>
          </div>
        </details>
      </article>
    );
  };
  return (
    <>
      <div className="intro-row workout-hub-heading">
        <div>
          <h1>
            <span className="hub-mobile-title">Workout</span>
            <span className="hub-desktop-title">Workout</span>
            <span className="green-dot">.</span>
          </h1>
        </div>
        <div className="hub-routine-actions">
          <button
            className="btn secondary"
            aria-label="Create routine"
            onClick={() => edit()}
          >
            <Plus size={16} />
            Routine
          </button>
          <button
            className="icon-btn"
            aria-label="Routine tools"
            onClick={() => setTools(true)}
          >
            <MoreHorizontal size={22} />
          </button>
        </div>
      </div>
      <div className="launch-layout">
        <div className="launch-actions">
          {next && routineCard(next, 0)}
          {s.draft && (
            <section className="launch-resume">
              <div className="launch-label">In progress</div>
              <h2>{s.draft.name}</h2>
              {resume && (
                <p className="launch-meta">
                  {resume.label} · {resume.completed}/{resume.total} sets logged
                </p>
              )}
              <button className="btn primary" onClick={onEmpty}>
                <Play size={16} />
                Resume workout
              </button>
            </section>
          )}
          <div className="launch-pair">
            {!s.draft && (
              <button
                className={next ? "btn secondary" : "btn primary"}
                onClick={onEmpty}
                aria-label="Start empty workout"
              >
                <Plus size={16} />
                Start empty
              </button>
            )}
            <ManualEntryActions
              draft={s.manualDraft}
              onOpen={onLog}
              onDiscard={onDiscardEntry}
            />
          </div>
          {!queue.length && (
            <div className="launch-calendar">
              <TrainingCalendar
                state={s}
                day={onPlanDay}
                onEdit={onPlan}
                compact
                vertical
              />
            </div>
          )}
        </div>
        <div className="launch-library">
          <div className="launch-heading">
            <h2>
              {next && upcoming.length
                ? queue.length
                  ? "Up next"
                  : "Other routines"
                : "My routines"}
            </h2>
            <button className="text-btn" onClick={onPlan}>
              {queue.length ? "Edit rotation" : "Edit plan"}
              <ChevronRight size={15} />
            </button>
          </div>
          {!!upcoming.length && (
            <div className="launch-list">
              {upcoming.map((r, i) => routineCard(r, i + (next ? 1 : 0)))}
            </div>
          )}
          {!s.routines.length && (
            <button className="btn secondary" onClick={() => edit()}>
              <Plus size={16} />
              Create your first routine
            </button>
          )}
          {!!others.length && (
            <details className="routine-library">
              <summary>Other routines ({others.length})</summary>
              <div className="launch-list">{others.map(routineCard)}</div>
            </details>
          )}
          <button className="btn secondary" onClick={onExercises}>
            <Dumbbell size={16} />
            Exercise library
          </button>
        </div>
      </div>
      <input
        ref={importFile}
        type="file"
        accept=".json,application/json"
        hidden
        aria-label="Routine file"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onImport(file);
          e.target.value = "";
        }}
      />
      {tools && (
        <Modal title="Routine tools" onClose={() => setTools(false)}>
          <div className="history-menu-actions">
            <button
              className="btn secondary"
              onClick={() => {
                setTools(false);
                onPrograms();
              }}
            >
              <CalendarDays size={16} />
              Programs
            </button>
            <button
              className="btn secondary"
              onClick={() => {
                setTools(false);
                importFile.current?.click();
              }}
            >
              <Upload size={16} />
              Import routine
            </button>
            {!FIVE_DAY_SPLIT.every((spec) =>
              s.routines.some(
                (r) => r.name.trim().toLowerCase() === spec.name.toLowerCase(),
              ),
            ) && (
              <button
                className="btn secondary"
                onClick={() => {
                  setTools(false);
                  onSplit();
                }}
              >
                Set up five-day split
              </button>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
export function ExercisesView({
  exercises,
  detail,
  create,
  gymEquipment,
  recentIds,
  pageSize = 12,
}: {
  exercises: Exercise[];
  detail: (e: Exercise) => void;
  create: () => void;
  gymEquipment?: Exercise["equipment"][];
  recentIds: string[];
  pageSize?: number;
}) {
  const [q, setQ] = useViewState("library-query", ""),
    [pageIndex, setPageIndex] = useViewState("library-page", 0),
    [muscle, setMuscle] = useViewState("library-muscle", "All muscles"),
    [equipment, setEquipment] = useViewState(
      "library-equipment",
      "All equipment",
    );
  const [myGym, setMyGym] = useViewState("library-my-gym", false);
  const [recentOnly, setRecentOnly] = useViewState("library-recent", false);
  const byRecency = new Map(recentIds.map((id, index) => [id, index]));
  const gymFiltered = myGym && gymEquipment !== undefined;
  const recentFiltered = recentOnly && recentIds.length > 0;
  function clearFilters() {
    setQ("");
    setMuscle("All muscles");
    setEquipment("All equipment");
    setMyGym(false);
    setRecentOnly(false);
    setPageIndex(0);
  }
  const filtered = exercises
    .filter(
      (e) =>
        matchesExercise(e, q) &&
        (muscle === "All muscles" || e.muscle === muscle) &&
        (equipment === "All equipment" || e.equipment === equipment) &&
        (!gymFiltered ||
          e.equipment === "Bodyweight" ||
          e.equipment === "None" ||
          gymEquipment.includes(e.equipment)) &&
        (!recentFiltered || byRecency.has(e.id)),
    )
    .sort(
      (a, b) =>
        exerciseSearchRank(a, q) - exerciseSearchRank(b, q) ||
        (recentFiltered ? byRecency.get(a.id)! - byRecency.get(b.id)! : 0),
    );
  const list = useRef<HTMLDivElement>(null);
  const page = Math.min(
    pageIndex,
    Math.max(0, Math.ceil(filtered.length / pageSize) - 1),
  );
  return (
    <div className="exercise-library">
      <div className="intro-row exercise-library-heading">
        <div>
          <h1>
            Exercises<span className="green-dot">.</span>
          </h1>
        </div>
        <button className="btn primary" onClick={create}>
          <Plus size={17} />
          Custom exercise
        </button>
      </div>
      <div className="filter-row exercise-filters exercise-library-search">
        <SearchField
          label="Search movements"
          placeholder="Search movements…"
          value={q}
          onChange={(value) => {
            setQ(value);
            setPageIndex(0);
          }}
        />
        <select
          aria-label="Primary muscle"
          value={muscle}
          onChange={(e) => {
            setMuscle(e.target.value);
            setPageIndex(0);
          }}
        >
          {["All muscles", ...muscleGroups].map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
        <select
          aria-label="Equipment"
          value={equipment}
          onChange={(e) => {
            setEquipment(e.target.value);
            setPageIndex(0);
          }}
        >
          {["All equipment", ...equipmentTypes].map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </div>
      <div className="exercise-library-scope">
        {gymEquipment && (
          <button
            type="button"
            className="text-btn library-scope-button"
            aria-pressed={gymFiltered}
            onClick={() => {
              setMyGym(!myGym);
              setPageIndex(0);
            }}
          >
            My gym
          </button>
        )}
        {recentIds.length > 0 && (
          <button
            type="button"
            className="text-btn library-scope-button"
            aria-pressed={recentFiltered}
            onClick={() => {
              setRecentOnly(!recentOnly);
              setPageIndex(0);
            }}
          >
            Recently used
          </button>
        )}
        <span role="status">
          {filtered.length} {filtered.length === 1 ? "exercise" : "exercises"}
        </span>
      </div>
      {(q.trim() ||
        muscle !== "All muscles" ||
        equipment !== "All equipment") && (
        <div
          className="active-exercise-filters"
          role="group"
          aria-label="Active exercise filters"
        >
          {[
            ...(q.trim()
              ? [{ label: `Search: ${q.trim()}`, clear: () => setQ("") }]
              : []),
            ...(muscle !== "All muscles"
              ? [{ label: muscle, clear: () => setMuscle("All muscles") }]
              : []),
            ...(equipment !== "All equipment"
              ? [
                  {
                    label: equipment,
                    clear: () => setEquipment("All equipment"),
                  },
                ]
              : []),
          ].map((filter) => (
            <button
              key={filter.label}
              className="filter-chip"
              type="button"
              aria-label={`Remove filter: ${filter.label}`}
              onClick={() => {
                filter.clear();
                setPageIndex(0);
              }}
            >
              <span>{filter.label}</span>
              <X size={13} />
            </button>
          ))}
          <button className="text-btn" type="button" onClick={clearFilters}>
            Clear all
          </button>
        </div>
      )}
      <div className="exercise-grid" ref={list}>
        {filtered.slice(page * pageSize, (page + 1) * pageSize).map((e) => (
          <button
            key={e.id}
            className="card library-exercise"
            onClick={() => detail(e)}
          >
            <span className={"library-art muscle-" + e.muscle.toLowerCase()}>
              <ExerciseVisual exercise={e} size={36} />
            </span>
            <div>
              <h3>{e.name}</h3>
              <p>
                {e.muscle} <i>·</i> {e.equipment}
              </p>
              {e.custom && <small className="custom-tag">CUSTOM</small>}
              {q.trim() && exerciseSearchMatch(e, q) !== "exact" && (
                <small className="exercise-search-hint">
                  {exerciseSearchMatch(e, q) === "close"
                    ? "Close name match"
                    : "Common name match"}
                </small>
              )}
            </div>
            <ArrowUpRight size={17} />
          </button>
        ))}
      </div>
      <Pagination
        page={page}
        size={pageSize}
        total={filtered.length}
        label="Exercise pages"
        onPage={(next) => {
          setPageIndex(next);
          list.current?.scrollIntoView({ block: "start", behavior: "instant" });
        }}
      />
      {!filtered.length && (
        <Empty
          title="Let’s try a different movement"
          text="Adjust your search or filters, or create a custom exercise."
          action={
            <button className="btn secondary" onClick={clearFilters}>
              Reset exercise filters
            </button>
          }
        />
      )}
    </div>
  );
}
export { default as HistoryView } from "./history-view";
export { default as WorkoutDetail } from "./workout-detail";
export function ProgressView({
  state: s,
  initialTab = "overview",
  exercises,
  onMeasurement,
  onGoals,
  onBodyProgress,
  onSteps,
  onInsights,
  onWorkout,
}: {
  state: AppState;
  initialTab?: "overview" | "strength";
  onInsights: (period?: TrainingPeriod) => void;
  onWorkout: (workout: Workout) => void;
  exercises: Exercise[];
  onMeasurement: (history?: boolean) => void;
  onGoals: (goals: NonNullable<AppState["goals"]>) => void;
  onBodyProgress: () => void;
  onSteps: (view?: "log" | "trends") => void;
}) {
  const [period, setPeriod] = useViewState<TrainingPeriod>(
    "progress-period",
    28,
  );
  const [tab, setTab] = useState<
    "overview" | "strength" | "muscles" | "activity"
  >(initialTab);
  const tabId = useId();
  const [workOpen, setWorkOpen] = useState(false);
  const logged = exercises.filter((e) =>
    s.workouts.some((w) => w.exercises.some((x) => x.exerciseId === e.id)),
  );
  const [selected, setSelected] = useViewState(
      "progress-lift",
      logged[0]?.id ?? "bench",
    ),
    [weeks, setWeeks] = useViewState("progress-weeks", 8);
  const data = weeklyVolumes(s, weeks);
  const cardioSelected =
    exercises.find((e) => e.id === selected)?.tracking === "cardio";
  const cardioTrend = [...s.workouts]
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt))
    .flatMap((w) => {
      const intervals = w.exercises
        .find((e) => e.exerciseId === selected && e.tracking === "cardio")
        ?.sets.filter((row) => row.done && (row.duration ?? 0) > 0);
      return intervals?.length
        ? [
            {
              label: new Date(w.startedAt).toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
              }),
              minutes:
                intervals.reduce((n, row) => n + (row.duration ?? 0), 0) / 60,
              distance: intervals.reduce(
                (n, row) => n + (row.distance ?? 0),
                0,
              ),
            },
          ]
        : [];
    })
    .slice(-12);
  const lift = s.workouts
    .filter(performanceEligible)
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt))
    .flatMap((w) => {
      const sets = w.exercises
        .find((e) => e.exerciseId === selected)
        ?.sets.filter(qualifiesForStrength);
      return sets?.length
        ? [
            {
              label: new Date(w.startedAt).toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
              }),
              v: Math.max(
                ...sets.map((x) =>
                  toDisplay(e1rm(x.weight, x.reps), getReportUnit(s.settings)),
                ),
              ),
            },
          ]
        : [];
    })
    .slice(-12);
  const recs = records(
    {
      ...s,
      workouts: s.workouts.filter(
        (w) =>
          !w.sample &&
          Date.parse(w.completedAt) <= Date.now() &&
          Date.parse(w.startedAt) <= Date.now(),
      ),
    },
    exercises,
  );
  const repBests = useMemo(
    () => repRangeBests(s.workouts, exercises),
    [s.workouts, exercises],
  );
  return (
    <div className="progress-page">
      <div className="progress-heading-row">
        <div className="intro-row progress-intro">
          <div>
            <h1>
              <span className="progress-desktop-title">
                Progress<span className="green-dot">.</span>
              </span>
              <span className="progress-mobile-title">Progress</span>
            </h1>
          </div>
          <div className="tool-actions">
            <button
              className="btn secondary progress-measurements"
              aria-label="Measurements & photos"
              title="Measurements & photos"
              onClick={onBodyProgress}
            >
              <Ruler size={18} />
              <span>Measurements & photos</span>
            </button>
          </div>
        </div>
        <div
          className="progress-range"
          role="group"
          aria-label="Progress controls"
        >
          {tab !== "strength" && (
            <select
              id="progress-period"
              aria-label="Training comparison period"
              value={period}
              onChange={(event) =>
                setPeriod(Number(event.target.value) as TrainingPeriod)
              }
            >
              <option value={7}>Last 7 days</option>
              <option value={28}>Last 4 weeks</option>
              <option value={84}>Last 12 weeks</option>
              <option value={365}>Last year</option>
            </select>
          )}
          {
            <button
              className="btn secondary progress-quick-weight"
              onClick={() => onMeasurement()}
            >
              <Plus size={15} /> Log weight
            </button>
          }
        </div>
      </div>
      <div
        className="progress-tabs"
        role="tablist"
        aria-label="Progress sections"
      >
        {(["overview", "strength", "muscles", "activity"] as const).map(
          (name, index, tabs) => (
            <button
              key={name}
              role="tab"
              id={`${tabId}-${name}`}
              aria-controls={`${tabId}-panel-${name}`}
              aria-selected={tab === name}
              tabIndex={tab === name ? 0 : -1}
              onClick={() => setTab(name)}
              onKeyDown={(event) => {
                const next =
                  event.key === "ArrowRight"
                    ? (index + 1) % tabs.length
                    : event.key === "ArrowLeft"
                      ? (index + tabs.length - 1) % tabs.length
                      : event.key === "Home"
                        ? 0
                        : event.key === "End"
                          ? tabs.length - 1
                          : null;
                if (next === null) return;
                event.preventDefault();
                setTab(tabs[next]);
                document.getElementById(`${tabId}-${tabs[next]}`)?.focus();
              }}
            >
              {name[0].toUpperCase() + name.slice(1)}
            </button>
          ),
        )}
      </div>
      {tab === "overview" && (
        <section
          role="tabpanel"
          id={`${tabId}-panel-overview`}
          aria-labelledby={`${tabId}-overview`}
          tabIndex={0}
        >
          <ProgressOverview
            key={period}
            state={s}
            exercises={exercises}
            period={period}
            onWorkout={onWorkout}
            onSelect={(next) => {
              if (next === "activity") setWorkOpen(true);
              setTab(next);
            }}
          />

          <WeeklySetPlan state={s} exercises={exercises} />
          <details className="progress-overview-insights">
            <summary>Training insights</summary>
            <ProgressFocus
              state={s}
              exercises={exercises}
              period={period}
              compact
              onReview={() => onInsights(period)}
            />
          </details>
          <details className="progress-goals">
            <summary>Goals</summary>
            <TrainingGoals state={s} exercises={exercises} onChange={onGoals} />
          </details>
          <button className="text-btn" onClick={() => onSteps("trends")}>
            <Footprints size={15} /> Steps & trends
          </button>
        </section>
      )}
      {tab === "strength" && (
        <section
          role="tabpanel"
          id={`${tabId}-panel-strength`}
          aria-labelledby={`${tabId}-strength`}
          tabIndex={0}
        >
          <PairedTrend state={s} exercises={exercises} />
          <div className="pt-tools">
            <button className="text-btn" onClick={() => onMeasurement(true)}>
              Edit weight history
            </button>
          </div>
          <details className="pt-more">
            <summary>Detailed chart, injury flags &amp; work capacity</summary>
            <BodyweightStrength
              state={s}
              exercises={exercises}
              onLog={() => onMeasurement()}
              onEntries={() => onMeasurement(true)}
              onMeasures={onBodyProgress}
            />
          </details>
        </section>
      )}
      {tab === "muscles" && (
        <section
          role="tabpanel"
          id={`${tabId}-panel-muscles`}
          aria-labelledby={`${tabId}-muscles`}
          tabIndex={0}
        >
          <TrainingAnalytics
            state={s}
            exercises={exercises}
            period={period}
            view="muscles"
          />
        </section>
      )}
      {tab === "activity" && (
        <section
          role="tabpanel"
          id={`${tabId}-panel-activity`}
          aria-labelledby={`${tabId}-activity`}
          tabIndex={0}
        >
          <TrainingAnalytics
            state={s}
            exercises={exercises}
            period={period}
            view="activity"
          />
          <details
            className="progress-work-capacity"
            open={workOpen}
            onToggle={(event) => setWorkOpen(event.currentTarget.open)}
          >
            <summary>Work capacity</summary>
            <WorkCapacity
              state={s}
              exercises={exercises}
              records={sessionPerformance(s, exercises)}
              days={period}
              unit={getReportUnit(s.settings)}
            />
          </details>
          <StepsCard
            state={s}
            compact
            onLog={() => onSteps()}
            onInsights={() => onSteps("trends")}
          />
          <details className="exercise-progress-details">
            <summary>Exercise trends, records & bodyweight</summary>
            <div className="analytics-grid">
              <section className="card">
                <div className="card-heading">
                  <div>
                    <h3>
                      {cardioSelected
                        ? "Cardio, over time"
                        : "Strength, over time"}
                    </h3>
                    <p>
                      {cardioSelected
                        ? "Logged duration · minutes"
                        : `Estimated one-rep max · ${unitLabel(getReportUnit(s.settings))}`}
                    </p>
                  </div>
                  <select
                    aria-label="Choose lift for progress"
                    value={selected}
                    onChange={(e) => setSelected(e.target.value)}
                  >
                    {(logged.length ? logged : exercises).map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name}
                      </option>
                    ))}
                  </select>
                </div>
                {cardioSelected ? (
                  cardioTrend.length ? (
                    <>
                      <div className="chart-total">
                        {num(cardioTrend.at(-1)!.minutes, 2)}
                        <small>minutes in the latest session</small>
                      </div>
                      <Chart
                        values={cardioTrend.map((x) => x.minutes)}
                        labels={cardioTrend.map((x) => x.label)}
                        unit="min"
                      />
                      <div className="cardio-report-total">
                        {num(
                          toDisplayDistance(
                            cardioTrend.reduce((n, x) => n + x.distance, 0),
                            s.settings.distanceUnit ?? "km",
                          ),
                          2,
                        )}{" "}
                        {s.settings.distanceUnit ?? "km"} logged across these
                        sessions
                      </div>
                    </>
                  ) : (
                    <Empty
                      title="Your cardio starts here"
                      text="Log time for this activity to see its trend."
                    />
                  )
                ) : lift.length ? (
                  <>
                    <div className="chart-total">
                      {num(lift.at(-1)!.v, 1)}
                      <small>
                        {unitLabel(getReportUnit(s.settings))} estimated 1RM
                      </small>
                    </div>
                    <Chart
                      values={lift.map((x) => x.v)}
                      labels={lift.map((x) => x.label)}
                      unit={unitLabel(getReportUnit(s.settings))}
                    />
                  </>
                ) : (
                  <Empty
                    title="Build your baseline"
                    text="Log a weighted working set of 1–12 reps to see your strength trend."
                  />
                )}
                <p className="fineprint">
                  {cardioSelected
                    ? "Time and distance come from your recorded intervals. Equipment estimates may vary; compare consistent activities and devices."
                    : "Epley estimate from working sets of 1–12 reps. An estimate for tracking trends, not a tested maximum."}
                </p>
              </section>
              <section className="card">
                <div className="card-heading">
                  <div>
                    <h3>Volume adds up</h3>
                    <p>
                      Working-set load × reps ·{" "}
                      {unitLabel(getReportUnit(s.settings))}
                    </p>
                  </div>
                  <select
                    value={weeks}
                    aria-label="Volume chart period"
                    onChange={(e) => setWeeks(+e.target.value)}
                  >
                    {[4, 8, 12].map((n) => (
                      <option key={n} value={n}>
                        Last {n} weeks
                      </option>
                    ))}
                  </select>
                </div>
                <div className="chart-total">
                  {num(data.reduce((n, x) => n + x.value, 0))}
                  <small>
                    {unitLabel(getReportUnit(s.settings))} across {weeks} weeks
                  </small>
                </div>
                <Chart
                  values={data.map((x) => x.value)}
                  labels={data.map((x) => x.label)}
                  unit={unitLabel(getReportUnit(s.settings))}
                />
              </section>
            </div>
            <div className="strength-records">
              <section className="card">
                <div className="card-heading">
                  <div>
                    <h3>Your personal bests</h3>
                    <p>Recorded working sets · 5, 8 and 10 rep bests.</p>
                  </div>
                  <Trophy size={20} />
                </div>
                {!recs.length ? (
                  <Empty
                    title="Your next best is waiting"
                    text="Every new movement you log creates a starting point."
                  />
                ) : (
                  <div
                    className="pr-table"
                    tabIndex={0}
                    role="region"
                    aria-label="Personal records"
                  >
                    {recs.map((r) => (
                      <article className="pr-record" key={r.exercise.id}>
                        <div className="pr-record-heading">
                          <span className="trophy-icon">
                            <Trophy size={16} />
                          </span>
                          <strong>
                            {r.exercise.name}
                            <small>
                              {new Date(r.date).toLocaleDateString(undefined, {
                                month: "short",
                                day: "numeric",
                              })}
                            </small>
                          </strong>
                          <b>
                            {exerciseLoadLabel(
                              r.weight,
                              getReportUnit(s.settings),
                              r.exercise,
                            )}
                            <small> × {r.reps}</small>
                          </b>
                        </div>
                        <RepRangeBestCards
                          exercise={r.exercise}
                          records={repBests[r.exercise.id]}
                          unit={getReportUnit(s.settings)}
                        />
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </details>
        </section>
      )}
    </div>
  );
}
export function ExerciseDetail({
  exercise: e,
  state: s,
  onClose,
  onPreferences,
}: {
  exercise: Exercise;
  state: AppState;
  onClose: () => void;
  onPreferences?: (patch: Partial<AppState["settings"]>) => void;
}) {
  const [setupEditing, setSetupEditing] = useState(false);
  const bests = useMemo(
    () => repRangeBests(s.workouts, [e])[e.id],
    [s.workouts, e],
  );
  const sessions = [...s.workouts]
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    .filter((w) => w.exercises.some((x) => x.exerciseId === e.id));
  return (
    <Modal
      title={e.name}
      subtitle={`${e.muscle} · ${e.equipment}`}
      onClose={onClose}
      focusableBody
    >
      <div className="exercise-detail-art">
        <ExerciseVisual exercise={e} size={72} />
        <span>{e.muscle.toUpperCase()}</span>
      </div>
      <h3>Keep the movement intentional.</h3>
      <p className="instruction-text">
        {e.instructions ||
          "Use a controlled, comfortable range and maintain a consistent setup."}
      </p>
      <div className="detail-guideline">
        {e.tracking === "cardio"
          ? "Log moving time in minutes and optional distance in km or miles. Time and distance are tracked separately from lifting volume."
          : `${exerciseLoadConvention(e)?.hint} For unilateral exercises, log reps per side.`}
      </div>
      {onPreferences && supportsMachineSetup(e) && (
        <MachineSetupSummary
          state={s}
          exercise={e}
          unit={s.settings.unit}
          gymId={s.settings.activeGymId}
          onEdit={() => setSetupEditing(true)}
        />
      )}
      {e.tracking !== "cardio" && !e.timed && (
        <section className="exercise-rep-records">
          <h3>Best sets by rep count</h3>
          <p className="fineprint">
            Actual sets at exactly 5, 8 or 10 reps. Warm-ups, sample and
            pain-limited sessions excluded.
          </p>
          <RepRangeBestCards
            exercise={e}
            records={bests}
            unit={getReportUnit(s.settings)}
          />
        </section>
      )}
      {setupEditing && onPreferences && (
        <MachineSetupEditor
          state={s}
          exercise={e}
          unit={s.settings.unit}
          gymId={s.settings.activeGymId}
          onPreferences={onPreferences}
          onClose={() => setSetupEditing(false)}
        />
      )}
      <h3 className="mt">
        Your recent work ·{" "}
        {e.tracking === "cardio"
          ? `minutes / ${s.settings.distanceUnit ?? "km"}`
          : unitLabel(getReportUnit(s.settings))}
      </h3>
      {sessions.length ? (
        sessions.slice(0, 5).map((w) => (
          <div key={w.id} className="exercise-history-row">
            <span>
              {new Date(w.startedAt).toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
              })}
              <small>{w.name}</small>
            </span>
            <b>
              {w.exercises
                .find((x) => x.exerciseId === e.id)
                ?.sets.filter((x) => x.done && x.kind !== "warmup")
                .map((x) =>
                  e.tracking === "cardio"
                    ? `${num((x.duration ?? 0) / 60, 2)} min${x.distance ? ` · ${num(toDisplayDistance(x.distance, s.settings.distanceUnit ?? "km"), 2)} ${s.settings.distanceUnit ?? "km"}` : ""}`
                    : x.duration &&
                        w.exercises.find((item) => item.exerciseId === e.id)
                          ?.target?.duration
                      ? `${num(x.duration)} sec hold`
                      : `${exerciseLoadLabel(x.weight, getReportUnit(s.settings), e)} × ${x.reps}`,
                )
                .join(" · ")}
            </b>
          </div>
        ))
      ) : (
        <p className="muted">
          You haven’t logged this movement yet. A new starting point awaits.
        </p>
      )}
    </Modal>
  );
}
