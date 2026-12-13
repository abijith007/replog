"use client";
import { useMemo, useState } from "react";
import { ChevronRight, ChevronLeft, Scale, Info } from "lucide-react";
import type { AppState, Exercise } from "@/lib/model";
import { overallBodyweightStrength } from "@/lib/overall-strength";
import { pairedTrend } from "@/lib/paired-trend";
import {
  getBodyweightUnit,
  getReportUnit,
  toDisplay,
  unitLabel,
} from "@/lib/units";
import { useViewState } from "./view-memory";
import ExerciseVisual from "./exercise-visual";
import { num } from "./ui";
const date = (d: string) =>
  new Date(d + "T12:00:00").toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
const pc = (v: number | null) =>
  v === null
    ? "—"
    : (v > 0.049 ? "+" : v < -0.049 ? "−" : "") + num(Math.abs(v), 1) + "%";
export default function PairedTrend({
  state,
  exercises,
  onOpen,
}: {
  state: AppState;
  exercises: Exercise[];
  onOpen?: () => void;
}) {
  const [period, setSpan] = useViewState("paired-weeks", 8);
  const span = [4, 8, 12].includes(period) ? period : 8;
  const [selected, select] = useState<string>();
  const [all, setAll] = useState(false);
  const days = span * 7;
  const data = useMemo(
    () => overallBodyweightStrength(state, exercises, days),
    [state, exercises, days],
  );
  const {
    day,
    dates,
    lines,
    strengthChange,
    weightChange,
    relative,
    lifts,
    weight,
    strength,
    origin,
    ref,
  } = pairedTrend(data, selected);
  // Round the two extremes independently so one-sided trends still use the plot.
  const values = lines.flat().map((p) => p.value);
  const high = Math.max(0, ...values),
    low = Math.min(0, ...values);
  const roughStep = Math.max(0.5, (high - low) / 4);
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const tick =
    [1, 2, 2.5, 5, 10].find((n) => n * magnitude >= roughStep)! * magnitude;
  const top = Math.max(1, Math.ceil(high / tick)),
    bottom = Math.min(-1, Math.floor(low / tick));
  const ticks = Array.from(
    { length: top - bottom + 1 },
    (_, i) => (top - i) * tick,
  );
  const unit = getBodyweightUnit(state.settings),
    liftUnit = getReportUnit(state.settings);
  const setText = (r: { weight: number; reps: number }) =>
    `${num(toDisplay(r.weight, liftUnit), 2)} ${unitLabel(liftUnit)} × ${r.reps}`;
  const time = (d: string) => Date.parse(d);
  const start = time(dates[0]),
    end = time(dates.at(-1)!);
  const x = (d: string) =>
    end === start ? 50 : (100 * (time(d) - start)) / (end - start);
  const y = (v: number) => 5 + (90 * (top - v / tick)) / (top - bottom);
  const index = day ? dates.indexOf(day) : 0;
  const choose = (i: number) => {
    select(dates[Math.max(0, Math.min(dates.length - 1, i))]);
    setAll(false);
  };
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect(),
      value = (100 * (e.clientX - box.left)) / box.width;
    choose(
      dates.reduce(
        (best, d, i) =>
          Math.abs(x(d) - value) < Math.abs(x(dates[best]) - value) ? i : best,
        0,
      ),
    );
  };
  const chart = (
    <>
      <div className="pt-head">
        <strong>Strength &amp; weight</strong>
        {onOpen ? (
          <span>
            {span} weeks <ChevronRight size={15} />
          </span>
        ) : (
          <div className="pt-period">
            {[4, 8, 12].map((n) => (
              <button
                key={n}
                aria-pressed={span === n}
                onClick={() => {
                  setSpan(n);
                  select(undefined);
                  setAll(false);
                }}
              >
                {n}W
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="pt-readings" aria-live={onOpen ? "off" : "polite"}>
        {["Strength", "Bodyweight"].map((label, i) => (
          <span key={label}>
            <span className="pt-key">
              <i />
              {label}
            </span>
            <b>{pc([strengthChange, weightChange][i])}</b>
            {!onOpen && (
              <small>
                {
                  [
                    strength ? date(strength.date) : "Repeat a lift",
                    weight
                      ? `${num(toDisplay(weight.weight, unit), 1)} ${unitLabel(unit)}`
                      : "Log weight",
                  ][i]
                }
              </small>
            )}
          </span>
        ))}
      </div>
      {day && dates.length > 1 ? (
        <div className="pt-plot">
          <div className="pt-canvas">
            {ticks.map((v) => (
              <span key={v} className="pt-axis" style={{ top: y(v) + "%" }}>
                {v > 0 ? "+" : ""}
                {v}%
              </span>
            ))}
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              {ticks.map(y).map((h) => (
                <path
                  key={h}
                  d={`M0 ${h}H100`}
                  stroke="var(--line)"
                  strokeDasharray={h === y(0) ? "4 4" : undefined}
                  strokeWidth={h === y(0) ? 2 : 1}
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              {lines.map((line, i) => (
                <path
                  key={i}
                  d={line
                    .map(
                      (p, j) =>
                        `${line[j - 1]?.segment === p.segment ? "L" : "M"}${x(p.date)},${y(p.value)}`,
                    )
                    .join(" ")}
                  fill="none"
                  stroke={i ? "var(--pt-blue)" : "var(--accent-ink)"}
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                  strokeWidth="2.5"
                />
              ))}
            </svg>
            <span className="pt-cursor" style={{ left: x(day) + "%" }} />
            {lines.map((line, i) =>
              line.map((p, j) => (
                <i
                  key={i + p.date}
                  data-active={day === p.date}
                  data-end={line[j + 1]?.segment !== p.segment}
                  className="pt-marker"
                  style={{
                    left: x(p.date) + "%",
                    top: y(p.value) + "%",
                    color: i ? "var(--pt-blue)" : "var(--accent-ink)",
                  }}
                />
              )),
            )}
            {!onOpen && (
              <div
                className="pt-touch"
                tabIndex={0}
                role="slider"
                aria-label="Training date"
                aria-valuenow={index}
                aria-valuemin={0}
                aria-valuemax={dates.length - 1}
                aria-valuetext={date(day)}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  move(e);
                }}
                onPointerMove={(e) => {
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e);
                }}
                onKeyDown={(e) => {
                  if (
                    ["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)
                  ) {
                    e.preventDefault();
                    choose(
                      e.key === "Home"
                        ? 0
                        : e.key === "End"
                          ? dates.length - 1
                          : index + (e.key === "ArrowLeft" ? -1 : 1),
                    );
                  }
                }}
              />
            )}
          </div>
          <div className="pt-dates">
            <span>{date(dates[0])}</span>
            {end - start >= 172800000 && (
              <span>
                {date(new Date((start + end) / 2).toISOString().slice(0, 10))}
              </span>
            )}
            <span>{date(dates.at(-1)!)}</span>
          </div>
        </div>
      ) : (
        <p className="fineprint">
          Log weigh-ins and repeat a weighted exercise to build your trend.
        </p>
      )}
      {relative !== null && (
        <span className="pt-relative">
          <Scale size={15} />
          Strength per {unit}
          <b>{pc(relative)}</b>
        </span>
      )}
    </>
  );
  if (onOpen)
    return (
      <button
        className="pt-card pt-mini"
        onClick={onOpen}
        aria-label="View overall strength progress"
      >
        {chart}
      </button>
    );
  return (
    <div className="pt-grid">
      <section className="pt-card">
        {chart}
        <div className="pt-foot">
          {day && (
            <div>
              <button
                disabled={!index}
                aria-label="Previous date"
                onClick={() => choose(index - 1)}
              >
                <ChevronLeft size={17} />
              </button>
              <b>{date(day)}</b>
              <button
                disabled={index === dates.length - 1}
                aria-label="Next date"
                onClick={() => choose(index + 1)}
              >
                <ChevronRight size={17} />
              </button>
            </div>
          )}
          <details>
            <summary>
              <Info size={15} /> How it works
            </summary>
            <p>
              Strength compares matched lifts from{" "}
              {origin ? date(origin.date) : "your first training date"} in this
              period. Bodyweight uses daily weigh-ins
              {ref ? " relative to " + date(ref.date) : ""}. Relative strength
              tracks the change in strength per unit of bodyweight. Both pairs
              of readings must be within six days.
            </p>
            {weight && <p>Weight reading · {date(weight.date)}</p>}
          </details>
        </div>
        {data.injuryEvents.length > 0 && (
          <small>
            Injury or pain logged · See the detailed chart for flags.
          </small>
        )}
      </section>
      <section className="pt-card">
        <div className="pt-head">
          <strong>Lift changes</strong>
          <span>
            {origin &&
              strength &&
              date(origin.date) + " → " + date(strength.date)}
          </span>
        </div>
        {lifts.length === 0 && (
          <p className="fineprint">
            Repeat a lift at the same gym to compare sets.
          </p>
        )}
        {lifts.slice(0, all ? undefined : 3).map((l) => (
          <div className="pt-lift" key={l.id}>
            <ExerciseVisual
              exercise={exercises.find((e) => e.id === l.exerciseId)}
            />
            <span>
              <b>{l.name}</b>
              <small>
                {l.muscle} · {setText(l.first)} → {setText(l.last)}
              </small>
            </span>
            <b
              style={{
                color:
                  l.delta > 0 ? "var(--theme-success,#207658)" : "var(--muted)",
              }}
            >
              {pc(l.delta)}
            </b>
          </div>
        ))}
        {lifts.length > 3 && (
          <button className="text-btn" onClick={() => setAll(!all)}>
            {all ? "Show less" : `All ${lifts.length} lifts`}
          </button>
        )}
      </section>
    </div>
  );
}
