"use client";
import { useMemo, useState } from "react";
import type { AppState, Exercise } from "@/lib/model";
import {
  periodAnalysis,
  type TrainingPeriod,
  type TrainingMetric,
} from "@/lib/training-overview";
import { getReportUnit, toDisplay, unitLabel } from "@/lib/units";
import { num } from "./ui";
import MuscleBalance from "./muscle-balance";
import ChartSelection, { focusChartControl } from "./chart-selection";
import { useViewState } from "./view-memory";
const metrics: TrainingMetric[] = ["duration", "volume", "sets", "reps"];
const labels = {
  duration: "Duration",
  volume: "Volume",
  sets: "Sets",
  reps: "Reps",
};

export default function TrainingAnalytics({
  state,
  exercises,
  now = new Date(),
  period: sharedPeriod,
  view = "all",
}: {
  state: AppState;
  exercises: Exercise[];
  now?: Date;
  period?: TrainingPeriod;
  onInsights?: (period: TrainingPeriod) => void;
  view?: "all" | "activity" | "muscles";
}) {
  const [localPeriod, setLocalPeriod] = useViewState<TrainingPeriod>(
    "activity-period",
    28,
  );
  const period = sharedPeriod ?? localPeriod;
  const [selected, setSelected] = useState<{
    period: number;
    from: string;
  } | null>(null);
  const analysis = useMemo(
    () => periodAnalysis(state, exercises, period, now),
    [state, exercises, period, now],
  );
  const unit = getReportUnit(state.settings);
  const display = (value: number, key: TrainingMetric) =>
    key === "duration"
      ? `${num(value, 1)} min`
      : key === "volume"
        ? `${num(toDisplay(value, unit))} ${unitLabel(unit)}`
        : num(value);
  const date = (value: string) =>
    new Date(value + "T12:00:00").toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
  const bucketValue = (
    bucket: Omit<typeof analysis.current, "days">,
    key: TrainingMetric,
  ) =>
    key === "duration" && bucket.workouts > 0 && !bucket.durationLogs
      ? "Not logged"
      : `${display(bucket[key], key)}${key === "duration" && bucket.durationLogs < bucket.workouts ? " recorded" : ""}`;
  const maximum = Object.fromEntries(
    metrics.map((key) => [
      key,
      Math.max(1, ...analysis.buckets.map((b) => b[key])),
    ]),
  ) as Record<TrainingMetric, number>;
  const selection =
    selected?.period === period
      ? analysis.buckets.find((bucket) => bucket.from === selected.from)
      : null;
  return (
    <>
      {view !== "muscles" && (
        <section
          className="card training-analytics combined-training"
          aria-label="Training activity and comparisons"
        >
          {analysis.history.some((w) => w.injury) && (
            <p className="injury-context-hint">
              Includes shortened sessions. Activity totals reflect the work you
              logged.
            </p>
          )}
          <div className="analytics-heading">
            <div>
              <h2>Training activity</h2>
              <p>
                {date(analysis.from)} – {date(analysis.through)}
              </p>
            </div>
            {sharedPeriod === undefined && (
              <select
                aria-label="Training comparison period"
                value={period}
                onChange={(event) => {
                  setLocalPeriod(Number(event.target.value) as TrainingPeriod);
                  setSelected(null);
                }}
              >
                <option value={7}>Last 7 days</option>
                <option value={28}>Last 4 weeks</option>
                <option value={84}>Last 12 weeks</option>
                <option value={365}>Last year</option>
              </select>
            )}
          </div>
          <dl className="training-totals" aria-label="Period totals">
            {metrics.map((key) => (
              <div key={key} className={`metric-${key}`}>
                <dt>
                  <i aria-hidden="true" />
                  {labels[key]}
                </dt>
                <dd>{bucketValue(analysis.current, key)}</dd>
              </div>
            ))}
          </dl>
          <div
            className="combined-activity-chart"
            role="group"
            aria-label="Duration, volume, sets and reps by period"
          >
            {analysis.buckets.map((bucket, index) => (
              <button
                type="button"
                key={bucket.from}
                aria-pressed={selection?.from === bucket.from}
                aria-label={`${date(bucket.from)} to ${date(bucket.through)}: ${metrics.map((key) => `${labels[key]} ${bucketValue(bucket, key)}`).join(", ")}`}
                onClick={(event) => {
                  focusChartControl(event.currentTarget);
                  setSelected({ period, from: bucket.from });
                }}
              >
                <span className="combined-bar-group" aria-hidden="true">
                  {metrics.map((key) => (
                    <span
                      key={key}
                      className={`metric-${key}`}
                      style={{
                        height: `${bucket[key] ? Math.max(3, (bucket[key] / maximum[key]) * 100) : 0}%`,
                      }}
                    />
                  ))}
                </span>
                <small>
                  {analysis.buckets.length <= 7 ||
                  index === 0 ||
                  index === analysis.buckets.length - 1
                    ? bucket.label
                    : ""}
                </small>
              </button>
            ))}
          </div>
          <p className="combined-chart-note">
            Each colour uses its own scale. Tap a period for exact values.
          </p>
          <p className="activity-comparison">
            {analysis.current.workouts
              ? `${analysis.current.workouts} workouts · ${analysis.current.days} training days`
              : "Log a workout to start your activity chart"}
            {analysis.current.durationLogs < analysis.current.workouts
              ? ` · Time recorded for ${analysis.current.durationLogs}/${analysis.current.workouts} sessions`
              : ""}
          </p>
          {selection && (
            <ChartSelection
              className="activity-selection"
              onClose={() => setSelected(null)}
              closeLabel="Clear chart selection"
              title={
                <>
                  {date(selection.from)} – {date(selection.through)} ·{" "}
                  {selection.workouts} workouts
                </>
              }
            >
              <dl>
                {metrics.map((key) => (
                  <div key={key}>
                    <dt>{labels[key]}</dt>
                    <dd>{bucketValue(selection, key)}</dd>
                  </div>
                ))}
              </dl>
            </ChartSelection>
          )}
        </section>
      )}
      {view !== "activity" && (
        <section
          className="card weekly-muscle-card"
          aria-label="Muscle balance"
        >
          <div className="analytics-heading">
            <div>
              <h2>Muscle balance</h2>
              <p>
                {date(analysis.from)} – {date(analysis.through)} ·{" "}
                {analysis.muscles.filter((m) => m.current > 0).length} of 11
                groups
              </p>
            </div>
          </div>
          <MuscleBalance
            muscles={analysis.muscles}
            period={period}
            history={analysis.history}
            exercises={exercises}
            unit={unit}
          />
          <details className="weekly-muscle-details">
            <summary>Set counts & focus</summary>
            <dl>
              {analysis.muscles.map((m) => (
                <div key={m.muscle}>
                  <dt>{m.muscle}</dt>
                  <dd>{m.current} sets</dd>
                </div>
              ))}
            </dl>
            <p>
              Primary muscle working sets only. Warm-ups and sample logs are
              excluded.
            </p>
            {analysis.missing.length > 0 && (
              <p>
                No direct sets this period for{" "}
                {analysis.missing.slice(0, 3).join(", ")}
                {analysis.missing.length > 3
                  ? ` and ${analysis.missing.length - 3} more planned groups`
                  : ""}
                .
              </p>
            )}
          </details>
        </section>
      )}
    </>
  );
}
