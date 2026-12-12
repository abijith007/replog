"use client";
import { ChevronRight, Pencil, Ruler, Settings2 } from "lucide-react";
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
  onMeasurements,
  onWeight,
  onUpdate,
}: {
  user: User;
  state: AppState;
  onAccount: () => void;
  onSettings: () => void;
  onMeasurements: () => void;
  onWeight: () => void;
  onUpdate: (fn: (state: AppState) => AppState) => void;
}) {
  const summary = profileSummary(state);
  return (
    <div className="profile-page">
      <div className="profile-page-heading">
        <h1>Profile</h1>
      </div>
      <div className="profile-layout">
        <div className="profile-summary">
          <section className="profile-identity" aria-label="Personal details">
            <Avatar user={user} />
            <div className="profile-name">
              <h2>{user.name}</h2>
              {user.username && <p>@{user.username}</p>}
            </div>
            <button className="text-btn profile-edit-link" onClick={onAccount}>
              <Pencil size={14} /> Edit profile
            </button>
          </section>
          <div
            className="profile-stats"
            role="group"
            aria-label="Lifetime training"
          >
            <div>
              <strong>{summary.workouts}</strong>
              <span>workouts</span>
            </div>
            <div>
              <strong>{summary.trainingDays}</strong>
              <span>training days</span>
            </div>
            <div>
              <strong>
                {summary.streak}
                <small> wk</small>
              </strong>
              <span>weekly streak</span>
            </div>
          </div>
        </div>
        <section className="profile-groups" aria-labelledby="profile-records">
          <h2 id="profile-records">Training records</h2>
          <div className="profile-group-row">
            <button className="profile-group-link" onClick={onMeasurements}>
              <Ruler size={17} />
              <span>Measurements &amp; photos</span>
              <ChevronRight size={15} />
            </button>
            <button className="text-btn" onClick={onWeight}>
              Log weight
            </button>
          </div>
          <InjuryRecovery state={state} onUpdate={onUpdate} />
          <div className="profile-group-row">
            <button className="profile-group-link" onClick={onSettings}>
              <Settings2 size={17} />
              <span>Settings</span>
              <ChevronRight size={15} />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
