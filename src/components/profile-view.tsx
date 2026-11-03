"use client";
import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  Footprints,
  History,
  Pencil,
  Ruler,
  Settings,
  Trophy,
} from "lucide-react";
import type { AppState, Exercise, Workout } from "@/lib/model";
import type { TrainingPeriod } from "@/lib/training-overview";
import { profileSummary } from "@/lib/training-overview";
import type { User } from "./auth-screen";
import Avatar from "./avatar";
import TrainingAnalytics from "./training-analytics";
import WorkoutFeedCard from "./workout-feed-card";

export default function ProfileView({
  user,
  state,
  exercises,
  nav,
  onDetails,
  onInsights,
  onMeasurements,
  onSteps,
  onCalendar,
}: {
  user: User;
  state: AppState;
  exercises: Exercise[];
  nav: (page: string) => void;
  onDetails: (w: Workout) => void;
  onInsights: (period?: TrainingPeriod) => void;
  onMeasurements: () => void;
  onSteps: () => void;
  onCalendar: () => void;
}) {
  const summary = profileSummary(state);
  return (
    <div className="profile-page">
      <div className="profile-page-heading">
        <h1>Profile</h1>
        <button
          className="icon-btn"
          onClick={() => nav("settings")}
          aria-label="Profile settings"
        >
          <Settings size={21} />
        </button>
      </div>
      <section className="profile-identity" aria-label="Your profile">
        <button
          className="profile-photo-button"
          onClick={() => nav("settings")}
          aria-label="Change profile photo"
        >
          <Avatar user={user} />
          <span>
            <Pencil size={12} />
          </span>
        </button>
        <div className="profile-name">
          <h2>{user.name}</h2>
          <p>
            {user.username
              ? `@${user.username}`
              : "Your training, in one place"}
          </p>
          {!user.avatarVersion && (
            <button className="text-btn" onClick={() => nav("settings")}>
              Add your photo
              <ArrowRight size={13} />
            </button>
          )}
        </div>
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
      <div className="profile-shortcuts" aria-label="Profile shortcuts">
        <button className="profile-nav-shortcut" onClick={() => nav("history")}>
          <History size={19} />
          <span>History</span>
          <ArrowRight size={15} />
        </button>
        <button
          className="profile-nav-shortcut"
          onClick={() => nav("progress")}
        >
          <BarChart3 size={19} />
          <span>Statistics & goals</span>
          <ArrowRight size={15} />
        </button>
        <button onClick={onMeasurements}>
          <Ruler size={19} />
          <span>Measurements</span>
          <ArrowRight size={15} />
        </button>
        <button onClick={onCalendar}>
          <CalendarDays size={19} />
          <span>Calendar</span>
          <ArrowRight size={15} />
        </button>
        <button onClick={onSteps}>
          <Footprints size={19} />
          <span>Steps & trends</span>
          <ArrowRight size={15} />
        </button>
        <button onClick={() => onInsights()}>
          <Trophy size={19} />
          <span>Training focus</span>
          <ArrowRight size={15} />
        </button>
      </div>
      <TrainingAnalytics
        state={state}
        exercises={exercises}
        onInsights={onInsights}
      />
      <section className="profile-workouts" aria-label="Your recent workouts">
        <div className="profile-section-title">
          <h2>Recent workouts</h2>
          <button className="text-btn" onClick={() => nav("history")}>
            View history
            <ArrowRight size={14} />
          </button>
        </div>
        {summary.history.length ? (
          <div className="profile-workout-list">
            {summary.history.slice(0, 3).map((w) => (
              <WorkoutFeedCard
                key={w.id}
                workout={w}
                state={state}
                exercises={exercises}
                onOpen={() => onDetails(w)}
              />
            ))}
          </div>
        ) : (
          <div className="profile-empty">
            <DumbbellIcon />
            <h3>Your first session starts the story</h3>
            <p>Completed workouts, records, and activity will appear here.</p>
            <button className="btn primary" onClick={() => nav("routines")}>
              Go to Workout
              <ArrowRight size={15} />
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
function DumbbellIcon() {
  return <Trophy size={25} aria-hidden="true" />;
}
