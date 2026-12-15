"use client";

import { useMemo, useState } from "react";
import { ChevronRight, Footprints, Plus, Scale } from "lucide-react";
import type { AppState, Exercise } from "@/lib/model";
import { overallBodyweightStrength } from "@/lib/overall-strength";
import { pairedTrend } from "@/lib/paired-trend";
import { addDays } from "@/lib/planning";
import { weeklyWorkCapacity } from "@/lib/session-performance";
import { stepSummary } from "@/lib/steps";
import {
  getBodyweightUnit,
  getReportUnit,
  toDisplay,
  unitLabel,
} from "@/lib/units";
import WorkCapacity from "./exercise-performance";
import MiniTrend from "./mini-trend";
import { Modal, num } from "./ui";
import { useViewState } from "./view-memory";

function signed(value: number, suffix: string) {
  return `${value >= 0.05 ? "+" : value <= -0.05 ? "−" : ""}${num(Math.abs(value), 1)}${suffix}`;
}

export default function HomeTrends({
  state,
  exercises,
  now,
  onSteps,
  onBodyweight,
  onStrength,
}: {
  state: AppState;
  exercises: Exercise[];
  now: Date;
  onSteps: () => void;
  onBodyweight: (history?: boolean) => void;
  onStrength: () => void;
}) {
  const [showWork, setShowWork] = useState(false);
  // Follow the same window and baseline as the detailed Strength chart.
  const [period] = useViewState("paired-weeks", 8);
  const span = [4, 8, 12].includes(period) ? period : 8;
  const { data, trend, weekly } = useMemo(() => {
    const data = overallBodyweightStrength(state, exercises, span * 7, now);
    return {
      data,
      trend: pairedTrend(data),
      weekly: weeklyWorkCapacity(state, exercises, span * 7, now),
    };
  }, [state, exercises, span, now]);
  const unit = getBodyweightUnit(state.settings);
  const report = getReportUnit(state.settings);
  const steps = stepSummary(state, data.today);
  const weight = (kg: number) => num(toDisplay(kg, unit), 1);
  const previous = data.weights.filter(
    (p) =>
      p.date >= addDays(data.today, -13) && p.date < addDays(data.today, -6),
  );
  const weightDelta =
    data.average !== null && previous.length
      ? data.average -
        previous.reduce((sum, p) => sum + p.weight, 0) / previous.length
      : null;
  const work = weekly.current;
  // Use the same Sunday-to-today interval for every point in this sparkline.
  const workPoints = weekly.weeks.slice(-span).map((w) => {
    const through = addDays(w.start, now.getDay());
    const volume = w.current.rows.reduce(
      (sum, r) => (r.date <= through ? sum + r.current.volume : sum),
      0,
    );
    return { date: w.start, value: toDisplay(volume, report) };
  });
  const workCaption =
    work.limited || work.lighter
      ? "Paused"
      : !work.current.volume
        ? "Log a set"
        : work.change === null
          ? "No baseline"
          : work.partial
            ? now.getDay() === 0
              ? "vs last Sun"
              : `vs last Sun–${now.toLocaleDateString("en-US", { weekday: "short" })}`
            : "vs last week";
  const count = trend.lifts.length;
  return (
    <section className="home-trends" aria-label="At a glance">
      <div className="daily-actions">
        <button
          onClick={onSteps}
          title={`Daily goal · ${num(steps.goal)} steps`}
          aria-label={
            steps.today === null ? "Log today’s steps" : "Edit today’s steps"
          }
        >
          <Footprints size={16} />
          {steps.today !== null && steps.goal > 0 && (
            <span
              className="step-fill"
              aria-hidden="true"
              style={{
                width: Math.min(100, (steps.today * 100) / steps.goal) + "%",
              }}
            />
          )}
          <span>Steps</span>
          <strong>{steps.today === null ? "—" : num(steps.today)}</strong>
          <Plus size={16} />
        </button>
        <button onClick={() => onBodyweight()} aria-label="Log weight">
          <Scale size={16} />
          <span>Weight</span>
          <strong>
            {data.latest ? (
              <>
                {weight(data.latest.weight)} <small>{unitLabel(unit)}</small>
              </>
            ) : (
              "—"
            )}
          </strong>
          <Plus size={16} />
        </button>
      </div>
      <div className="progress-overview-tiles">
        <button onClick={() => onBodyweight(true)} title="View weight history">
          <div>7-day weight</div>
          <strong>
            {data.average === null ? (
              "—"
            ) : (
              <>
                {weight(data.average)} <small>{unitLabel(unit)}</small>
              </>
            )}
          </strong>
          <MiniTrend
            points={data.weights.map((p) => ({
              date: p.date,
              value: toDisplay(p.weight, unit),
            }))}
            kind="weight"
            label={`Weight in ${unitLabel(unit)} over ${span} weeks`}
          />
          <small>
            {weightDelta === null
              ? data.averageDays
                ? `${data.averageDays}/7 logged`
                : "Log weight"
              : `${signed(toDisplay(weightDelta, unit), " " + unit)} vs last wk`}
          </small>
        </button>
        <button onClick={onStrength} title="View overall strength trend">
          <div>Strength</div>
          <strong>
            {trend.strengthChange === null
              ? "—"
              : signed(trend.strengthChange, "%")}
          </strong>
          <MiniTrend
            points={trend.lines[0]}
            kind="strength"
            label={`Matched lifts over ${span} weeks`}
          />
          <small>
            {count
              ? `${count} matched ${count === 1 ? "lift" : "lifts"}`
              : "Repeat a lift"}
          </small>
        </button>
        <button
          onClick={() => setShowWork(true)}
          title="View weekly work capacity"
        >
          <div>Weekly work</div>
          <strong>
            {work.change === null ? "—" : signed(work.change, "%")}
          </strong>
          <MiniTrend
            points={workPoints.some((p) => p.value > 0) ? workPoints : []}
            kind="work"
            label={`Weekly volume through ${now.toLocaleDateString(undefined, { weekday: "long" })} in ${unitLabel(report)} × reps`}
          />
          <small>{workCaption}</small>
        </button>
      </div>
      {trend.relative !== null && (
        <button className="relative-row" onClick={onStrength}>
          <Scale size={16} />
          <span>Relative strength</span>
          <span className="sr-only">{span} weeks</span>
          <strong>{signed(trend.relative, "%")}</strong>
          <ChevronRight size={16} />
        </button>
      )}
      {showWork && (
        <Modal title="Work capacity" onClose={() => setShowWork(false)} wide>
          <WorkCapacity
            state={state}
            exercises={exercises}
            records={weekly.records}
            days={span * 7}
            unit={report}
          />
        </Modal>
      )}
    </section>
  );
}
