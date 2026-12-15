"use client";
import { recentExerciseIds } from "@/lib/recent-exercises";
import { preserveInjuryContext } from "@/lib/workout-context";
import {
  saveRoutineVersion,
  restoreRoutineLineup,
} from "@/lib/routine-history";
import { shortWorkout } from "@/lib/short-workout";
import RoutineHistory from "./routine-history";
import ShortWorkout from "./short-workout";
import FinishRecap from "./finish-recap";
import { serverFetch } from "@/lib/network";
import {
  mergeTrainingStates,
  sameState,
  type SyncChoices,
} from "@/lib/sync-merge";
import { pendingSyncSummary } from "@/lib/sync-summary";
import {
  matchesExercise,
  exerciseSearchRank,
  exerciseSearchMatch,
} from "@/lib/exercise-search";
import SyncDetails from "./sync-details";
import {
  changeWorkoutDraft,
  commitCompletedWorkout,
  recoverWorkoutIdentities,
} from "@/lib/workout-persistence";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { ViewMemoryProvider } from "./view-memory";
import {
  ArrowRight,
  BarChart3,
  Check,
  CheckCheck,
  ChevronRight,
  CloudCheck,
  CloudOff,
  Dumbbell,
  FlaskConical,
  History,
  Home,
  LayoutGrid,
  LoaderCircle,
  LogOut,
  Menu,
  Play,
  Plus,
  Search,
  Settings as SettingsIcon,
  ShieldCheck,
  TrendingUp,
  X,
  NotebookPen,
  UserRound,
} from "lucide-react";
import {
  type AppState,
  type ManualDraft,
  type Routine,
  type Workout,
  type Exercise,
  uid,
  stateSchema,
  workoutSchema,
} from "@/lib/model";
import { EXERCISES } from "@/lib/exercises";
import {
  demoState,
  localDate,
  makeDraft,
  toKg,
  toDisplay,
  validateReferences,
  volume,
  workSets,
} from "@/lib/training";
import AuthScreen, { type User } from "./auth-screen";
import Avatar from "./avatar";
import { useTheme } from "./use-theme";
import ProfileView from "./profile-view";
import AppUpdate from "./app-update";
import { BodyweightDialog } from "./bodyweight-strength";
import {
  saveLocalProfile,
  pendingDeviceCopies,
  readLocalProfile,
  clearLocalProfiles,
  reconcileProfile,
  prepareOfflineShell,
  type LocalProfile,
  saveSyncRecovery,
  readSyncRecovery,
} from "@/lib/offline-store";
import SyncConflict from "./sync-conflict";
import Dashboard from "./dashboard";
import RoutineExchange from "./routine-exchange";
import {
  importSharedRoutine,
  parseSharedRoutine,
  type SharedRoutine,
} from "@/lib/routine-sharing";
import TrainingInsights from "./training-insights";
import type { FocusPeriod } from "@/lib/training-focus";
import { startSuggestedSession, type SuggestedLineup } from "@/lib/insights";
import { TrainingDay, WeeklyPlanEditor } from "./training-calendar";
import { applyWeeklyPlan, buildPlan, planningFor } from "@/lib/planning";
import { CustomExercise, RoutineEditor } from "./editors";
import {
  ExerciseDetail,
  ExercisesView,
  HistoryView,
  ProgressView,
  RoutinesView,
  WorkoutDetail,
} from "./views";
import WorkoutLogger from "./workout";
import {
  addExerciseToLibrary,
  createSessionExercise,
} from "@/lib/custom-exercises";
import { APP_NAME } from "@/lib/brand";
import ManualWorkout from "./manual-workout";
import { createManualDraft, hasManualEntry } from "@/lib/manual-workouts";
import SplitSetup from "./split-setup";
import { applyFiveDaySplit, routineFromWorkout } from "@/lib/flexible-routines";
import Settings from "./settings";
import WorkspaceBreadcrumb from "./workspace-breadcrumb";
import DailySteps from "./daily-steps";
import { VariationChooser, VariationManager } from "./routine-variations";
import { saveVariation, variationTemplate } from "@/lib/training-upgrades";
import PlateCalculator from "./plate-calculator";
import HistoryImport from "./history-import";
import { applyHistoryImport } from "@/lib/history-import";
import { Mark, Modal, num } from "./ui";
import WorkoutEdit from "./workout-edit";
import { useIOSLiveActivity } from "./ios-live-activity";
import WorkoutShareCard from "./workout-share-card";
import ProgramBuilder from "./program-builder";
import BodyProgress from "./body-progress";
import { applyProgramDraft } from "@/lib/programs";
import {
  editWorkoutDraft,
  trashWorkout,
  restoreWorkout,
  undoWorkoutCorrection,
} from "@/lib/workout-history";
import {
  normalizeUnits,
  updatePreferences,
  getSessionUnit,
  unitLabel,
} from "@/lib/units";
type Popup =
  | { type: "routine"; routine?: Routine }
  | { type: "routine-history"; routineId: string }
  | { type: "short-workout" }
  | { type: "exercise"; exercise: Exercise }
  | { type: "custom" }
  | { type: "variations"; routineId: string }
  | { type: "variation-editor"; routineId: string; routine: Routine }
  | {
      type: "choose-lineup";
      routineId: string;
      plannedSessionId?: string;
      shortMode?: boolean;
    }
  | { type: "plates" }
  | { type: "history-import" }
  | { type: "programs" }
  | { type: "body-progress" }
  | { type: "recently-deleted" }
  | { type: "workout-card"; workout: Workout }
  | { type: "share-routine"; routineId: string }
  | { type: "import-routine"; data: SharedRoutine }
  | {
      type: "detail";
      workout: Workout;
      insightContext?: {
        routineId: string;
        lineup: SuggestedLineup;
        view: "focus" | "session" | "patterns";
        focusPeriod?: FocusPeriod;
      };
    }
  | {
      type: "confirm";
      title: string;
      text: string;
      action: () => void;
      danger?: boolean;
      actionLabel?: string;
    }
  | { type: "day"; date: string }
  | { type: "weekly-plan" }
  | {
      type: "insights";
      routineId?: string;
      lineup?: SuggestedLineup;
      view?: "focus" | "session" | "patterns";
      focusPeriod?: FocusPeriod;
    }
  | { type: "split-setup" }
  | { type: "measurement"; history?: boolean }
  | { type: "workout-options" }
  | { type: "password" }
  | { type: "steps"; view?: "log" | "trends"; history?: boolean }
  | { type: "device-signout"; copies: LocalProfile[] }
  | { type: "search" }
  | { type: "summary"; workout: Workout; fromHome?: boolean }
  | null;
