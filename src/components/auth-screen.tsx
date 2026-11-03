"use client";
import { useState } from "react";
import {
  ArrowRight,
  Check,
  ShieldCheck,
  TrendingUp,
  MoveUpRight,
} from "lucide-react";
import { APP_NAME } from "@/lib/brand";
import { Mark } from "./ui";
export type User = {
  id: string;
  name: string;
  email: string;
  username?: string | null;
  avatarVersion?: string | null;
};
export default function AuthScreen({
  canRegister,
  onLogin,
}: {
  canRegister: boolean;
  onLogin: (user: User) => void;
}) {
  const [register, setRegister] = useState(canRegister),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const data = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const r = await fetch("/api/auth/" + (register ? "signup" : "login"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const b = await r.json();
      if (!r.ok) throw new Error(b.error);
      onLogin(b.user);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to connect.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth-page">
      <div className="auth-story">
        <Mark />
        <span className="auth-eyebrow">
          <span className="live-dot" /> YOUR PERSONAL TRAINING SPACE
        </span>
        <h1>
          Train with purpose.
          <br />
          <em>Track your progress.</em>
        </h1>
        <p>
          Build your routine. Find your rhythm.
          <br />
          See what you’re capable of.
        </p>
        <div className="auth-visual">
          <div className="visual-grid" />
          <div className="visual-card">
            <span>
              <TrendingUp size={17} /> THE LONG GAME
            </span>
            <strong>
              Small steps.
              <br />
              Lasting strength.
            </strong>
            <svg viewBox="0 0 320 100">
              <path
                d="M0 90 35 78 70 82 105 59 140 65 175 40 210 46 245 20 280 25 320 2"
                fill="none"
                stroke="#ff945f"
                strokeWidth="3"
              />
              <circle cx="280" cy="25" r="5" fill="#ff945f" />
            </svg>
          </div>
          <div className="visual-sticker">
            <Check size={17} /> One rep better.
          </div>
          <div className="visual-orbit">
            <MoveUpRight size={43} />
          </div>
        </div>
        <div className="auth-footer">
          A little progress. Every single session.<span>EST. 2026</span>
        </div>
      </div>
      <div className="auth-form-side">
        <div className="auth-form">
          <span className="pill">BUILT AROUND YOU</span>
          <h2>
            {register
              ? "Start tracking your workouts."
              : "Good to have you back."}
          </h2>
          <p>
            {register
              ? "Create your private training space. Your first great session starts here."
              : "Your routines, your progress, your next session. All right here."}
          </p>
          <form onSubmit={submit}>
            {register && (
              <label>
                Your name
                <input
                  name="name"
                  autoComplete="given-name"
                  placeholder="What should we call you?"
                  required
                  maxLength={80}
                />
              </label>
            )}
            <label>
              {register ? "Email address" : "Email or username"}
              <input
                name={register ? "email" : "identifier"}
                type={register ? "email" : "text"}
                autoComplete={register ? "email" : "username"}
                autoCapitalize="none"
                spellCheck={false}
                placeholder={register ? "you@example.com" : "Email or username"}
                maxLength={254}
                required
              />
            </label>
            {register && (
              <label>
                Username (optional)
                <input
                  name="username"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="Choose a username"
                  minLength={3}
                  maxLength={30}
                  pattern="[a-zA-Z0-9_]+"
                />
              </label>
            )}
            <label>
              Password
              <input
                name="password"
                type="password"
                autoComplete={register ? "new-password" : "current-password"}
                placeholder={
                  register ? "At least 12 characters" : "Enter your password"
                }
                minLength={register ? 12 : 1}
                maxLength={128}
                required
              />
            </label>
            {error && (
              <div className="form-error" role="alert">
                {error}
              </div>
            )}
            <button className="btn primary" disabled={busy}>
              {busy
                ? "Getting things ready…"
                : register
                  ? "Create your account"
                  : "Sign in"}
              <ArrowRight size={18} />
            </button>
          </form>
          {canRegister && (
            <p className="auth-switch">
              {register ? "Already have an account?" : "New around here?"}{" "}
              <button
                onClick={() => {
                  setRegister(!register);
                  setError("");
                }}
              >
                {register ? "Sign in" : "Create an account"}
              </button>
            </p>
          )}
          <div className="privacy-note">
            <ShieldCheck size={19} />
            <span>
              Private by design.
              <br />
              <small>Your training data lives on your own server.</small>
            </span>
          </div>
        </div>
        <span className="auth-copyright">
          {APP_NAME} · Your training, your progress.
        </span>
      </div>
    </div>
  );
}
