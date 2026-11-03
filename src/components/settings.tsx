"use client";
import { useState, useRef } from "react";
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
import { num } from "./ui";
import GymProfiles from "./gym-profiles";
import AccountProfile from "./account-profile";
import type { User } from "./auth-screen";
import type { GymProfile } from "@/lib/model";

export default function Settings({
  user,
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
    <>
      <div className="intro-row">
        <div>
          <span className="eyebrow">MAKE IT WORK FOR YOU</span>
          <h1>
            Settings<span className="green-dot">.</span>
          </h1>
          <p>Your units, your training defaults, your data.</p>
        </div>
        <span className="settings-auto-note">
          <Check size={14} />
          Unit preferences save automatically
        </span>
      </div>
      <nav className="settings-jump-links" aria-label="Settings sections">
        <a href="#account-settings">Account</a>
        <a href="#appearance">Appearance</a>
        <a href="#units">Units & display</a>
        <a href="#training-settings">Training</a>
        <a href="#data-settings">Data & account</a>
      </nav>
      <AccountProfile user={user} onSave={onProfile} onPassword={onPassword} />
      <section className="card appearance-card" id="appearance">
        <div>
          <h2>Appearance</h2>
          <p>Choose your look. System follows your device.</p>
        </div>
        <div className="theme-options" role="group" aria-label="Appearance">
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
      <section className="card unit-preferences-card" id="units">
        <div className="card-heading">
          <div>
            <h2>Units & display</h2>
            <p>
              Log in the units you see at the gym. View your progress in the
              units you prefer.
            </p>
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
            <p>
              Used when you start a new workout. Change it at the top of any
              session.
            </p>
            <small>Current workouts keep their own selection.</small>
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
            <p>
              Dashboard volume, strength charts, personal records, and workout
              history.
            </p>
            <small>Independent of the units you use while training.</small>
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
            <p>Used when logging a measurement from your scale.</p>
            <small>
              Bodyweight charts use your Charts & reports preference.
            </small>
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
            <p>Distance entry, workout history and cardio reports.</p>
            <small>
              Recorded distance stays the same when you change units.
            </small>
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
                  (s.settings.distanceUnit ?? "km") === unit ? "selected" : ""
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
          <p>
            Configure your bar and available plate pairs. Open it during a
            workout to see what to load.
          </p>
        </div>
        <button className="btn secondary" onClick={onPlates}>
          Configure bar & plates
        </button>
      </section>
      <section className="card training-tools-card">
        <div>
          <h3>Bring your workout history</h3>
          <p>
            Import Hevy, Strong or CSV workouts with exercise matching and a
            duplicate check.
          </p>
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
              "You can log workouts while connected at this local address. Use HTTPS to reopen RepLog offline or install it on your phone."
            ) : (
              <>
                Training changes are saved on this device and sync when you
                reconnect or the server becomes available. Separate changes
                merge automatically; edits to the same record need your review.
                Keep the app open to finish syncing. Device copies are cleared
                when you sign out online.
              </>
            )}
          </p>
          <small>
            Prepare this Safari tab or Home Screen app while Tailscale is on.
            Check readiness in the place you will open RepLog offline. Private
            browsing or cleared browser storage may remove local copies.
          </small>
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
      <div className="settings-grid">
        <section className="card" id="training-settings">
          <div className="card-heading">
            <div>
              <h3>Training defaults</h3>
              <p>A starting point for your next session.</p>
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
                Added when all your working sets reach the top of the rep range.
                Currently{" "}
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
              <p>
                Routines, workouts, measurements, daily steps, and preferences
                in one JSON file.
              </p>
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
              <p>
                Review a backup before replacing your current training data.
              </p>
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
              <p>Update your password and sign out your other devices.</p>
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
            Use your server’s HTTPS address and open it online once. After
            offline access is ready, you can log workouts without the server and
            sync when it returns.
          </p>
        </section>
        <section className="card">
          <div className="card-heading">
            <h3>Explore with sample workouts</h3>
            <FlaskConical size={20} />
          </div>
          <p className="instruction-text">
            See the charts with clearly labeled sample sessions. Your own
            workouts stay separate.
          </p>
          <div className="sample-actions">
            <button className="btn secondary" onClick={onDemo}>
              <FlaskConical size={16} />
              Load samples
            </button>
            {s.workouts.some((w) => w.sample) && (
              <button className="text-btn danger-text" onClick={onRemoveDemo}>
                <Trash2 size={15} />
                Remove samples
              </button>
            )}
          </div>
          <p className="fineprint">{APP_NAME} 0.1 · Your server, your data.</p>
        </section>
      </div>
    </>
  );
}
