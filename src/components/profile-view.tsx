"use client";
import {
  ChevronRight,
  Pencil,
  Ruler,
  Settings2,
  Building2,
  Scale,
  Target,
  Cloud,
  Download,
  type LucideIcon,
} from "lucide-react";
import { unitLabel } from "@/lib/units";
import type { AppState } from "@/lib/model";
import { profileSummary } from "@/lib/training-overview";
import type { User } from "./auth-screen";
import Avatar from "./avatar";
import InjuryRecovery from "./injury-recovery";

export default function ProfileView({
  user,
  state,
  onAccount,
  onSettings,
  onExport,
  onSync,
  syncText,
  onMeasurements,
  onWeight,
  onUpdate,
}: {
  user: User;
  state: AppState;
  onAccount: () => void;
  onSettings: (target?: string) => void;
  onSync: () => void;
  onExport: () => void;
  syncText: string;
  onMeasurements: () => void;
  onWeight: () => void;
  onUpdate: (fn: (state: AppState) => AppState) => void;
}) {
  const summary = profileSummary(state);
  const prefs = state.settings;
  const link = (
    Icon: LucideIcon,
    title: string,
    action: () => void,
    detail?: string,
  ) => (
    <button className="pref-link" onClick={action}>
      <span className="pref-icon">
        <Icon size={17} />
      </span>
      <span>
        <strong>{title}</strong>
        {detail && <small>{detail}</small>}
      </span>
      <ChevronRight size={15} />
    </button>
  );
  return (
    <div className="profile-page">
      <div className="profile-page-heading">
        <h1>Profile</h1>
        <button
          className="btn secondary"
          onClick={onAccount}
          aria-label="Edit profile"
        >
          <Pencil size={15} /> Edit
        </button>
      </div>
      <div className="pref-grid">
        <section className="pref-person" aria-label="Personal details">
          <Avatar user={user} />
          <div>
            <h2>{user.name}</h2>
            <p>
              {summary.workouts}{" "}
              {summary.workouts === 1 ? "workout" : "workouts"} ·{" "}
              {summary.trainingDays !== summary.workouts &&
                `${summary.trainingDays} training ${summary.trainingDays === 1 ? "day" : "days"} · `}
              {summary.streak}-week streak
            </p>
          </div>
        </section>
        <section className="pref-section">
          <h2>Training preferences</h2>
          <div className="pref-list">
            {link(
              Target,
              "Weekly goal",
              () => onSettings("goal"),
              prefs.weeklyGoal +
                (prefs.weeklyGoal === 1 ? " workout" : " workouts"),
            )}
            {link(
              Scale,
              "Units",
              () => onSettings("units"),
              unitLabel(prefs.unit) + " · " + (prefs.distanceUnit ?? "km"),
            )}
            {link(
              Building2,
              "Gym & equipment",
              () => onSettings("gym"),
              state.gyms?.find((g) => g.id === prefs.activeGymId)?.name,
            )}
            {link(Ruler, "Measurements & photos", onMeasurements)}
            <button className="text-btn pref-weight" onClick={onWeight}>
              Log weight
              <ChevronRight size={15} />
            </button>
          </div>
        </section>
        <section className="pref-section">
          <h2>Account &amp; data</h2>
          <div className="pref-list">
            {link(Cloud, "Sync & offline", onSync, syncText)}
            {link(Download, "Export training backup", onExport)}
            {link(Settings2, "Settings", () => onSettings())}
          </div>
        </section>
        <InjuryRecovery state={state} onUpdate={onUpdate} />
      </div>
    </div>
  );
}
