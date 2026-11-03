"use client";
import { useState } from "react";
import { Check, Pencil, Plus, Target, Trash2 } from "lucide-react";
import {
  type AppState,
  type Exercise,
  type TrainingGoal,
  goalSchema,
  uid,
} from "@/lib/model";
import { goalProgress } from "@/lib/training-upgrades";
import { getReportUnit, toDisplay, toKg, unitLabel } from "@/lib/units";
import { Modal, num } from "./ui";
import NumberField from "./number-field";
export default function TrainingGoals({
  state,
  exercises,
  onChange,
}: {
  state: AppState;
  exercises: Exercise[];
  onChange: (goals: TrainingGoal[]) => void;
}) {
  const [editing, setEditing] = useState<TrainingGoal | null>(null),
    [error, setError] = useState(""),
    [removing, setRemoving] = useState<string | null>(null),
    unit = getReportUnit(state.settings),
    goals = state.goals ?? [],
    lifts = exercises.filter((e) => e.tracking !== "cardio");
  function save(event: React.FormEvent) {
    event.preventDefault();
    const parsed = goalSchema.safeParse(editing);
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    onChange(
      goals.some((g) => g.id === parsed.data.id)
        ? goals.map((g) => (g.id === parsed.data.id ? parsed.data : g))
        : [...goals, parsed.data],
    );
    setEditing(null);
    setError("");
  }
  return (
    <section className="card training-goals" id="training-goals">
      <div className="card-heading">
        <div>
          <span className="eyebrow">
            <Target size={14} />
            SOMETHING TO WORK TOWARD
          </span>
          <h2>Your goals</h2>
          <p>
            Measured from your logged workouts. Sample workouts never count.
          </p>
        </div>
        <button
          className="btn secondary"
          disabled={goals.length >= 50}
          onClick={() => {
            setError("");
            setEditing({
              id: uid(),
              kind: "strength",
              exerciseId: lifts[0]?.id ?? "bench",
              weight: 60,
              reps: 5,
              createdAt: new Date().toISOString(),
            });
          }}
        >
          <Plus size={16} />
          Add goal
        </button>
      </div>
      {!goals.length && (
        <div className="goals-empty">
          <Target size={24} />
          <p>
            Choose a lift target or a weekly training goal. Your logs will
            update it automatically.
          </p>
        </div>
      )}
      <div className="goals-grid">
        {goals.map((goal) => {
          const progress = goalProgress(goal, state),
            name =
              goal.kind === "weekly"
                ? `${goal.sessions} workouts this week`
                : `${exercises.find((e) => e.id === goal.exerciseId)?.name ?? "Lift"} · ${num(toDisplay(goal.weight, unit), 2)} ${unitLabel(unit)} × ${goal.reps}`;
          return (
            <article
              className={
                "training-goal-card " + (progress.achieved ? "achieved" : "")
              }
              key={goal.id}
            >
              <div className="training-goal-card-head">
                <div className="training-goal-title">
                  <strong>
                    {goal.kind === "weekly"
                      ? "Weekly consistency"
                      : (exercises.find((e) => e.id === goal.exerciseId)
                          ?.name ?? "Lift")}
                  </strong>
                  <span>
                    {goal.kind === "weekly"
                      ? `${goal.sessions} workouts per week`
                      : `${num(toDisplay(goal.weight, unit), 2)} ${unitLabel(unit)} × ${goal.reps} reps`}
                  </span>
                </div>
                <button
                  className="icon-btn"
                  aria-label={`Edit goal ${name}`}
                  onClick={() => {
                    setEditing(goal);
                    setError("");
                  }}
                >
                  <Pencil size={15} />
                </button>
                <button
                  className="icon-btn"
                  aria-label={`Remove goal ${name}`}
                  onClick={() => setRemoving(goal.id)}
                >
                  <Trash2 size={15} />
                </button>
              </div>
              <div
                className="goal-meter"
                role="progressbar"
                aria-label={name}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(progress.fraction * 100)}
              >
                <span style={{ width: `${progress.fraction * 100}%` }} />
              </div>
              <p>
                {progress.achieved ? (
                  <>
                    <Check size={14} />
                    Goal reached{goal.kind === "weekly" ? " this week" : ""}
                  </>
                ) : goal.kind === "weekly" ? (
                  `${progress.value} of ${goal.sessions} logged workouts · Sunday–Saturday`
                ) : progress.evidence ? (
                  `Best at ${goal.reps}+ reps: ${num(toDisplay(progress.value, unit), 2)} ${unitLabel(unit)}`
                ) : (
                  `No working set at ${goal.reps}+ reps logged yet.`
                )}
              </p>
              {goal.kind === "strength" && progress.evidence && (
                <small>
                  Logged{" "}
                  {new Date(progress.evidence.startedAt).toLocaleDateString()} ·{" "}
                  {progress.evidence.name}
                </small>
              )}
              {goal.kind === "weekly" && (
                <small>
                  Resets each Sunday. Counts completed sessions, including
                  manually logged workouts.
                </small>
              )}
            </article>
          );
        })}
      </div>
      {editing && (
        <Modal
          title={
            goals.some((g) => g.id === editing.id)
              ? "Edit training goal"
              : "New training goal"
          }
          onClose={() => setEditing(null)}
        >
          <form onSubmit={save}>
            <label>
              Goal type
              <select
                value={editing.kind}
                onChange={(event) =>
                  setEditing(
                    event.target.value === "weekly"
                      ? {
                          id: editing.id,
                          createdAt: editing.createdAt,
                          kind: "weekly",
                          sessions: state.settings.weeklyGoal,
                        }
                      : {
                          id: editing.id,
                          createdAt: editing.createdAt,
                          kind: "strength",
                          exerciseId: lifts[0]?.id ?? "bench",
                          weight: 60,
                          reps: 5,
                        },
                  )
                }
              >
                <option value="strength">Lift a target weight for reps</option>
                <option value="weekly">Train consistently each week</option>
              </select>
            </label>
            {editing.kind === "strength" ? (
              <>
                <label>
                  Exercise
                  <select
                    value={editing.exerciseId}
                    onChange={(event) =>
                      setEditing({ ...editing, exerciseId: event.target.value })
                    }
                  >
                    {lifts.map((e) => (
                      <option value={e.id} key={e.id}>
                        {e.name} · {e.equipment}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="form-grid">
                  <label>
                    Target weight ({unitLabel(unit)})
                    <NumberField
                      aria-label="Goal target weight"
                      value={toDisplay(editing.weight, unit)}
                      min={0}
                      max={toDisplay(2000, unit)}
                      required
                      step="any"
                      onValueChange={(v) => {
                        if (v !== null)
                          setEditing({ ...editing, weight: toKg(v, unit) });
                      }}
                    />
                  </label>
                  <label>
                    Target reps
                    <NumberField
                      aria-label="Goal target reps"
                      value={editing.reps}
                      min={1}
                      max={999}
                      step={1}
                      decimals={0}
                      required
                      onValueChange={(v) => {
                        if (v !== null) setEditing({ ...editing, reps: v });
                      }}
                    />
                  </label>
                </div>
                <p className="instruction-text">
                  Reached when you log one working set at or above both targets.
                  Warm-ups, unfinished sets and estimated one-rep maxes do not
                  count.
                </p>
              </>
            ) : (
              <label>
                Workouts per week
                <NumberField
                  aria-label="Goal workouts per week"
                  value={editing.sessions}
                  min={1}
                  max={7}
                  step={1}
                  decimals={0}
                  required
                  onValueChange={(v) => {
                    if (v !== null) setEditing({ ...editing, sessions: v });
                  }}
                />
              </label>
            )}
            {error && (
              <p role="alert" className="form-error">
                {error}
              </p>
            )}
            <button className="btn primary full" type="submit">
              Save goal
            </button>
          </form>
        </Modal>
      )}
      {removing && (
        <Modal
          title="Remove this goal?"
          subtitle="Your workouts and records stay saved."
          onClose={() => setRemoving(null)}
        >
          <div className="modal-actions">
            <button className="btn secondary" onClick={() => setRemoving(null)}>
              Keep goal
            </button>
            <button
              className="btn danger"
              onClick={() => {
                onChange(goals.filter((g) => g.id !== removing));
                setRemoving(null);
              }}
            >
              Remove goal
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
