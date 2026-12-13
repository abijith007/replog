"use client";
import { useState, useRef, useEffect, type ReactNode } from "react";
import { useViewState } from "./view-memory";
import {
  ArrowRight,
  BarChart3,
  Download,
  Upload,
  ShieldCheck,
  Check,
  Database,
  KeyRound,
  Smartphone,
  Trash2,
  FlaskConical,
  Dumbbell,
  Scale,
  SlidersHorizontal,
  Sun,
  Moon,
  Monitor,
  ChevronDown,
} from "lucide-react";
import { APP_NAME } from "@/lib/brand";
import type { AppState } from "@/lib/model";
import {
  getBodyweightUnit,
  getReportUnit,
  toDisplay,
  toKg,
  unitLabel,
} from "@/lib/units";
import UnitSwitch from "./unit-switch";
import NumberField from "./number-field";
import { HelpDetails, num } from "./ui";
import GymProfiles from "./gym-profiles";
import AccountProfile from "./account-profile";
import type { User } from "./auth-screen";
import type { GymProfile } from "@/lib/model";

function SettingsSection({
  id,
  title,
  summary,
  icon: Icon,
  reveal = false,
  children,
}: {
  id: string;
  title: string;
  summary: string;
  icon: typeof Dumbbell;
  reveal?: boolean | "gym";
  children: ReactNode;
}) {
  const [open, setOpen] = useViewState(`settings-section-${id}`, false);
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (!reveal) return;
    setOpen(true);
    const frame = requestAnimationFrame(() => {
      const section = ref.current;
      const destination =
        reveal === "gym" ? section?.querySelector(".gym-profiles") : section;
      destination?.scrollIntoView({ block: "start", behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [reveal, setOpen]);
  useEffect(() => {
    function revealAnchor() {
      const anchor = window.location.hash.slice(1);
      if (!anchor) return;
      const target = document.getElementById(anchor);
      if (anchor === id || (target && ref.current?.contains(target))) {
        setOpen(true);
        requestAnimationFrame(() =>
          ref.current?.scrollIntoView({ block: "start", behavior: "instant" }),
        );
      }
    }
    revealAnchor();
    window.addEventListener("hashchange", revealAnchor);
    return () => window.removeEventListener("hashchange", revealAnchor);
  }, [id, setOpen]);
  return (
    <details
      ref={ref}
      className="settings-section"
      id={`settings-${id}`}
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        <Icon size={17} aria-hidden="true" />
        <span>
          <strong>{title}</strong>
          <small>{summary}</small>
        </span>
        <ChevronDown size={18} />
      </summary>
      <div className="settings-section-body">{children}</div>
    </details>
  );
}

export default function Settings({
  user,
  target,
  onProfile,
  state: s,
  onUpdate,
  onExport,
  onImport,
  onDemo,
  onRemoveDemo,
  onPassword,
  onProgress,
  offlineReady,
  offlinePreparing,
  offlineIssue,
  onPrepareOffline,
  onPlates,
  onHistoryImport,
  onGyms,
}: {
  user: User;
  target?: string;
  onProfile: (user: User) => void;
  state: AppState;
  onUpdate: (patch: Partial<AppState["settings"]>) => void;
  onExport: () => void;
  onImport: (f: File) => void;
  onDemo: () => void;
  onRemoveDemo: () => void;
  onPassword: () => void;
  onProgress: () => void;
  offlineReady: boolean;
  offlinePreparing: boolean;
  offlineIssue: string;
  onPrepareOffline: () => void;
  onPlates: () => void;
  onHistoryImport: () => void;
  onGyms: (gyms: GymProfile[]) => void;
}) {
  const [training, setTraining] = useState({
      weeklyGoal: s.settings.weeklyGoal,
      defaultRest: s.settings.defaultRest,
      increment: s.settings.increment,
    }),
    [saved, setSaved] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const reportUnit = getReportUnit(s.settings),
    bodyUnit = getBodyweightUnit(s.settings);
  const secureContext = typeof window === "undefined" || window.isSecureContext;
  return (
    <div className="settings-page">
      <div className="intro-row">
        <div>
          <h1>
            Settings<span className="green-dot">.</span>
          </h1>
        </div>
        <span className="settings-auto-note">
          <Check size={14} />
          Units autosave
        </span>
      </div>
      <div
        className="settings-sections"
        role="region"
        aria-label="Settings categories"
      >
        <div className="settings-group">
          <h2>Preferences</h2>
          <SettingsSection
            id="appearance"
            title="Appearance"
            icon={Sun}
            summary={
              s.settings.theme === "dark"
                ? "Dark mode"
                : s.settings.theme === "light"
                  ? "Light mode"
                  : "Follow your device"
            }
          >
            <section className="card appearance-card" id="appearance">
              <div>
                <h2>Appearance</h2>
              </div>
              <div
                className="theme-options"
                role="group"
                aria-label="Appearance"
              >
                {(
                  [
                    { value: "light", label: "Light", Icon: Sun },
                    { value: "dark", label: "Dark", Icon: Moon },
                    { value: "system", label: "System", Icon: Monitor },
                  ] as const
                ).map(({ value, label, Icon }) => (
                  <button
                    key={value}
                    aria-pressed={(s.settings.theme ?? "system") === value}
                    onClick={() => onUpdate({ theme: value })}
                  >
                    <Icon size={20} />
                    {label}
                  </button>
                ))}
              </div>
            </section>
          </SettingsSection>
          <SettingsSection
            id="units"
            reveal={target === "units"}
            title="Units & display"
            icon={Scale}
            summary={`Workouts ${unitLabel(s.settings.unit)} · Weight ${unitLabel(bodyUnit)} · Reports ${unitLabel(reportUnit)}`}
          >
            <section className="card unit-preferences-card" id="units">
              <div className="card-heading">
                <div>
                  <h2>Units & display</h2>
                </div>
                <span className="soft-icon">
                  <SlidersHorizontal size={20} />
                </span>
              </div>
              <div className="unit-preference-row">
                <span className="preference-icon">
                  <Dumbbell size={21} />
                </span>
                <div>
                  <h3>Default workout unit</h3>
                  <p>For new workouts.</p>
                </div>
                <UnitSwitch
                  label="Default workout unit"
                  value={s.settings.unit}
                  onChange={(unit) => onUpdate({ unit })}
                />
              </div>
              <div className="unit-preference-row">
                <span className="preference-icon">
                  <BarChart3 size={21} />
                </span>
                <div>
                  <h3>Charts & reports</h3>
                  <p>For charts, records and history.</p>
                </div>
                <UnitSwitch
                  label="Charts and reports unit"
                  value={reportUnit}
                  onChange={(unit) => onUpdate({ reportUnit: unit })}
                />
              </div>
              <div className="unit-preference-row">
                <span className="preference-icon">
                  <Scale size={21} />
                </span>
                <div>
                  <h3>Bodyweight entry</h3>
                </div>
                <UnitSwitch
                  label="Bodyweight entry unit"
                  value={bodyUnit}
                  onChange={(unit) => onUpdate({ bodyweightUnit: unit })}
                />
              </div>
              <div className="unit-preference-row">
                <span className="preference-icon">
                  <Smartphone size={21} />
                </span>
                <div>
                  <h3>Cardio distance</h3>
                </div>
                <div
                  className="unit-switch"
                  role="group"
                  aria-label="Cardio distance unit"
                >
                  {(["km", "mi"] as const).map((unit) => (
                    <button
                      key={unit}
                      className={
                        (s.settings.distanceUnit ?? "km") === unit
                          ? "selected"
                          : ""
                      }
                      aria-pressed={(s.settings.distanceUnit ?? "km") === unit}
                      onClick={() => onUpdate({ distanceUnit: unit })}
                    >
                      {unit}
                    </button>
                  ))}
                </div>
              </div>
              <div className="unit-preference-preview">
                <span>
                  <Check size={16} />
                  <strong>Your recorded weights stay the same.</strong> 60 kg ={" "}
                  {num(toDisplay(60, "lb"), 2)} lbs.
                </span>
                <button className="text-btn" onClick={onProgress}>
                  View your progress
                  <ArrowRight size={14} />
                </button>
              </div>
            </section>
          </SettingsSection>
          <SettingsSection
            id="training-settings"
            reveal={target === "gym" ? "gym" : target === "goal"}
            title="Training & equipment"
            icon={Dumbbell}
            summary={`${s.settings.weeklyGoal} workouts/week · ${s.gyms?.find((g) => g.id === s.settings.activeGymId)?.name ?? "Gym & plate setup"}`}
          >
            <section className="card" id="training-settings">
              <div className="card-heading">
                <div>
                  <h3>Training defaults</h3>
                </div>
                <Dumbbell size={19} />
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onUpdate(training);
                  setSaved(true);
                  setTimeout(() => setSaved(false), 2500);
                }}
              >
                <div className="form-grid">
                  <label>
                    Weekly workout goal
                    <NumberField
                      inputMode="numeric"
                      min={1}
                      max={7}
                      step={1}
                      required
                      decimals={0}
                      value={training.weeklyGoal}
                      onValueChange={(value) => {
                        if (value !== null)
                          setTraining({ ...training, weeklyGoal: value });
                      }}
                    />
                  </label>
                </div>
                <label>
                  Suggested load increase ({unitLabel(s.settings.unit)})
                  <NumberField
                    key={s.settings.unit}
                    inputMode="decimal"
                    min={toDisplay(0.1, s.settings.unit)}
                    max={toDisplay(20, s.settings.unit)}
                    step="any"
                    required
                    value={toDisplay(training.increment, s.settings.unit)}
                    onValueChange={(value) => {
                      if (value !== null)
                        setTraining({
                          ...training,
                          increment: toKg(value, s.settings.unit),
                        });
                    }}
                  />
                  <small>
                    Added when all your working sets reach the top of the rep
                    range. Currently{" "}
                    {num(toDisplay(training.increment, s.settings.unit), 2)}{" "}
                    {unitLabel(s.settings.unit)}.
                  </small>
                </label>
                <div className="modal-actions">
                  <button className="btn primary">
                    <Check size={16} />
                    {saved
                      ? "Training preferences updated"
                      : "Save training preferences"}
                  </button>
                </div>
              </form>
            </section>
            <GymProfiles
              state={s}
              onSave={(gym) =>
                onGyms(
                  s.gyms?.some((g) => g.id === gym.id)
                    ? s.gyms.map((g) => (g.id === gym.id ? gym : g))
                    : [...(s.gyms ?? []), gym],
                )
              }
              onSelect={(activeGymId) => onUpdate({ activeGymId })}
              onDelete={(id) => {
                onGyms(s.gyms?.filter((g) => g.id !== id) ?? []);
                if (s.settings.activeGymId === id)
                  onUpdate({ activeGymId: undefined });
              }}
            />
            <section className="card training-tools-card">
              <div>
                <h3>Bar & plate calculator</h3>
                <p>Set up your bar and plates.</p>
              </div>
              <button className="btn secondary" onClick={onPlates}>
                Configure bar & plates
              </button>
            </section>
          </SettingsSection>
        </div>
        <div className="settings-group">
          <h2>Account &amp; data</h2>
          <SettingsSection
            id="account-settings"
            reveal={target === "account"}
            title="Account"
            icon={KeyRound}
            summary={`${user.name}${user.username ? ` · @${user.username}` : " · Profile & sign-in"}`}
          >
            <AccountProfile
              user={user}
              onSave={onProfile}
              onPassword={onPassword}
            />
          </SettingsSection>
          <SettingsSection
            id="data-settings"
            title="Data & sync"
            icon={Database}
            summary={`${offlineReady ? "Offline ready" : "Offline access & sync"} · Backups & import`}
          >
            <section className="card training-tools-card">
              <div>
                <h3>Bring your workout history</h3>
                <p>Hevy, Strong or CSV.</p>
              </div>
              <button className="btn secondary" onClick={onHistoryImport}>
                Import workout history
              </button>
            </section>
            <section className="card device-storage-card">
              <Smartphone size={22} />
              <div>
                <h3>
                  {!secureContext
                    ? "HTTPS needed for offline access"
                    : offlineReady
                      ? "Ready for offline workouts"
                      : offlinePreparing
                        ? "Preparing offline access"
                        : "Offline access is not ready"}
                </h3>
                <p>
                  {!secureContext ? (
                    "Use HTTPS to prepare offline access."
                  ) : (
                    <>Saved on this device; syncs when connected.</>
                  )}
                </p>
                <HelpDetails title="Offline & sync details">
                  <p>
                    Prepare the Safari tab or Home Screen app you’ll use while
                    Tailscale is on. Keep RepLog open to finish syncing.
                  </p>
                  <p>
                    Separate changes merge automatically. Edits to the same
                    record need review.
                  </p>
                  <p>
                    Online sign-out clears device copies. Private browsing or
                    clearing storage may remove offline data.
                  </p>
                </HelpDetails>
                {offlineIssue && (
                  <p className="form-error" role="alert">
                    {offlineIssue}
                  </p>
                )}
                {secureContext && (
                  <button
                    className="btn secondary"
                    onClick={onPrepareOffline}
                    disabled={offlinePreparing}
                  >
                    {offlinePreparing
                      ? "Preparing…"
                      : offlineReady
                        ? "Check offline access"
                        : "Prepare offline access"}
                  </button>
                )}
              </div>
            </section>
            <section className="card" id="data-settings">
              <div className="card-heading">
                <h3>Data & account</h3>
                <ShieldCheck size={20} />
              </div>
              <div className="settings-action">
                <span className="soft-icon">
                  <Download size={20} />
                </span>
                <div>
                  <strong>Back up your training</strong>
                  <p>Download your training data as JSON.</p>
                </div>
                <button className="btn secondary" onClick={onExport}>
                  Export
                </button>
              </div>
              <div className="settings-action">
                <span className="soft-icon">
                  <Upload size={20} />
                </span>
                <div>
                  <strong>Restore a backup</strong>
                  <p>Review before replacing your data.</p>
                </div>
                <button
                  className="btn secondary"
                  onClick={() => file.current?.click()}
                >
                  Import
                </button>
                <input
                  type="file"
                  ref={file}
                  accept="application/json,.json"
                  hidden
                  aria-label="Import backup"
                  onChange={(e) => {
                    if (e.target.files?.[0]) onImport(e.target.files[0]);
                    e.target.value = "";
                  }}
                />
              </div>
              <div className="settings-action">
                <span className="soft-icon">
                  <KeyRound size={20} />
                </span>
                <div>
                  <strong>Password & security</strong>
                  <p>Changing your password signs out other devices.</p>
                </div>
                <button className="btn secondary" onClick={onPassword}>
                  Change
                </button>
              </div>
              <div className="data-note">
                <Database size={17} />
                <span>Private to your account. Saved on your server.</span>
              </div>
            </section>
            <section className="card">
              <div className="card-heading">
                <h3>Quick access on your phone</h3>
                <Smartphone size={20} />
              </div>
              <p className="instruction-text">
                Add {APP_NAME} to your home screen to open it like an app.
              </p>
              <div className="install-steps">
                <div>
                  <b>iPhone / iPad</b>
                  <p>In Safari, tap Share → Add to Home Screen.</p>
                </div>
                <div>
                  <b>Android</b>
                  <p>In Chrome, open the menu → Add to home screen.</p>
                </div>
              </div>
              <p className="fineprint">
                Use HTTPS and prepare offline access first.
              </p>
            </section>
            <section className="card">
              <div className="card-heading">
                <h3>Explore with sample workouts</h3>
                <FlaskConical size={20} />
              </div>
              <p className="instruction-text">
                Sample sessions are excluded from progress.
              </p>
              <div className="sample-actions">
                <button className="btn secondary" onClick={onDemo}>
                  <FlaskConical size={16} />
                  Load samples
                </button>
                {s.workouts.some((w) => w.sample) && (
                  <button
                    className="text-btn danger-text"
                    onClick={onRemoveDemo}
                  >
                    <Trash2 size={15} />
                    Remove samples
                  </button>
                )}
              </div>
              <p className="fineprint">
                {APP_NAME} 0.1 · Your server, your data.
              </p>
            </section>
          </SettingsSection>
        </div>
      </div>
    </div>
  );
}