const navigation = [
  { id: "overview", name: "Home", icon: Home },
  { id: "routines", name: "Workout", icon: LayoutGrid },
  { id: "exercises", name: "Exercises", icon: Dumbbell },
  { id: "history", name: "History", icon: History },
  { id: "progress", name: "Progress", icon: BarChart3 },
  { id: "profile", name: "Profile", icon: UserRound },
];
type StateConflict = { state: AppState; version: number; baseState?: AppState };
export default function Forma() {
  const [user, setUser] = useState<User | null>(null),
    [canRegister, setCanRegister] = useState(false),
    [authentik, setAuthentik] = useState(false),
    [needsPassword, setNeedsPassword] = useState(false),
    [loading, setLoading] = useState(true),
    [fatal, setFatal] = useState(""),
    [state, setState] = useState<AppState | null>(null),
    [blankEntry, setBlankEntry] = useState<ManualDraft | null>(null),
    [page, setPage] = useState("overview"),
    [popup, setPopup] = useState<Popup>(null),
    [toast, setToast] = useState(""),
    [sync, setSync] = useState("saved"),
    [syncError, setSyncError] = useState(""),
    [menu, setMenu] = useState(false),
    [isMobile, setIsMobile] = useState(false),
    [query, setQuery] = useState("");
  const sidebarRef = useRef<HTMLElement>(null);
  const [syncDetails, setSyncDetails] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const syncedAt = useRef<string | null>(null);
  const [savedCorrection, setSavedCorrection] = useState<{
    before: Workout;
    after: Workout;
  } | null>(null);
  const markSynced = useCallback(() => {
    syncedAt.current = new Date().toISOString();
    setLastSyncedAt(syncedAt.current);
  }, []);
  useTheme(state?.settings.theme, !!state);
  const current = useRef<AppState | null>(null),
    version = useRef(0),
    dirty = useRef(false),
    saving = useRef(false),
    blocked = useRef(false),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null),
    loadedUser = useRef<string | null>(null);
  const localOwner = useRef<User | null>(null),
    localDurable = useRef(false);
  const serverBase = useRef<{
    userId: string;
    version: number;
    state: AppState;
  } | null>(null);
  const authBlocked = useRef(false);
  const refreshing = useRef(false);
  const checkConnection = useRef<(() => void) | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);
  const conflictRef = useRef<StateConflict | null>(null);
  const [conflict, setConflict] = useState<StateConflict | null>(null);
  const [showConflict, setShowConflict] = useState(false),
    [offlineReady, setOfflineReady] = useState(false),
    [offlineDataReady, setOfflineDataReady] = useState(false),
    [offlinePreparing, setOfflinePreparing] = useState(true),
    [offlineIssue, setOfflineIssue] = useState(""),
    [deviceIssue, setDeviceIssue] = useState("");
  const [resolvingSync, setResolvingSync] = useState(false);
  const resolvingSyncRef = useRef(false);
  const [reviewError, setReviewError] = useState("");
  const [hasSyncRecovery, setHasSyncRecovery] = useState(false);
  useEffect(() => {
    let active = true;
    setHasSyncRecovery(false);
    if (user?.id)
      void readSyncRecovery(user.id)
        .then((copy) => {
          if (active) setHasSyncRecovery(!!copy);
        })
        .catch(() => {});
    return () => {
      active = false;
    };
  }, [user?.id]);
  const persistLocal = useCallback(
    async (
      snapshot: AppState,
      baseVersion: number,
      pending: boolean,
      owner = localOwner.current,
    ) => {
      if (!owner) return false;
      try {
        await saveLocalProfile({
          user: owner,
          state: snapshot,
          baseVersion,
          ...(serverBase.current?.userId === owner.id &&
          serverBase.current.version === baseVersion
            ? { baseState: serverBase.current.state }
            : {}),
          pending,
          savedAt: new Date().toISOString(),
          ...(syncedAt.current ? { syncedAt: syncedAt.current } : {}),
        });
        if (
          current.current === snapshot &&
          localOwner.current?.id === owner.id
        ) {
          localDurable.current = true;
          setOfflineDataReady(true);
          setDeviceIssue("");
          if (pending && !navigator.onLine && !authBlocked.current)
            setSync("local");
        }
        return true;
      } catch {
        if (current.current === snapshot) {
          localDurable.current = false;
          setOfflineDataReady(false);
          setDeviceIssue(
            "This browser could not save a device copy. Keep this tab open until the server saves, or export a backup.",
          );
          if (!navigator.onLine) setSync("error");
        }
        return false;
      }
    },
    [],
  );
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    [],
  );
  const notify = (message: string, duration = 5000) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(message);
    toastTimer.current = setTimeout(() => setToast(""), duration);
  };
  const flush = useCallback(
    async function persist(background = false): Promise<boolean> {
      if (!current.current || !dirty.current) return true;
      if (!loadedUser.current || authBlocked.current) return false;
      if (saving.current || conflictRef.current) return false;
      saving.current = true;
      const snapshot = current.current,
        ownerId = loadedUser.current;
      const localSave = persistLocal(snapshot, version.current, true);
      setSync("saving");
      try {
        if (!navigator.onLine) {
          await localSave;
          blocked.current = true;
          setSync(localDurable.current ? "local" : "error");
          return false;
        }
        const payload = JSON.stringify({
          state: snapshot,
          version: version.current,
          ownerId,
        });
        const response = await serverFetch("/api/state", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: payload,
          // Browsers cap all pending keepalive bodies at 64 KiB.
          keepalive:
            background && new TextEncoder().encode(payload).length < 60000,
        });
        const body = await response.json();
        if (loadedUser.current !== ownerId) return false;
        if (response.status === 401) {
          authBlocked.current = true;
          setNeedsAuth(true);
        }
        if (response.status === 409) {
          const latest = await serverFetch("/api/state", { cache: "no-store" });
          const remote = await latest.json();
          if (latest.ok && remote.ownerId === loadedUser.current) {
            if (loadedUser.current !== ownerId) return false;
            const base =
              serverBase.current?.userId === ownerId &&
              serverBase.current.version === version.current
                ? serverBase.current.state
                : undefined;
            const value: StateConflict = {
              state: stateSchema.parse(remote.state),
              version: remote.version,
              ...(base ? { baseState: base } : {}),
            };
            if (current.current) {
              const merged = mergeTrainingStates(
                base,
                current.current,
                value.state,
              );
              if (!merged.conflicts.length) {
                serverBase.current = {
                  userId: ownerId,
                  version: value.version,
                  state: value.state,
                };
                version.current = value.version;
                current.current = merged.state;
                setState(merged.state);
                dirty.current = !sameState(merged.state, value.state);
                blocked.current = false;
                await persistLocal(merged.state, value.version, dirty.current);
                setSync(dirty.current ? "saving" : "saved");
                setSyncError("");
                return !dirty.current;
              }
            }
            conflictRef.current = value;
            setConflict(value);
            setShowConflict(true);
          }
        }
        if (!response.ok)
          throw Object.assign(
            new Error(
              body.error ?? "Your server could not save these changes.",
            ),
            { status: response.status },
          );
        serverBase.current = {
          userId: ownerId,
          version: body.version,
          state: snapshot,
        };
        version.current = body.version;
        dirty.current = current.current !== snapshot;
        blocked.current = false;
        markSynced();
        await persistLocal(current.current!, version.current, dirty.current);
        setSync(dirty.current ? "saving" : "saved");
        setSyncError("");
        return true;
      } catch (error) {
        await localSave;
        if (loadedUser.current !== ownerId) return false;
        blocked.current = true;
        const status = (error as { status?: number }).status;
        setSync(
          (!status || status >= 500) && localDurable.current
            ? "local"
            : "error",
        );
        setSyncError(
          error instanceof Error
            ? error.message
            : "Unable to reach your server.",
        );
        return false;
      } finally {
        saving.current = false;
        if (dirty.current && !blocked.current && !conflictRef.current) {
          if (document.visibilityState === "hidden") void persist(true);
          else timer.current = setTimeout(() => void persist(), 200);
        }
      }
    },
    [persistLocal, markSynced],
  );
  function update(fn: (s: AppState) => AppState) {
    if (!current.current) return;
    const changed = recoverWorkoutIdentities(fn(current.current));
    if (changed === current.current) return;
    const next = normalizeUnits(
      changed.planning
        ? changed
        : { ...changed, planning: planningFor(changed) },
    );
    current.current = next;
    setState(next);
    dirty.current = true;
    localDurable.current = false;
    void persistLocal(next, version.current, true);
    blocked.current = !!conflictRef.current;
    setSync(authBlocked.current ? "error" : "saving");
    if (timer.current) clearTimeout(timer.current);
    if (!blocked.current) timer.current = setTimeout(() => void flush(), 650);
  }
  const restoreDevice = useCallback(
    (profile: LocalProfile) => {
      const initialized = normalizeUnits(
        profile.state.planning
          ? profile.state
          : { ...profile.state, planning: planningFor(profile.state) },
      );
      localOwner.current = profile.user;
      syncedAt.current = profile.syncedAt ?? null;
      setLastSyncedAt(syncedAt.current);
      loadedUser.current = profile.user.id;
      current.current = initialized;
      version.current = profile.baseVersion;
      const baseline =
        profile.baseState ?? (!profile.pending ? profile.state : undefined);
      serverBase.current = baseline
        ? {
            userId: profile.user.id,
            version: profile.baseVersion,
            state: baseline,
          }
        : null;
      dirty.current = profile.pending || initialized !== profile.state;
      localDurable.current = true;
      setOfflineDataReady(true);
      blocked.current = true;
      setUser(profile.user);
      setState(initialized);
      setSync("local");
      setFatal("");
      setLoading(false);
      if (dirty.current)
        void persistLocal(initialized, version.current, true, profile.user);
    },
    [persistLocal],
  );
  const load = useCallback(
    async (owner: User) => {
      let local: LocalProfile | undefined;
      try {
        local = await readLocalProfile(owner.id).catch(() => undefined);
        syncedAt.current = local?.syncedAt ?? null;
        setLastSyncedAt(syncedAt.current);
        const response = await serverFetch("/api/state", { cache: "no-store" });
        const remote = await response.json();
        if (!response.ok) throw new Error(remote.error);
        if (remote.ownerId !== owner.id)
          throw new Error(
            "Your signed-in account changed. Sign in again before syncing this device.",
          );
        remote.state = stateSchema.parse(remote.state);
        const choice = reconcileProfile(remote, local, owner.id),
          initialized = normalizeUnits(
            choice.state.planning
              ? choice.state
              : { ...choice.state, planning: planningFor(choice.state) },
          );
        localOwner.current = owner;
        loadedUser.current = owner.id;
        current.current = initialized;
        setState(initialized);
        version.current = choice.version;
        const baseline = choice.conflict ? local?.baseState : remote.state;
        serverBase.current = baseline
          ? { userId: owner.id, version: choice.version, state: baseline }
          : null;
        authBlocked.current = false;
        setNeedsAuth(false);
        setUser(owner);
        dirty.current = choice.pending || initialized !== choice.state;
        blocked.current = choice.conflict;
        localDurable.current = false;
        if (choice.conflict) {
          const review = {
            ...remote,
            ...(local?.baseState ? { baseState: local.baseState } : {}),
          };
          conflictRef.current = review;
          setConflict(review);
          setShowConflict(true);
        } else {
          conflictRef.current = null;
          setConflict(null);
        }
        setSync(choice.conflict ? "error" : dirty.current ? "saving" : "saved");
        if (!dirty.current && !choice.conflict) markSynced();
        setFatal("");
        await persistLocal(initialized, version.current, dirty.current, owner);
        if (dirty.current && !choice.conflict)
          timer.current = setTimeout(() => void flush(), 650);
      } catch (error) {
        if (local) restoreDevice(local);
        else
          setFatal(
            error instanceof Error
              ? error.message
              : "Unable to load your training.",
          );
      } finally {
        setLoading(false);
      }
    },
    [flush, persistLocal, restoreDevice, markSynced],
  );
  async function resolveConflict(choice: "local" | "remote" | SyncChoices) {
    const review = conflictRef.current,
      device = current.current,
      owner = loadedUser.current;
    if (!review || !device || !owner || resolvingSyncRef.current) return;
    setReviewError("");
    const complete = typeof choice === "string" ? choice : choice.$complete;
    const source = complete === "local" ? device : review.state;
    const merged = mergeTrainingStates(
      complete ? source : review.baseState,
      complete ? source : device,
      complete ? source : review.state,
      choice,
    );
    if (
      typeof choice !== "string" &&
      (merged.structural ||
        merged.changes.some((change) => !choice[change.key]))
    ) {
      setReviewError("Choose a save for each difference before continuing.");
      return;
    }
    const next = preserveInjuryContext(merged.state, review.state);
    resolvingSyncRef.current = true;
    setResolvingSync(true);
    try {
      await saveSyncRecovery(owner, {
        createdAt: new Date().toISOString(),
        local: device,
        remote: review.state,
        version: review.version,
      });
      if (
        current.current !== device ||
        conflictRef.current !== review ||
        loadedUser.current !== owner
      ) {
        setReviewError(
          "A save changed while you were reviewing. Check the updated choices and try again.",
        );
        return;
      }
      setHasSyncRecovery(true);
      version.current = review.version;
      serverBase.current = {
        userId: owner,
        version: review.version,
        state: review.state,
      };
      conflictRef.current = null;
      setConflict(null);
      setShowConflict(false);
      blocked.current = false;
      current.current = next;
      setState(next);
      dirty.current = !sameState(next, review.state);
      setSync(dirty.current ? "saving" : "saved");
      setSyncError("");
      setPopup(null);
      void persistLocal(next, review.version, dirty.current);
      if (dirty.current) void flush();
      notify(
        complete
          ? "Complete copy selected. Previous copies are saved on this device."
          : "Your sync choices are saved. Other entries were kept.",
      );
    } catch {
      setReviewError(
        "The recovery copy could not be saved on this device. Nothing was replaced. Download both copies below and try again after freeing device storage.",
      );
    } finally {
      resolvingSyncRef.current = false;
      setResolvingSync(false);
    }
  }
  useEffect(() => {
    void prepareOfflineShell().then((ready) => {
      setOfflineReady(ready);
      setOfflinePreparing(false);
    });
    void serverFetch("/api/auth/session", { cache: "no-store" }, 3500)
      .then(async (response) => {
        if (!response.ok) throw new Error("Unable to check your session.");
        const body = await response.json();
        setCanRegister(body.canRegister);
        setAuthentik(body.authentik === true);
        setNeedsPassword(body.needsPassword === true);
        if (body.user) return load(body.user);
        const local = await readLocalProfile().catch(() => undefined);
        if (local) {
          restoreDevice(local);
          authBlocked.current = true;
          setNeedsAuth(true);
          setSync("error");
          setSyncError(
            "Your workouts are available on this device. Sign in to resume syncing.",
          );
          return;
        }
        setLoading(false);
      })
      .catch(async () => {
        const local = await readLocalProfile().catch(() => undefined);
        if (local) restoreDevice(local);
        else {
          setFatal(
            `No offline workout copy is saved in this app yet. Turn Tailscale on, open this same Home Screen app or browser, and sign in once to prepare offline workouts.`,
          );
          setLoading(false);
        }
      });
  }, [load, restoreDevice]);
  useEffect(() => {
    const saveBeforeLeaving = () => {
      if (timer.current) clearTimeout(timer.current);
      void flush(true);
    };
    const visibility = () => {
      if (document.visibilityState === "hidden") saveBeforeLeaving();
      else void focus();
    };
    const leave = (e: BeforeUnloadEvent) => {
      if (dirty.current && !localDurable.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setPopup({ type: "search" });
      }
    };
    const focus = async () => {
      if (
        !loadedUser.current ||
        saving.current ||
        conflictRef.current ||
        authBlocked.current ||
        !navigator.onLine ||
        refreshing.current
      )
        return;
      if (dirty.current) {
        blocked.current = false;
        void flush();
        return;
      }
      refreshing.current = true;
      const ownerId = loadedUser.current;
      try {
        const r = await serverFetch("/api/state", {
          cache: "no-store",
          headers: { "If-None-Match": `"${ownerId}:${version.current}"` },
        });
        if (loadedUser.current !== ownerId) return;
        if (r.status === 401) {
          authBlocked.current = true;
          setNeedsAuth(true);
          setSync("error");
          setSyncError("Sign in to sync the changes saved on this device.");
          return;
        }
        if (!r.ok && r.status !== 304) return;
        const b = r.status === 304
          ? { ownerId, version: version.current }
          : await r.json();
        if (loadedUser.current !== ownerId) return;
        if (b.ownerId !== loadedUser.current) {
          blocked.current = true;
          authBlocked.current = true;
          setNeedsAuth(true);
          setSync("error");
          setSyncError(
            "Your signed-in account changed. Sign in again to sync this device.",
          );
          return;
        }
        if (
          !dirty.current &&
          !saving.current &&
          b.version !== version.current
        ) {
          b.state = stateSchema.parse(b.state);
          serverBase.current = {
            userId: loadedUser.current,
            version: b.version,
            state: b.state,
          };
          current.current = b.state;
          setState(b.state);
          version.current = b.version;
          void persistLocal(b.state, b.version, false);
        }
        if (!dirty.current && !saving.current) {
          blocked.current = false;
          markSynced();
          void persistLocal(current.current!, version.current, false);
          setSync("saved");
          setSyncError("");
        }
      } catch {
        if (localDurable.current) setSync("local");
      } finally {
        refreshing.current = false;
      }
    };
    checkConnection.current = () => void focus();
    const retry = window.setInterval(() => {
      if (document.visibilityState === "visible") void focus();
    }, 15000);
    window.addEventListener("beforeunload", leave);
    window.addEventListener("pagehide", saveBeforeLeaving);
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("keydown", key);
    window.addEventListener("focus", focus);
    window.addEventListener("online", focus);
    return () => {
      clearInterval(retry);
      checkConnection.current = null;
      window.removeEventListener("beforeunload", leave);
      window.removeEventListener("pagehide", saveBeforeLeaving);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("keydown", key);
      window.removeEventListener("focus", focus);
      window.removeEventListener("online", focus);
    };
  }, [flush, persistLocal]);
  useEffect(() => {
    if (!("BroadcastChannel" in window)) return;
    const channel = new BroadcastChannel("replog-account");
    channel.onmessage = (event) => {
      if (event.data?.type !== "signed-out") return;
      try {
        sessionStorage.removeItem("replog-active-user");
      } catch {}
      if (timer.current) clearTimeout(timer.current);
      current.current = null;
      localOwner.current = null;
      loadedUser.current = null;
      serverBase.current = null;
      authBlocked.current = false;
      setNeedsAuth(false);
      dirty.current = false;
      localDurable.current = false;
      setOfflineDataReady(false);
      conflictRef.current = null;
      setConflict(null);
      setPopup(null);
      setUser(null);
      setBlankEntry(null);
      setState(null);
    };
    return () => channel.close();
  }, []);
  useEffect(() => {
    const media = window.matchMedia("(max-width:760px)");
    const sync = () => {
      setIsMobile(media.matches);
      if (!media.matches) setMenu(false);
    };
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  useEffect(() => {
    const viewport = window.visualViewport;
    const root = document.documentElement;
    const refresh = () => {
      // A pinch zoom is intentional; only fit the keyboard's unscaled viewport.
      const zoomed = (viewport?.scale ?? 1) > 1.05;
      const height = zoomed
        ? window.innerHeight
        : (viewport?.height ?? window.innerHeight);
      const top = zoomed ? 0 : (viewport?.offsetTop ?? 0);
      root.style.setProperty("--visual-height", `${height}px`);
      root.style.setProperty("--visual-top", `${top}px`);
      root.style.setProperty(
        "--keyboard-inset",
        `${Math.max(0, window.innerHeight - height - top)}px`,
      );
      const editing = document.activeElement?.matches(
        "input,textarea,select,[contenteditable=true]",
      );
      root.classList.toggle(
        "keyboard-open",
        !zoomed &&
          !!viewport &&
          window.innerHeight - height > 100 &&
          (!!editing || root.classList.contains("keyboard-open")),
      );
    };
    refresh();
    viewport?.addEventListener("resize", refresh);
    viewport?.addEventListener("scroll", refresh);
    window.addEventListener("resize", refresh);
    document.addEventListener("focusin", refresh);
    document.addEventListener("focusout", refresh);
    return () => {
      viewport?.removeEventListener("resize", refresh);
      viewport?.removeEventListener("scroll", refresh);
      window.removeEventListener("resize", refresh);
      document.removeEventListener("focusin", refresh);
      document.removeEventListener("focusout", refresh);
      root.classList.remove("keyboard-open");
      root.style.removeProperty("--visual-height");
      root.style.removeProperty("--visual-top");
      root.style.removeProperty("--keyboard-inset");
    };
  }, []);
  useEffect(() => {
    if (!menu || !isMobile) return;
    const opener = document.querySelector<HTMLButtonElement>(
      '[aria-label="Open navigation"]',
    );
    const items = () =>
      Array.from(
        sidebarRef.current?.querySelectorAll<HTMLElement>(
          "a[href],button:not(:disabled)",
        ) ?? [],
      ).filter((e) => e.getClientRects().length);
    const oldOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    items()[0]?.focus({ preventScroll: true });
    const key = (event: KeyboardEvent) => {
      if (document.querySelector("dialog[open]")) return;
      if (event.key === "Escape") {
        event.preventDefault();
        setMenu(false);
      }
      if (event.key === "Tab") {
        const list = items(),
          first = list[0],
          last = list.at(-1);
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      document.documentElement.style.overflow = oldOverflow;
      opener?.focus({ preventScroll: true });
    };
  }, [menu, isMobile]);
  const scrollPositions = useRef<Record<string, number>>({});
  const scrollOwner = useRef<string | null>(null);
  useEffect(() => {
    if (loading || !user) return;
    const bar = document.querySelector<HTMLElement>(".bottom-nav");
    if (!bar) return;
    const updateHeight = () =>
      document.documentElement.style.setProperty(
        "--bottom-nav-height",
        `${bar.getBoundingClientRect().height}px`,
      );
    const observer = new ResizeObserver(updateHeight);
    observer.observe(bar);
    updateHeight();
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty("--bottom-nav-height");
    };
  }, [loading, user?.id]);
  useLayoutEffect(() => {
    if (scrollOwner.current !== user?.id) {
      scrollPositions.current = {};
      scrollOwner.current = user?.id ?? null;
    }
    if (!loading && user)
      window.scrollTo({
        top: scrollPositions.current[page] ?? 0,
        behavior: "instant",
      });
  }, [page, user?.id, loading]);
  const [progressStart, setProgressStart] = useState<"overview" | "strength">(
    "overview",
  );
  const [correctionSet, setCorrectionSet] = useState<string>();
  const [settingsTarget, setSettingsTarget] = useState<string>();
  const nav = (
    id: string,
    preserveToast = false,
    progressTab: "overview" | "strength" = "strength",
  ) => {
    scrollPositions.current[page] = window.scrollY;
    setCorrectionSet(undefined);
    setSettingsTarget(undefined);
    if (!preserveToast) setToast("");
    if (id === "progress" && page !== "progress") setProgressStart(progressTab);
    if (id !== "manual-workout") setBlankEntry(null);
    setPage(id);
    setMenu(false);
  };
  const exercises = [...EXERCISES, ...(state?.customExercises ?? [])];
  const [activityExercise, setActivityExercise] = useState<{
    workoutId: string;
    exerciseId?: string;
  } | null>(null);
  useIOSLiveActivity(
    !loading && (!user || !!state),
    user ? state?.draft : null,
    exercises,
    activityExercise,
    () => nav("workout"),
  );
  function start(
    id?: string,
    plannedSessionId?: string,
    variationId?: string | null,
    shortMode = false,
  ) {
    if (current.current?.draft) {
      setPopup(shortMode ? { type: "short-workout" } : null);
      nav("workout");

      return;
    }
    const planned = current.current
      ? buildPlan(current.current).sessions.find((p) =>
          plannedSessionId
            ? p.id === plannedSessionId
            : p.routineId === id &&
              p.status === "planned" &&
              p.date &&
              p.date <= localDate(),
        )
      : undefined;
    if (
      variationId === undefined &&
      !planned?.programContext &&
      current.current?.routines.find((r) => r.id === id)?.variations?.length
    ) {
      setPopup({
        type: "choose-lineup",
        routineId: id!,
        plannedSessionId,
        shortMode,
      });
      return;
    }
    update((s) => {
      const session = plannedSessionId
        ? buildPlan(s).sessions.find((p) => p.id === plannedSessionId)
        : buildPlan(s).sessions.find(
            (p) =>
              p.routineId === id &&
              p.status === "planned" &&
              p.date &&
              p.date <= localDate(),
          );
      return {
        ...s,
        draft: {
          ...applyProgramDraft(
            s,
            makeDraft(s, id, variationId ?? session?.variationId),
            session?.originalDate ?? localDate(),
          ),
          ...(session ? { plannedSessionId: session.id } : {}),
        },
      };
    });
    setPopup(shortMode ? { type: "short-workout" } : null);
    nav("workout");
  }
  function logWorkout(
    date?: string,
    routineId?: string,
    plannedSessionId?: string,
  ) {
    const s = current.current;
    if (!s) return;
    if (!hasManualEntry(s.manualDraft)) {
      const entry = createManualDraft(s, { date, routineId, plannedSessionId });
      if (hasManualEntry(entry))
        update((prev) => ({ ...prev, manualDraft: entry }));
      else setBlankEntry(entry);
    } else if (date || routineId) {
      notify("Resume or discard your draft before logging another workout.");
    }
    setPopup(null);
    nav("manual-workout", Boolean(date || routineId));
  }
  // Keep an untouched form local to this screen. Start syncing on the first edit,
  // including when the first exercise is created in the library.
  function updateEntry(change: (s: AppState) => AppState) {
    update((s) => {
      if (!blankEntry) return change(s);
      if (hasManualEntry(s.manualDraft)) {
        return s.manualDraft.id === blankEntry.id ? change(s) : s;
      }
      return change({ ...s, manualDraft: blankEntry });
    });
    setBlankEntry(null);
  }
  function saveManualWorkout(workout: Workout) {
    update((s) => commitCompletedWorkout(s, workout, "manualDraft"));
    nav("history");
    setPopup({ type: "summary", workout });
  }
  function loadDemo() {
    update((s) => demoState(s));
    notify("Sample workouts added. Remove them any time in Settings.");
  }
  function removeDemo() {
    update((s) => ({ ...s, workouts: s.workouts.filter((w) => !w.sample) }));
    notify("Sample workouts removed.");
  }
  function finish() {
    const d = current.current?.draft;
    if (!d) return;
    if (!d.name.trim()) {
      return "Give your workout a name before finishing.";
    }
    const w: Workout = {
      ...d,
      name: d.name.trim(),
      completedAt: new Date().toISOString(),
      duration: Math.max(
        0,
        Math.round((Date.now() - new Date(d.startedAt).getTime()) / 1000),
      ),
      exercises: d.exercises
        .filter((e) => e.sets.some((s) => s.done))
        .map((e) => ({ ...e, sets: e.sets.filter((s) => s.done) })),
    };
    if (!w.exercises.length)
      return "Enter a weight for a set, or a duration for cardio.";
    const validated = workoutSchema.safeParse(w);
    if (!validated.success) {
      return validated.error.issues[0].message;
    }
    try {
      update((s) => commitCompletedWorkout(s, validated.data, "draft"));
    } catch (error) {
      return error instanceof Error
        ? error.message
        : "Unable to finish this workout.";
    }
    nav("overview");
    setPopup({ type: "summary", workout: validated.data });
  }
  function exportData(snapshot?: AppState) {
    snapshot ??= current.current ?? undefined;
    if (!snapshot) return;
    const blob = new Blob(
      [
        JSON.stringify(
          {
            format: "replog-backup",
            exportedAt: new Date().toISOString(),
            state: snapshot,
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const a = document.createElement("a");
    const url = URL.createObjectURL(blob);
    a.href = url;
    a.download = `replog-backup-${localDate()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    notify("Training backup downloaded.");
  }
  async function importData(file: File) {
    try {
      if (file.size > 5 * 1024 * 1024)
        throw new Error("Use a backup smaller than 5 MB.");
      const b = JSON.parse(await file.text());
      if (!["replog-backup", "forma-backup"].includes(b.format))
        throw new Error("This is not a supported workout backup.");
      const imported = stateSchema.parse(b.state);
      if (
        !validateReferences(
          imported,
          EXERCISES.map((e) => e.id),
        )
      )
        throw new Error(
          "This backup has missing routine or exercise references.",
        );
      setPopup({
        type: "confirm",
        title: "Restore this training backup?",
        text: `This backup contains ${imported.workouts.length} workouts, ${imported.routines.length} routines, ${imported.measurements.length} bodyweight measurements, and ${imported.dailySteps?.length ?? 0} days of steps. It will replace your current training data. Export a backup first if you want to keep it.`,
        action: () => {
          update(() => imported);
          notify("Training backup restored.");
          nav("overview");
        },
        danger: true,
      });
    } catch (e) {
      notify(e instanceof Error ? e.message : "Unable to read this backup.");
    }
  }
  async function logout(discardOtherCopies = false) {
    if (saving.current) {
      notify("Please wait for your latest changes to save.");
      return;
    }
    if (dirty.current && !(await flush())) return;
    if (!discardOtherCopies) {
      const copies = await pendingDeviceCopies().catch(() => []);
      if (copies.length) {
        setPopup({ type: "device-signout", copies });
        return;
      }
    }
    const r = await fetch("/api/auth/logout", { method: "POST" });
    if (r.ok) {
      await clearLocalProfiles().catch(() => {});
      if ("BroadcastChannel" in window) {
        const channel = new BroadcastChannel("replog-account");
        channel.postMessage({ type: "signed-out" });
        channel.close();
      }
      localOwner.current = null;
      localDurable.current = false;
      setOfflineDataReady(false);
      conflictRef.current = null;
      setConflict(null);
      setUser(null);
      setState(null);
      current.current = null;
      loadedUser.current = null;
      serverBase.current = null;
      authBlocked.current = false;
      setNeedsAuth(false);
      dirty.current = false;
      nav("overview");
    } else notify("Could not sign out. Please try again.");
  }
  if (loading)
    return (
      <div
        className="app-load-skeleton"
        role="status"
        aria-label="Loading your training space"
        aria-busy="true"
      >
        <div className="skeleton-brand">
          <Mark />
        </div>
        <div className="skeleton-page" aria-hidden="true">
          <div className="skeleton-line skeleton-title" />
          <div className="skeleton-card skeleton-hero">
            <i />
            <i />
          </div>
          <div className="skeleton-metrics">
            {[0, 1, 2].map((key) => (
              <div className="skeleton-card" key={key}>
                <i />
                <i />
              </div>
            ))}
          </div>
          <div className="skeleton-card skeleton-week">
            <i />
            <i />
          </div>
        </div>
      </div>
    );
  if (fatal)
    return (
      <div className="loading-screen">
        <Mark />
        <p role="alert">{fatal}</p>
        <button className="btn primary" onClick={() => location.reload()}>
          Try again
        </button>
      </div>
    );
  if (!user || !state)
    return (
      <AuthScreen
        authentik={authentik}
        canRegister={canRegister}
        onLogin={(u) => {
          setLoading(true);
          void load(u);
        }}
      />
    );
  const detail = (w: Workout) => setPopup({ type: "detail", workout: w });
  const confirm = (title: string, text: string, action: () => void) =>
    setPopup({ type: "confirm", title, text, action, danger: true });
  const savedEntry = hasManualEntry(state.manualDraft)
    ? state.manualDraft
    : null;
  const entry = savedEntry ?? blankEntry ?? state.manualDraft;
  function discardEntry() {
    if (!savedEntry) return;
    const day = new Date(
      savedEntry.performedOn + "T12:00:00",
    ).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    setPopup({
      type: "confirm",
      title: "Discard draft?",
      text: `Only the unfinished “${savedEntry.name}” entry for ${day} will be deleted. Saved workouts stay in History.`,
      danger: true,
      actionLabel: "Discard draft",
      action: () => {
        if (current.current?.manualDraft !== savedEntry) {
          notify("This draft changed. Review it before discarding.");
          return;
        }
        update((s) => ({ ...s, manualDraft: null }));
        if (page === "manual-workout") nav("history");
      },
    });
  }
  const workoutSaveText =
    sync === "saved"
      ? "Saved"
      : sync === "local"
        ? "Saved on device"
        : sync === "error"
          ? "Not synced · check save status"
          : "Saving…";
  const workspaceSyncText =
    sync === "saved"
      ? "Synced"
      : sync === "local"
        ? "Saved on device"
        : sync === "error"
          ? "Changes not saved"
          : "Saving changes…";
  const workoutSaveStatus = (
    <button
      type="button"
      className={"workout-save-status " + sync}
      aria-label={`${workoutSaveText} — workout autosave and sync details`}
      onClick={() => setSyncDetails(true)}
    >
      {sync === "saved" ? (
        <CloudCheck size={14} />
      ) : sync === "saving" ? (
        <LoaderCircle size={14} className="spin" />
      ) : (
        <CloudOff size={14} />
      )}
      {workoutSaveText}
    </button>
  );
  const renderWorkoutDetail = (
    workout: Workout,
    onClose?: () => void,
  ) => (
    <WorkoutDetail
      key={workout.id}
      w={workout}
      state={state}
      exercises={exercises}
      onClose={onClose}
      onEdit={(setId) => {
        const id = workout.id;
        if (state.historyEdit && state.historyEdit.workoutId !== id)
          notify(
            "Continuing your saved workout edit. Save or discard it before editing another session.",
          );
        else if (!state.historyEdit)
          update((s) => ({
            ...s,
            historyEdit: {
              workoutId: id,
              draft: editWorkoutDraft(workout),
            },
          }));
        setPopup(null);
        nav("edit-workout");
        if (!state.historyEdit || state.historyEdit.workoutId === id)
          setCorrectionSet(setId);
      }}
      onShare={() => setPopup({ type: "workout-card", workout })}
      onDelete={() => {
        const id = workout.id;
        confirm(
          "Delete this workout?",
          "This session will move to Recently deleted. You can restore it from History.",
          () => {
            update((s) => trashWorkout(s, id));
            notify("Workout deleted.");
          },
        );
      }}
      onCopy={() => {
        if (state.draft) {
          start();
          return;
        }
        update((s) => ({
          ...s,
          draft: {
            id: uid(),
            name: workout.name,
            routineId: workout.routineId,
            unit: workout.unit ?? s.settings.unit,
            startedAt: new Date().toISOString(),
            notes: "",
            exercises: workout.exercises.map((e) => ({
              ...e,
              sets: e.sets.map((x) => ({
                ...x,
                id: uid(),
                done: false,
                rpe: null,
                entered: undefined,
              })),
            })),
          },
        }));
        setPopup(null);
        nav("workout");
      }}
      onRoutine={() => {
        setPopup({
          type: "routine",
          routine: {
            id: uid(),
            name: workout.name,
            description: "Built from a session in your training story.",
            color: "#f4dacb",
            days: [],
            exercises: workout.exercises.map((e) => {
              const sets = e.sets.filter((x) => x.kind !== "warmup");
              return {
                exerciseId: e.exerciseId,
                sets: Math.min(12, Math.max(1, sets.length)),
                repMin: Math.min(
                  ...(sets.length ? sets : e.sets).map((x) => x.reps),
                  100,
                ),
                repMax: Math.min(
                  100,
                  Math.max(...e.sets.map((x) => x.reps)),
                ),
                rest: state.settings.defaultRest,
                notes: e.notes,
                ...(e.supersetId ? { supersetId: e.supersetId } : {}),
                ...(e.tracking === "cardio"
                  ? {
                      repMin: 1,
                      repMax: 1,
                      rest: 0,
                      duration:
                        e.target?.duration ?? e.sets[0]?.duration ?? 1200,
                    }
                  : {}),
              };
            }),
          },
        });
      }}
    />
  );
  return (
    <ViewMemoryProvider
      key={user.id}
      accountId={user.id}
      className={`app-shell page-${page}${page === "workout" && state.draft ? " workout-focused" : ""}`}
    >
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <aside
        ref={sidebarRef}
        id="main-navigation"
        inert={isMobile && !menu}
        className={"sidebar " + (menu ? "mobile-open" : "")}
      >
        <a
          className="brand-link"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            nav("overview");
          }}
          aria-label={`${APP_NAME} overview`}
        >
          <Mark />
        </a>
        <span className="sidebar-label">YOUR TRAINING SPACE</span>
        <nav>
          {navigation.map((n) => (
            <button
              key={n.id}
              aria-current={page === n.id ? "page" : undefined}
              className={page === n.id ? "active" : ""}
              onClick={() => nav(n.id)}
            >
              <n.icon size={19} />
              <span>{n.name}</span>
              {page === n.id && <span className="nav-active-dot" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button
            className={page === "settings" ? "active" : ""}
            onClick={() => nav("settings")}
          >
            <SettingsIcon size={18} />
            Settings
          </button>
          <div className="sidebar-profile">
            <div>
              <strong>{user.name}</strong>
            </div>
            <button
              className="icon-btn"
              aria-label="Sign out"
              onClick={() => void logout()}
            >
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>
      {menu && (
        <button
          className="menu-scrim"
          aria-label="Close navigation"
          onClick={() => setMenu(false)}
        />
      )}
      <div className="app-main" inert={isMobile && menu}>
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="icon-btn mobile-menu"
              aria-label="Open navigation"
              aria-controls="main-navigation"
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              <Menu size={22} />
            </button>
            <button
              type="button"
              className="mobile-wordmark"
              aria-label="RepLog Home"
              onClick={() => nav("overview")}
            >
              <img
                className="mobile-brand-symbol"
                src="/app-mark.svg"
                width="28"
                height="28"
                alt=""
              />
              <span>
                {APP_NAME}
                <span className="brand-dot">.</span>
              </span>
            </button>
            <WorkspaceBreadcrumb page={page} onNavigate={nav} />
          </div>
          <div className="topbar-right">
            {state.draft && !["overview", "routines", "workout", "edit-workout", "manual-workout"].includes(page) && (
              <button
                type="button"
                className="workspace-resume"
                onClick={() => nav("workout")}
                aria-label={`Resume ${state.draft.name}`}
              >
                <Play size={14} aria-hidden="true" />
                <span>Resume</span>
              </button>
            )}
            <button
              type="button"
              className={"sync-status " + sync}
              aria-label={isMobile ? "Sync details" : `${workspaceSyncText} · Sync details`}
              title="Sync details"
              onClick={() => setSyncDetails(true)}
            >
              {sync === "saved" ? (
                <CloudCheck size={15} />
              ) : sync === "error" || sync === "local" ? (
                <CloudOff size={15} />
              ) : (
                <LoaderCircle size={15} className="spin" />
              )}
              <span>{workspaceSyncText}</span>
            </button>
            <div className="workspace-search">
              {" "}
              <button
                className="search-trigger"
                aria-label="Search workspace"
                aria-keyshortcuts="Control+K Meta+K"
                onClick={() => {
                  setQuery("");
                  setPopup({ type: "search" });
                }}
              >
                <Search size={17} />
                <span>Search workspace</span>
              </button>
              <kbd aria-hidden="true">⌘ K</kbd>
            </div>
            <button
              className={`icon-btn header-settings ${page === "settings" ? "active" : ""}`}
              aria-label="Open settings"
              title="Settings"
              onClick={() => nav("settings")}
            >
              {user.avatarVersion ? (
                <Avatar user={user} className="header-profile-avatar" />
              ) : (
                <SettingsIcon size={19} />
              )}
            </button>
          </div>
        </header>
        <main id="main" className="main-content">
          <AppUpdate
            canReload={() =>
              !popup &&
              !syncDetails &&
              !showConflict &&
              !resolvingSync &&
              !menu &&
              ![
                "workout",
                "manual-workout",
                "edit-workout",
                "settings",
              ].includes(page)
            }
            onSave={async () => {
              const snapshot = current.current;
              if (!snapshot || conflictRef.current) return false;
              const saved = await persistLocal(
                snapshot,
                version.current,
                dirty.current,
              );
              return saved && current.current === snapshot;
            }}
          />
          {syncDetails && (
            <SyncDetails
              status={sync}
              syncedAt={lastSyncedAt}
              pending={pendingSyncSummary(serverBase.current?.state, state)}
              durable={localDurable.current}
              issue={syncError}
              onClose={() => setSyncDetails(false)}
              onRecoveryExport={
                hasSyncRecovery
                  ? async (source) => {
                      const copy = await readSyncRecovery(user.id).catch(
                        () => undefined,
                      );
                      if (copy) exportData(copy[source]);
                      else notify("No recovery copy was found on this device.");
                    }
                  : undefined
              }
              onSync={() => {
                blocked.current = false;
                if (dirty.current) void flush();
                else checkConnection.current?.();
              }}
            />
          )}
          {deviceIssue && (
            <div className="sync-error" role="alert">
              <p>{deviceIssue}</p>
              <button className="text-btn" onClick={() => exportData()}>
                Export changes
              </button>
            </div>
          )}
          {conflict && (
            <div className="sync-error" role="alert">
              <div>
                <strong>A few saves need your choice.</strong>
                <p>
                  Review the different saves before syncing. Your other entries
                  are kept.
                </p>
              </div>
              <button
                className="btn secondary"
                onClick={() => setShowConflict(true)}
              >
                Review saves
              </button>
            </div>
          )}
          {sync === "local" && (
            <div className="offline-banner" role="status">
              <CloudOff size={15} aria-hidden="true" />
              <span>Server offline</span>
              <button
                className="text-btn"
                onClick={() => {
                  blocked.current = false;
                  if (dirty.current) void flush();
                  else checkConnection.current?.();
                }}
              >
                Sync now
              </button>
            </div>
          )}
          {sync === "error" && !conflict && (
            <div className="sync-error" role="alert">
              <CloudOff size={18} />
              <div>
                <strong>Sync needs attention</strong>
                <p>{syncError}</p>
              </div>
              <button
                onClick={() => {
                  if (needsAuth) {
                    loadedUser.current = null;
                    setUser(null);
                    setState(null);
                    setPopup(null);
                    return;
                  }
                  blocked.current = false;
                  void flush();
                }}
                className="btn secondary"
              >
                {needsAuth ? "Sign in to sync" : "Retry save"}
              </button>
              <button onClick={() => exportData()} className="text-btn">
                Export changes
              </button>
              {!needsAuth && (
                <button
                  className="text-btn"
                  onClick={() => {
                    setUser(null);
                    setState(null);
                    loadedUser.current = null;
                    setPopup(null);
                  }}
                >
                  Sign in again
                </button>
              )}
            </div>
          )}
          {["overview", "history", "progress"].includes(page) &&
            state.workouts.some((w) => w.sample) && (
              <div className="demo-banner">
                <FlaskConical size={15} />
                <span>Sample workouts shown.</span>
                <button onClick={removeDemo}>
                  Remove samples
                  <X size={13} />
                </button>
              </div>
            )}
          {toast && (
            <div className="toast" role="status">
              <Check size={17} />
              <span>{toast}</span>
              <button
                className="icon-btn toast-dismiss"
                aria-label="Dismiss message"
                onClick={() => setToast("")}
              >
                <X size={15} />
              </button>
              {toast.startsWith("Workout deleted.") &&
                state.deletedWorkouts?.[0] && (
                  <button
                    className="text-btn"
                    onClick={() => {
                      update((s) =>
                        restoreWorkout(s, state.deletedWorkouts![0].workout.id),
                      );
                      notify("Workout restored.");
                    }}
                  >
                    Undo deletion
                  </button>
                )}
              {toast === "Workout updated." && savedCorrection && (
                <button
                  className="text-btn"
                  onClick={() => {
                    try {
                      update((s) =>
                        undoWorkoutCorrection(
                          s,
                          savedCorrection.before,
                          savedCorrection.after,
                        ),
                      );
                      setSavedCorrection(null);
                      notify("Workout correction undone.");
                    } catch (error) {
                      notify((error as Error).message);
                    }
                  }}
                >
                  Undo edit
                </button>
              )}
            </div>
          )}
          {page === "overview" && (
            <Dashboard
              onUpdate={update}
              user={user}
              state={state}
              exercises={exercises}
              start={start}
              nav={nav}
              detail={(workout) => setPopup({ type: "summary", workout, fromHome: true })}
              day={(date) => setPopup({ type: "day", date })}
              loadDemo={loadDemo}
              editPlan={() => setPopup({ type: "weekly-plan" })}
              logWorkout={() => logWorkout()}
              onDiscardEntry={discardEntry}
              onInsights={() => nav("progress")}
              onBodyweight={(history) => setPopup({ type: "measurement", history })}
              onStrength={() => {
                scrollPositions.current.progress = 0;
                nav("progress", false, "strength");
              }}
              onSteps={(view) => setPopup({ type: "steps", view })}
            />
          )}
          {page === "routines" && (
            <RoutinesView
              onDiscardEntry={discardEntry}
              state={state}
              exercises={exercises}
              start={start}
              onHistory={(routineId) =>
                setPopup({ type: "routine-history", routineId })
              }
              onShort={(routineId) =>
                start(routineId, undefined, undefined, true)
              }
              onEmpty={() => start()}
              onLog={() => logWorkout()}
              onExercises={() => nav("exercises")}
              onPlan={() => setPopup({ type: "weekly-plan" })}
              onPlanDay={(date) => setPopup({ type: "day", date })}
              edit={(routine) => setPopup({ type: "routine", routine })}
              onSplit={() => setPopup({ type: "split-setup" })}
              onPrograms={() => setPopup({ type: "programs" })}
              onVariations={(routineId) =>
                setPopup({ type: "variations", routineId })
              }
              onShare={(routine) =>
                setPopup({ type: "share-routine", routineId: routine.id })
              }
              onImport={async (file) => {
                try {
                  if (file.size > 256 * 1024)
                    throw new Error("Use a routine file smaller than 256 KB.");
                  const data = parseSharedRoutine(await file.text());
                  setPopup({ type: "import-routine", data });
                } catch (e) {
                  notify(
                    e instanceof Error
                      ? e.message
                      : "Unable to read this routine file.",
                  );
                }
              }}
              remove={(r) =>
                confirm(
                  "Delete this routine?",
                  `“${r.name}” will be removed. Your completed workouts will remain in History.`,
                  () =>
                    update((s) => ({
                      ...s,
                      routines: s.routines.filter((x) => x.id !== r.id),
                      programs: s.programs
                        ?.map((p) => ({
                          ...p,
                          days: p.days.filter((d) => d.routineId !== r.id),
                        }))
                        .filter((p) => p.days.length > 0),
                      planning: s.planning
                        ? {
                            ...s.planning,
                            exceptions: s.planning.exceptions.filter(
                              (e) => e.routineId !== r.id,
                            ),
                          }
                        : undefined,
                    })),
                )
              }
              copy={(r) => {
                update((s) => ({
                  ...s,
                  routines: [
                    ...s.routines,
                    {
                      ...structuredClone(r),
                      id: uid(),
                      name: r.name + " (copy)",
                      days: [],
                    },
                  ],
                }));
                notify("Routine duplicated.");
              }}
            />
          )}
          {page === "exercises" && (
            <ExercisesView
              pageSize={12}
              exercises={exercises}
              recentIds={recentExerciseIds(state.workouts)}
              gymEquipment={
                state.gyms?.find((gym) => gym.id === state.settings.activeGymId)?.equipment ??
                state.settings.equipment
              }
              detail={(exercise) => setPopup({ type: "exercise", exercise })}
              create={() => setPopup({ type: "custom" })}
            />
          )}
          {page === "history" && (
            <HistoryView
              pageSize={14}
              exercises={exercises}
              state={state}
              detail={detail}
              renderDetail={renderWorkoutDetail}
              start={() => start()}
              onLog={(date) => logWorkout(date)}
              onDiscardEntry={discardEntry}
              onImport={() => setPopup({ type: "history-import" })}
              onDeleted={() => setPopup({ type: "recently-deleted" })}
              onResumeEdit={() => nav("edit-workout")}
              onStepHistory={() => setPopup({ type: "steps", history: true })}
            />
          )}
          {page === "profile" && (
            <ProfileView
              onUpdate={update}
              user={user}
              state={state}
              onSettings={(target) => {
                nav("settings");
                setSettingsTarget(target);
              }}
              onSync={() => setSyncDetails(true)}
              syncText={workspaceSyncText}
              onExport={() => exportData()}
              onAccount={() => {
                nav("settings");
                setSettingsTarget("account");
              }}
              onMeasurements={() => setPopup({ type: "body-progress" })}
              onWeight={() => setPopup({ type: "measurement" })}
            />
          )}
          {page === "progress" && (
            <ProgressView
              initialTab={progressStart}
              onWorkout={detail}
              onSteps={(view) => setPopup({ type: "steps", view })}
              state={state}
              exercises={exercises}
              onMeasurement={(history) =>
                setPopup({ type: "measurement", history })
              }
              onBodyProgress={() => setPopup({ type: "body-progress" })}
              onInsights={(focusPeriod) =>
                setPopup({ type: "insights", focusPeriod, view: "session" })
              }
              onGoals={(goals) => update((s) => ({ ...s, goals }))}
            />
          )}
          {page === "settings" && (
            <Settings
              user={user}
              target={settingsTarget}
              onProfile={(profile) => {
                if (profile.id !== loadedUser.current) return;
                const emailChanged = profile.email !== user.email;
                localOwner.current = profile;
                setUser(profile);
                if (current.current)
                  void persistLocal(
                    current.current,
                    version.current,
                    dirty.current,
                    profile,
                  );
                notify(
                  emailChanged
                    ? "Profile saved. Use your updated email to sign in. Other devices signed out."
                    : "Profile saved.",
                );
              }}
              state={state}
              onUpdate={(patch) => update((s) => updatePreferences(s, patch))}
              offlineReady={offlineReady && offlineDataReady}
              offlinePreparing={offlinePreparing}
              offlineIssue={offlineIssue || deviceIssue}
              onPrepareOffline={async () => {
                const snapshot = current.current;
                const owner = localOwner.current;
                if (!snapshot || !owner) return;
                setOfflinePreparing(true);
                setOfflineIssue("");
                try {
                  const saved = await persistLocal(
                    snapshot,
                    version.current,
                    dirty.current,
                    owner,
                  );
                  const shellReady = await prepareOfflineShell(true);
                  const copy = await readLocalProfile(owner.id);
                  const dataReady =
                    saved &&
                    !!copy &&
                    !!current.current &&
                    sameState(copy.state, current.current);
                  if (localOwner.current?.id !== owner.id) return;
                  setOfflineDataReady(dataReady);
                  setOfflineReady(shellReady);
                  if (!dataReady || !shellReady)
                    setOfflineIssue(
                      !dataReady
                        ? "Workout data could not be saved on this device. Keep RepLog open and try again."
                        : "App files could not be fully saved. Turn Tailscale on, check your connection, and try again.",
                    );
                  else
                    notify(
                      "App files and workout data checked for offline use.",
                    );
                } catch {
                  setOfflineIssue(
                    "Could not check offline access. Turn Tailscale on and try again.",
                  );
                } finally {
                  setOfflinePreparing(false);
                }
              }}
              onPlates={() => setPopup({ type: "plates" })}
              onHistoryImport={() => setPopup({ type: "history-import" })}
              onGyms={(gyms) =>
                update((s) => {
                  const active = gyms.find(
                    (g) => g.id === s.settings.activeGymId,
                  );
                  return {
                    ...s,
                    gyms,
                    settings: {
                      ...s.settings,
                      ...(active
                        ? {
                            equipment: active.equipment,
                            plateProfile: active.plateProfile,
                          }
                        : { activeGymId: undefined }),
                    },
                  };
                })
              }
              onProgress={() => nav("progress")}
              onExport={() => exportData()}
              onImport={(f) => void importData(f)}
              onDemo={loadDemo}
              onRemoveDemo={removeDemo}
              onPassword={() => setPopup({ type: "password" })}
            />
          )}
          {page === "edit-workout" &&
            state.historyEdit &&
            (() => {
              const workout = state.workouts.find(
                (w) => w.id === state.historyEdit!.workoutId,
              );
              return workout ? (
                <WorkoutEdit
                  key={workout.id}
                  state={state}
                  workout={workout}
                  initialSetId={correctionSet}
                  exercises={exercises}
                  onSave={(fn) => {
                    const before = current.current?.workouts.find(
                      (w) => w.id === workout.id,
                    );
                    update(fn);
                    const after = current.current?.workouts.find(
                      (w) => w.id === workout.id,
                    );
                    if (before && after && !sameState(before, after)) {
                      setSavedCorrection({ before, after });
                      notify("Workout updated.", 12000);
                    }
                  }}
                  onDraftChange={(draft) =>
                    update((s) => ({
                      ...s,
                      historyEdit: { workoutId: workout.id, draft },
                    }))
                  }
                  onClose={() => nav("history", true)}
                  onDiscard={() => {
                    update((s) => ({ ...s, historyEdit: null }));
                    nav("history");
                  }}
                  onCreateExercise={(exercise) =>
                    update((s) => addExerciseToLibrary(s, exercise))
                  }
                  onPreferences={(patch) =>
                    update((s) => updatePreferences(s, patch))
                  }
                />
              ) : (
                <p>
                  This workout is no longer available. Open History to review
                  your sessions.
                </p>
              );
            })()}
          {page === "manual-workout" && entry && (
            <ManualWorkout
              key={entry.id}
              saveStatus={savedEntry ? workoutSaveStatus : null}
              state={{ ...state, manualDraft: entry }}
              exercises={exercises}
              onChange={(manualDraft) =>
                updateEntry((s) =>
                  changeWorkoutDraft(s, "manualDraft", manualDraft),
                )
              }
              onSave={saveManualWorkout}
              onPreferences={(patch) =>
                update((s) => updatePreferences(s, patch))
              }
              onCreateExercise={(exercise, slot) =>
                updateEntry((s) =>
                  createSessionExercise(s, exercise, "manual", slot),
                )
              }
              onExit={() => {
                void flush();
                nav("history");
              }}
              onDiscard={discardEntry}
            />
          )}
          {page === "workout" &&
            (state.draft ? (
              <WorkoutLogger
                key={state.draft.id}
                onActiveExercise={setActivityExercise}
                saveStatus={workoutSaveStatus}
                state={state}
                exercises={exercises}
                onChange={(draft) =>
                  update((s) => changeWorkoutDraft(s, "draft", draft))
                }
                onFinish={finish}
                onPreferences={(patch) =>
                  update((s) => updatePreferences(s, patch))
                }
                onCreateExercise={(exercise, slot, replaceLoggedSets) =>
                  update((s) =>
                    createSessionExercise(
                      s,
                      exercise,
                      "live",
                      slot,
                      replaceLoggedSets,
                    ),
                  )
                }
                onExit={() => {
                  void flush();
                  nav("overview");
                }}
                onCancel={() =>
                  confirm(
                    "Discard this workout?",
                    "Your unfinished sets and session notes will be removed. Your routines and completed workouts will stay.",
                    () => {
                      update((s) => ({ ...s, draft: null }));
                      nav("overview");
                    },
                  )
                }
              />
            ) : (
              <div className="empty">
                <Dumbbell size={40} />
                <h2>Your next session is waiting</h2>
                <button className="btn primary" onClick={() => start()}>
                  Start workout
                </button>
              </div>
            ))}
        </main>
      </div>
      <nav
        className="bottom-nav"
        aria-label="Mobile navigation"
        inert={isMobile && menu}
      >
        {[
          { id: "overview", name: "Home", icon: Home },
          { id: "history", name: "History", icon: History },
          { id: "routines", name: "Workout", icon: Dumbbell },
          { id: "progress", name: "Progress", icon: BarChart3 },
          { id: "profile", name: "Profile", icon: UserRound },
        ].map((n) => {
          const active =
            n.id === "routines"
              ? ["routines", "workout", "manual-workout", "exercises"].includes(
                  page,
                )
              : n.id === "history"
                ? ["history", "edit-workout"].includes(page)
                : n.id === "profile"
                  ? ["profile", "settings"].includes(page)
                  : page === n.id;
          const hasDraft = n.id === "routines" && !!state.draft;
          return (
            <button
              key={n.id}
              className={active ? "active" : ""}
              aria-current={active ? "page" : undefined}
              aria-describedby={hasDraft ? "mobile-workout-draft" : undefined}
              onClick={() => nav(n.id)}
            >
              <span>
                {n.id === "profile" ? (
                  <Avatar user={user} className="nav-profile-avatar" />
                ) : (
                  <n.icon size={22} />
                )}
              </span>
              {hasDraft && <i className="nav-draft-dot" aria-hidden="true" />}
              <small>{n.name}</small>
            </button>
          );
        })}
      </nav>
      {state.draft && (
        <span id="mobile-workout-draft" hidden>
          Workout in progress
        </span>
      )}
      {popup?.type === "device-signout" && (
        <Modal
          title="Save other device copies before signing out"
          subtitle="Other tabs or an earlier session still have unsynced changes. Signing out clears this browser's recovery copies."
          onClose={() => setPopup(null)}
        >
          <div className="conflict-versions">
            {popup.copies.map((copy, index) => (
              <section key={index}>
                <h3>{copy.user.name}</h3>
                <small>
                  {new Date(copy.savedAt).toLocaleString()} ·{" "}
                  {copy.state.workouts.length} workouts
                </small>
                <button
                  className="text-btn"
                  onClick={() => exportData(copy.state)}
                >
                  Download recovery backup {index + 1}
                </button>
              </section>
            ))}
          </div>
          <div className="modal-actions">
            <button className="btn secondary" onClick={() => setPopup(null)}>
              Keep working
            </button>
            <button className="btn danger" onClick={() => void logout(true)}>
              Sign out and clear device copies
            </button>
          </div>
        </Modal>
      )}
      {showConflict && conflict && (
        <SyncConflict
          local={state}
          remote={conflict.state}
          onClose={() => setShowConflict(false)}
          base={conflict.baseState}
          onApply={(choice) => void resolveConflict(choice)}
          saving={resolvingSync}
          error={reviewError}
        />
      )}
      {popup?.type === "workout-options" && (
        <Modal
          title="How would you like to log?"
          onClose={() => setPopup(null)}
        >
          <div className="workout-mode-options">
            <button onClick={() => start()}>
              <span className="mode-option-icon">
                <Play size={23} />
              </span>
              <span>
                <strong>Start live workout</strong>
                <small>Track sets as you train.</small>
              </span>
              <ChevronRight size={19} />
            </button>
            <button onClick={() => logWorkout()}>
              <span className="mode-option-icon">
                <NotebookPen size={23} />
              </span>
              <span>
                <strong>
                  {savedEntry ? "Resume draft" : "Log completed workout"}
                </strong>
                <small>Record a past session.</small>
              </span>
              <ChevronRight size={19} />
            </button>
          </div>
        </Modal>
      )}
      {(popup?.type === "share-routine" ||
        popup?.type === "import-routine") && (
        <RoutineExchange
          state={state}
          routineId={
            popup.type === "share-routine" ? popup.routineId : undefined
          }
          imported={popup.type === "import-routine" ? popup.data : undefined}
          onClose={() => setPopup(null)}
          onImport={(data, name) => {
            update((s) => importSharedRoutine(s, data, name));
            setPopup(null);
            notify("Shared routine added. Your weekly plan stays as saved.");
          }}
        />
      )}
      {popup?.type === "programs" && (
        <ProgramBuilder
          state={state}
          onChange={update}
          onClose={() => setPopup(null)}
        />
      )}
      {popup?.type === "body-progress" && (
        <BodyProgress
          state={state}
          ownerId={user.id}
          onMetrics={(fn) => update((s) => ({ ...s, bodyMetrics: fn(s) }))}
          onUnit={(lengthUnit) =>
            update((s) => updatePreferences(s, { lengthUnit }))
          }
          onClose={() => setPopup(null)}
        />
      )}
      {popup?.type === "workout-card" && (
        <WorkoutShareCard
          state={state}
          workout={popup.workout}
          exercises={exercises}
          onClose={() => setPopup({ type: "detail", workout: popup.workout })}
        />
      )}
      {popup?.type === "recently-deleted" && (
        <Modal
          title="Recently deleted workouts"
          subtitle="Your 20 most recently deleted workouts."
          onClose={() => setPopup(null)}
        >
          <div className="deleted-workouts">
            {state.deletedWorkouts?.map((item) => (
              <article key={item.workout.id}>
                <div>
                  <strong>{item.workout.name}</strong>
                  <small>
                    {new Date(item.workout.startedAt).toLocaleDateString()}
                  </small>
                </div>
                <button
                  className="btn secondary"
                  onClick={() => {
                    try {
                      update((s) => restoreWorkout(s, item.workout.id));
                      notify("Workout restored.");
                    } catch (e) {
                      notify((e as Error).message);
                    }
                  }}
                >
                  Restore
                </button>
              </article>
            ))}
          </div>
          {!state.deletedWorkouts?.length && (
            <p className="instruction-text">No deleted workouts to restore.</p>
          )}
        </Modal>
      )}
      {popup?.type === "history-import" && (
        <HistoryImport
          state={state}
          onClose={() => setPopup(null)}
          onImport={(parsed, mappings) => {
            const next = applyHistoryImport(current.current!, parsed, mappings);
            const added =
              next.workouts.length - current.current!.workouts.length;
            update(() => next);
            setPopup(null);
            nav("history");
            notify(
              `${added} workouts imported. Matching sessions were skipped.`,
            );
          }}
        />
      )}
      {popup?.type === "plates" && (
        <PlateCalculator
          settings={state.settings}
          onSave={(plateProfile) =>
            update((s) => updatePreferences(s, { plateProfile }))
          }
          onClose={() => setPopup(null)}
        />
      )}
      {popup?.type === "choose-lineup" &&
        (() => {
          const routine = state.routines.find((r) => r.id === popup.routineId);
          return routine ? (
            <VariationChooser
              state={state}
              routine={routine}
              onClose={() => setPopup(null)}
              onStart={(variationId) =>
                start(
                  routine.id,
                  popup.plannedSessionId,
                  variationId ?? null,
                  popup.shortMode,
                )
              }
            />
          ) : null;
        })()}
      {popup?.type === "variations" &&
        (() => {
          const routine = state.routines.find((r) => r.id === popup.routineId);
          return routine ? (
            <VariationManager
              routine={routine}
              onClose={() => setPopup(null)}
              onEdit={(variation) =>
                setPopup({
                  type: "variation-editor",
                  routineId: routine.id,
                  routine: variationTemplate(routine, variation),
                })
              }
              onDelete={(id) =>
                update((s) => ({
                  ...s,
                  programs: s.programs?.map((p) => ({
                    ...p,
                    days: p.days.map((d) =>
                      d.routineId === routine.id
                        ? {
                            ...d,
                            rotation: d.rotation.map((v) =>
                              v === id ? null : v,
                            ),
                          }
                        : d,
                    ),
                  })),
                  routines: s.routines.map((r) =>
                    r.id === routine.id
                      ? {
                          ...r,
                          variations: r.variations?.filter((v) => v.id !== id),
                        }
                      : r,
                  ),
                }))
              }
            />
          ) : null;
        })()}
      {popup?.type === "variation-editor" && (
        <RoutineEditor
          recentIds={recentExerciseIds(state.workouts)}
          key={popup.routine.id}
          variation
          routine={popup.routine}
          exercises={exercises}
          defaultRest={state.settings.defaultRest}
          onCreateExercise={(exercise) =>
            update((s) => addExerciseToLibrary(s, exercise))
          }
          onClose={() =>
            setPopup({ type: "variations", routineId: popup.routineId })
          }
          onSave={(routine) => {
            update((s) =>
              saveVariation(s, popup.routineId, {
                id: routine.id,
                name: routine.name,
                exercises: routine.exercises,
              }),
            );
            setPopup({ type: "variations", routineId: popup.routineId });
            notify("Variation saved. Choose it when starting this routine.");
          }}
        />
      )}
      {popup?.type === "routine-history" && (
        <RoutineHistory
          state={state}
          routineId={popup.routineId}
          exercises={exercises}
          onClose={() => setPopup(null)}
          onRestore={(id) => {
            try {
              update((s) => restoreRoutineLineup(s, id));
              setPopup(null);
              notify("Previous lineup restored. Current schedule kept.");
            } catch (error) {
              notify(
                error instanceof Error
                  ? error.message
                  : "Unable to restore this lineup.",
              );
            }
          }}
        />
      )}
      {popup?.type === "short-workout" && state.draft && (
        <ShortWorkout
          draft={state.draft}
          exercises={exercises}
          onClose={() => setPopup(null)}
          onApply={(minutes) => {
            update((s) =>
              s.draft
                ? {
                    ...s,
                    draft: shortWorkout(s.draft, minutes, [
                      ...EXERCISES,
                      ...s.customExercises,
                    ]),
                  }
                : s,
            );
            setPopup(null);
            notify("Short session ready. Saved routine kept complete.");
          }}
        />
      )}
      {popup?.type === "routine" && (
        <RoutineEditor
          key={popup.routine?.id ?? "new"}
          recentIds={recentExerciseIds(state.workouts)}
          routine={popup.routine}
          exercises={exercises}
          defaultRest={state.settings.defaultRest}
          restDays={planningFor(state).restDays}
          onCreateExercise={(exercise) =>
            update((s) => addExerciseToLibrary(s, exercise))
          }
          onClose={() => setPopup(null)}
          onSave={(r) => {
            update((s) => {
              const old = s.routines.find((x) => x.id === r.id);
              const next = saveRoutineVersion(s, r);
              const routines = next.routines;
              if (JSON.stringify(old?.days ?? []) !== JSON.stringify(r.days)) {
                const plan = planningFor(s);
                return applyWeeklyPlan(
                  next,
                  routines,
                  plan.restDays,
                  plan.carryForward,
                );
              }
              return next;
            });
            setPopup(null);
            notify("Routine saved. Ready when you are.");
          }}
        />
      )}
      {popup?.type === "custom" && (
        <CustomExercise
          onClose={() => setPopup(null)}
          onSave={(e) => {
            update((s) => addExerciseToLibrary(s, e));
            setPopup(null);
            notify("Custom exercise added.");
          }}
        />
      )}
      {popup?.type === "exercise" && (
        <ExerciseDetail
          exercise={popup.exercise}
          state={state}
          onPreferences={(patch) => update((s) => updatePreferences(s, patch))}
          onClose={() => setPopup(null)}
        />
      )}
      {popup?.type === "detail" &&
        renderWorkoutDetail(popup.workout, () =>
          setPopup(
            popup.insightContext
              ? { type: "insights", ...popup.insightContext }
              : null,
          ),
        )}
      {popup?.type === "confirm" && (
        <Modal title={popup.title} onClose={() => setPopup(null)}>
          <p className="instruction-text">{popup.text}</p>
          <div className="modal-actions">
            <button className="btn secondary" onClick={() => setPopup(null)}>
              Cancel
            </button>
            <button
              className={"btn " + (popup.danger ? "danger" : "primary")}
              onClick={() => {
                popup.action();
                setPopup(null);
              }}
            >
              {popup.actionLabel ?? "Confirm"}
            </button>
          </div>
        </Modal>
      )}
      {popup?.type === "split-setup" && (
        <SplitSetup
          state={state}
          onClose={() => setPopup(null)}
          onApply={() => {
            update((s) => applyFiveDaySplit(s));
            setPopup(null);
            notify(
              "Your five-day split is ready. Add your own exercises to each routine.",
            );
          }}
        />
      )}
      {popup?.type === "insights" && state && (
        <TrainingInsights
          state={state}
          exercises={exercises}
          onClose={() => setPopup(null)}
          onStart={(routineId, lineup) => {
            update((s) => startSuggestedSession(s, routineId, lineup));
            setPopup(null);
            nav("workout");
          }}
          initialRoutineId={popup.routineId}
          initialLineup={popup.lineup}
          initialView={popup.view}
          initialFocusPeriod={popup.focusPeriod}
          onHistory={(workout, routineId, lineup, view, focusPeriod) =>
            setPopup({
              type: "detail",
              workout,
              insightContext: { routineId, lineup, view, focusPeriod },
            })
          }
          onRoutine={() => {
            setPopup(null);
            nav("routines");
          }}
          onLog={() => logWorkout()}
          onSteps={() => setPopup({ type: "steps", view: "trends" })}
          onPlan={() => setPopup({ type: "weekly-plan" })}
        />
      )}
      {popup?.type === "weekly-plan" && (
        <WeeklyPlanEditor
          state={state}
          onClose={() => setPopup(null)}
          onSave={(next) => {
            update(() => next);
            setPopup(null);
            notify("Weekly plan saved. One-off changes stay separate.");
          }}
        />
      )}
      {popup?.type === "day" && (
        <TrainingDay
          state={state}
          date={popup.date}
          onClose={() => setPopup(null)}
          onChange={update}
          onStart={start}
          onLog={(routineId, date, id) => logWorkout(date, routineId, id)}
          onDetail={detail}
          onEdit={() => setPopup({ type: "weekly-plan" })}
        />
      )}
      {popup?.type === "summary" && (
        <Modal
          title={popup.fromHome ? "Workout recap" : "Workout saved"}
          className="finish-recap-modal"
          footer={
            <div className="finish-recap-actions">
              <button className="text-btn" onClick={() => setPopup(null)}>Done</button>
              <button className="btn primary" onClick={() => detail(popup.workout)}>View workout</button>
            </div>
          }
          onClose={() => setPopup(null)}
        >
          <FinishRecap
            workout={popup.workout}
            state={state}
            exercises={exercises}
          />
          <details className="finish-recap-more">
            <summary>More options</summary>
            <button
              className="btn secondary full summary-another-workout"
              onClick={() => start()}
            >
              <Plus size={17} />
              {state.draft
                ? "Resume workout in progress"
                : "Start another workout"}
            </button>
            {popup.workout.routineId &&
              state.routines.some((r) => r.id === popup.workout.routineId) && (
                <div className="save-lineup-option">
                  <p>
                    Want this exercise lineup next time? Review it before
                    updating your routine.
                  </p>
                  <button
                    className="btn secondary full"
                    onClick={() => {
                      const routine = routineFromWorkout(state, popup.workout);
                      if (routine) setPopup({ type: "routine", routine });
                    }}
                  >
                    Review & update routine
                  </button>
                  <button
                    className="btn secondary full"
                    onClick={() => {
                      const routine = routineFromWorkout(state, popup.workout);
                      if (routine)
                        setPopup({
                          type: "variation-editor",
                          routineId: routine.id,
                          routine: {
                            ...routine,
                            id: uid(),
                            name: `${routine.name} variation`.slice(0, 100),
                            days: [],
                            variations: undefined,
                          },
                        });
                    }}
                  >
                    Save lineup as a variation
                  </button>
                </div>
              )}
          </details>
        </Modal>
      )}
      {popup?.type === "measurement" && (
        <BodyweightDialog
          state={state}
          initialHistory={popup.history}
          onUpdate={update}
          onClose={() => setPopup(null)}
        />
      )}
      {popup?.type === "password" && (
        <PasswordDialog
          first={needsPassword}
          login={authentik ? user.username || user.email : undefined}
          onSaved={() => setNeedsPassword(false)}
          onClose={() => setPopup(null)}
          notify={notify}
        />
      )}
      {popup?.type === "steps" && (
        <DailySteps
          state={state}
          initialView={popup.view}
          initialHistory={popup.history}
          onUpdate={update}
          onClose={() => setPopup(null)}
        />
      )}
      {popup?.type === "search" && (
        <Modal
          title="Find your next step"
          subtitle="Search pages, routines, or exercises."
          onClose={() => setPopup(null)}
        >
          <div className="search-input">
            <Search size={18} />
            <input
              autoFocus
              aria-label="Search workspace contents"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="What are you looking for?"
            />
          </div>
          <div className="search-results">
            {[
              ...navigation,
              { id: "settings", name: "Settings", icon: SettingsIcon },
            ]
              .filter((n) => n.name.toLowerCase().includes(query.toLowerCase()))
              .map((n) => (
                <button
                  key={n.id}
                  onClick={() => {
                    nav(n.id);
                    setPopup(null);
                  }}
                >
                  <n.icon size={17} />
                  <span>{n.name}</span>
                  <small>PAGE</small>
                  <ChevronRight size={15} />
                </button>
              ))}
            {state.routines
              .filter((r) => r.name.toLowerCase().includes(query.toLowerCase()))
              .map((r) => (
                <button
                  key={r.id}
                  onClick={() => {
                    nav("routines");
                    setPopup({ type: "routine", routine: r });
                  }}
                >
                  <LayoutGrid size={17} />
                  <span>{r.name}</span>
                  <small>ROUTINE</small>
                  <ChevronRight size={15} />
                </button>
              ))}
            {query &&
              exercises
                .filter((e) => matchesExercise(e, query))
                .sort(
                  (a, b) =>
                    exerciseSearchRank(a, query) - exerciseSearchRank(b, query),
                )
                .slice(0, 10)
                .map((e) => (
                  <button
                    key={e.id}
                    onClick={() => setPopup({ type: "exercise", exercise: e })}
                  >
                    <Dumbbell size={17} />
                    <span>{e.name}</span>
                    <small>
                      {exerciseSearchMatch(e, query) === "close"
                        ? "CLOSE MATCH"
                        : exerciseSearchMatch(e, query) === "alias"
                          ? "COMMON NAME"
                          : "EXERCISE"}
                    </small>
                    <ChevronRight size={15} />
                  </button>
                ))}
          </div>
        </Modal>
      )}
    </ViewMemoryProvider>
  );
}
function PasswordDialog({
  first,
  login,
  onSaved,
  onClose,
  notify,
}: {
  first: boolean;
  login?: string;
  onSaved: () => void;
  onClose: () => void;
  notify: (s: string) => void;
}) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <Modal
      title={first ? "Set a RepLog password" : "Keep your space secure"}
      subtitle="Changing your password signs out your other devices."
      onClose={onClose}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            const r = await fetch("/api/auth/password", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(
                Object.fromEntries(new FormData(e.currentTarget)),
              ),
            });
            const b = await r.json();
            if (!r.ok) throw new Error(b.error);
            onSaved();
            notify("Password saved. Other devices signed out.");
            onClose();
          } catch (e) {
            setError(
              e instanceof Error ? e.message : "Unable to change password.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        {login && <p>Sign in with Authentik or use <strong>{login}</strong> with your RepLog password.</p>}
        {!first && <label>
          Current password
          <input
            name="current"
            type="password"
            autoComplete="current-password"
            required
            maxLength={128}
          />
        </label>}
        <label>
          New password
          <input
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={12}
            maxLength={128}
            required
            placeholder="At least 12 characters"
          />
        </label>
        {error && <div className="form-error">{error}</div>}
        <div className="modal-actions">
          <button className="btn primary" disabled={busy}>
            {busy ? "Updating…" : first ? "Set password" : "Change password"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
