"use client";
import { useId, useState } from "react";
import { ChevronDown, TrendingUp } from "lucide-react";
import type { AppState, Exercise, WeightUnit } from "@/lib/model";
import {
  type SessionPerformance,
  weeklyWorkCapacity,
  routineWorkComparison,
} from "@/lib/session-performance";
import { localDate } from "@/lib/training";
import { toDisplay, unitLabel } from "@/lib/units";
import { num } from "./ui";
import ChartSelection, { focusChartControl } from "./chart-selection";

const label = (date: string) =>
  new Date(date + "T12:00:00").toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
const percent = (value: number | null) =>
  value === null ? "Baseline" : `${value > 0 ? "+" : ""}${num(value, 1)}%`;
const setsLabel = (count: number) => `${count} ${count === 1 ? "set" : "sets"}`;

export function PerformanceRows({
  rows,
  unit,
}: {
  rows: SessionPerformance[];
  unit: WeightUnit;
}) {
  const load = (value: number) =>
    `${num(toDisplay(value, unit), 2)} ${unitLabel(unit)}`;
  const work = (value: number) =>
    `${num(toDisplay(value, unit))} ${unitLabel(unit)}·reps`;
  return (
    <div className="performance-rows">
      {rows.map((row) => (
        <section
          className="performance-row"
          key={`${row.workoutId}:${row.exerciseId}`}
        >
          <div className="performance-row-heading">
            <strong>{row.name}</strong>
            <span>{row.muscle}</span>
          </div>
          <dl>
            <div>
              <dt>Top load</dt>
              <dd>
                {row.previous ? `${load(row.previous.topWeight)} → ` : ""}
                {load(row.current.topWeight)}
              </dd>
            </div>
            <div>
              <dt>Sets / total reps</dt>
              <dd>
                {row.previous
                  ? `${row.previous.sets} / ${row.previous.reps} → `
                  : ""}
                {row.current.sets} / {row.current.reps}
              </dd>
            </div>
            <div>
              <dt>Total work</dt>
              <dd>
                {row.previous ? `${work(row.previous.volume)} → ` : ""}
                {work(row.current.volume)}
              </dd>
            </div>
            <div>
              <dt>Work change</dt>
              <dd>{percent(row.volumeChange)}</dd>
            </div>
          </dl>
          {row.sharedLoad && (
            <p className="performance-load-reps">
              At {load(row.sharedLoad.weight)}:{" "}
              {setsLabel(row.sharedLoad.previous.sets)} /{" "}
              {row.sharedLoad.previous.reps} reps →{" "}
              {setsLabel(row.sharedLoad.current.sets)} /{" "}
              {row.sharedLoad.current.reps} reps
            </p>
          )}
          {row.previous &&
            row.matchedSets > 0 &&
            row.current.sets !== row.previous.sets && (
              <small>
                Same {row.matchedSets} heaviest sets:{" "}
                {percent(row.matchedWorkChange)} work.
              </small>
            )}
          <small>
            {row.previous
              ? `vs ${label(row.previous.date)} · ${row.workoutName}`
              : "First comparable session"}
          </small>
        </section>
      ))}
    </div>
  );
}

export default function WorkCapacity({
  state,
  exercises,
  records,
  days,
  unit,
}: {
  state: AppState;
  exercises: Exercise[];
  records: SessionPerformance[];
  days: number;
  unit: WeightUnit;
}) {
  const data = weeklyWorkCapacity(state, exercises, days);
  const [selected, setSelected] = useState<string | null>(null);
  const [showWin, setShowWin] = useState(false);
  const winId = useId();
  const routineId = useId();
  const [showRoutine, setShowRoutine] = useState(false);
  const routine = routineWorkComparison(state, exercises);
  const week = data.weeks.find((row) => row.start === selected) ?? data.current;
  const maximum = Math.max(
    1,
    ...data.weeks.flatMap((row) => [row.current.volume, row.baseline.volume]),
  );
  const work = (value: number) => num(toDisplay(value, unit));
  const compact = (value: number) =>
    new Intl.NumberFormat(undefined, {
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(toDisplay(value, unit));
  const range = (from: string, to: string) =>
    from === to ? label(from) : `${label(from)}–${label(to)}`;
  const latestDate = records.find(
    (row) => row.date >= data.weeks[0].start,
  )?.date;
  const latest = records.filter((row) => row.date === latestDate);
  const wins = latest.filter((row) => row.improved);
  const atTop =
    wins
      .slice()
      .sort(
        (a, b) =>
          (b.sharedLoad?.current.sets ?? 0) -
            (b.sharedLoad?.previous.sets ?? 0) -
            ((a.sharedLoad?.current.sets ?? 0) -
              (a.sharedLoad?.previous.sets ?? 0)) ||
          b.current.topWeight - a.current.topWeight,
      )
      .find(
        (row) =>
          row.sharedLoad &&
          row.sharedLoad.current.reps > row.sharedLoad.previous.reps,
      ) ??
    wins.find((row) => (row.loadChange ?? 0) > 0.1) ??
    wins[0];
  const reason = week.limited
    ? "Pain-limited week · comparison paused"
    : week.lighter
      ? "Planned lighter week · comparison paused"
      : !week.baseline.volume
        ? "First baseline · no prior work logged"
        : !week.current.volume
          ? "No weighted work logged yet"
          : !week.sameMix
            ? "Different lift mix · volume only"
            : "Same lifts · weekly volume";
  if (!data.weeks.some((row) => row.current.volume || row.current.excluded))
    return (
      <section className="work-capacity" aria-label="Work capacity">
        <div className="work-capacity-heading">
          <h3>Weekly work</h3>
        </div>
        <p className="weekly-work-context">
          Log weighted sets to build your volume baseline.
        </p>
      </section>
    );
  return (
    <section className="work-capacity" aria-label="Work capacity">
      <div className="work-capacity-heading">
        <div>
          <h3>Work capacity</h3>
          <span>Weekly volume · Sun–Sat</span>
        </div>
      </div>
      <div className="weekly-work-comparison" aria-live="polite">
        <div>
          <span>
            {week.start === data.current.start ? "This week" : "Selected week"}
            {week.partial ? " so far" : ""}
          </span>
          <strong>
            {work(week.current.volume)} <small>{unitLabel(unit)}·reps</small>
          </strong>
          <small>
            {range(week.start, week.end)} · {week.current.sessions}{" "}
            {week.current.sessions === 1 ? "session" : "sessions"}
          </small>
        </div>
        <div>
          <span>Baseline · {week.partial ? "same days" : "previous week"}</span>
          <strong>
            {week.baseline.volume ? work(week.baseline.volume) : "—"}{" "}
            <small>
              {week.baseline.volume ? `${unitLabel(unit)}·reps` : ""}
            </small>
          </strong>
          <small>
            {range(week.baselineStart, week.baselineEnd)} ·{" "}
            {week.baseline.sessions}{" "}
            {week.baseline.sessions === 1 ? "session" : "sessions"}
          </small>
        </div>
      </div>
      <div className="weekly-work-legend">
        <span>Logged work</span>
        <span>Previous week{data.current.partial ? " / same days" : ""}</span>
      </div>
      <div className="weekly-work-scroll">
        <div
          className="weekly-work-chart"
          style={{
            gridTemplateColumns: `repeat(${data.weeks.length}, minmax(44px, 1fr))`,
          }}
          role="group"
          aria-label="Weekly work volume. Tap a week for exercises, sets and reps"
        >
          {data.weeks.map((row) => (
            <button
              type="button"
              key={row.start}
              className="weekly-work-bar"
              aria-pressed={row.start === week.start}
              onClick={(event) => {
                focusChartControl(event.currentTarget);
                setSelected(selected === row.start ? null : row.start);
              }}
            >
              <span className="sr-only">Weekly volume, </span>
              <span className="weekly-work-value">
                {row.current.volume ? compact(row.current.volume) : "—"}
              </span>
              <span className="weekly-work-columns" aria-hidden="true">
                <i
                  className="weekly-work-previous"
                  style={{
                    height: `${(row.baseline.volume / maximum) * 100}%`,
                  }}
                />
                <i
                  className="weekly-work-current"
                  style={{ height: `${(row.current.volume / maximum) * 100}%` }}
                />
              </span>
              <span>{label(row.start)}</span>
              <small>
                {row.start === data.current.start
                  ? "Now"
                  : row.limited
                    ? "Pain"
                    : row.lighter
                      ? "Lighter"
                      : ""}
              </small>
              <span className="sr-only">
                {" "}
                · {work(row.current.volume)} {unitLabel(unit)} times reps.
                Baseline {work(row.baseline.volume)}. Show exercises
              </span>
            </button>
          ))}
        </div>
      </div>
      <p className="weekly-work-context">{reason}</p>
      {selected && (
        <ChartSelection
          title={`${range(week.start, week.end)} · ${week.current.sets} sets · ${week.current.reps} reps`}
          onClose={() => setSelected(null)}
          closeLabel="Close work capacity details"
        >
          {week.current.rows.length ? (
            <PerformanceRows rows={week.current.rows} unit={unit} />
          ) : (
            <p>No eligible weighted sets this week.</p>
          )}
          {week.current.excluded > 0 && (
            <p>{week.current.excluded} pain-limited session(s) excluded.</p>
          )}
        </ChartSelection>
      )}
      {routine &&
        localDate(routine.current.startedAt) >= data.weeks[0].start && (
          <section
            className="routine-work-comparison"
            aria-label="Same routine comparison"
          >
            <button
              type="button"
              className="routine-work-toggle"
              aria-expanded={showRoutine}
              aria-controls={routineId}
              onClick={() => setShowRoutine(!showRoutine)}
            >
              <span>
                <strong>{routine.current.name} · matched work</strong>
                <small>
                  {label(localDate(routine.current.startedAt))}
                  {routine.previous
                    ? ` vs ${label(localDate(routine.previous.startedAt))}`
                    : " · first comparable session"}
                </small>
              </span>
              <b>
                {routine.paused ? "Paused" : percent(routine.change)}
                <ChevronDown size={14} aria-hidden="true" />
              </b>
            </button>
            <p>
              {routine.paused
                ? "Pain-limited or planned lighter session. No performance comparison."
                : routine.matched
                  ? `${work(routine.previousVolume)} → ${work(routine.currentVolume)} ${unitLabel(unit)}·reps · ${routine.matched}/${routine.total} lifts matched`
                  : "Repeat this routine at the same gym to build its baseline."}
            </p>
            <div id={routineId} hidden={!showRoutine}>
              {showRoutine && (
                <PerformanceRows rows={routine.rows} unit={unit} />
              )}
            </div>
          </section>
        )}
      {atTop && (
        <div className="weekly-work-win">
          <button
            type="button"
            className="work-win-toggle"
            aria-expanded={showWin}
            aria-controls={winId}
            onClick={() => setShowWin(!showWin)}
          >
            <TrendingUp size={16} aria-hidden="true" />
            <span>
              <small>
                {wins.length} {wins.length === 1 ? "lift" : "lifts"} improved ·{" "}
                {label(atTop.date)}
              </small>
              <strong>
                {atTop.name}:{" "}
                {atTop.sharedLoad &&
                atTop.sharedLoad.current.reps > atTop.sharedLoad.previous.reps
                  ? `+${atTop.sharedLoad.current.reps - atTop.sharedLoad.previous.reps} reps at ${num(toDisplay(atTop.sharedLoad.weight, unit), 2)} ${unitLabel(unit)}`
                  : (atTop.loadChange ?? 0) > 0.1
                    ? `+${num(toDisplay(atTop.current.topWeight - atTop.previous!.topWeight, unit), 2)} ${unitLabel(unit)} top load`
                    : `${percent(atTop.volumeChange)} work`}
              </strong>
              <small>
                {atTop.sharedLoad &&
                atTop.sharedLoad.current.reps > atTop.sharedLoad.previous.reps
                  ? `${setsLabel(atTop.sharedLoad.previous.sets)} / ${atTop.sharedLoad.previous.reps} reps → ${setsLabel(atTop.sharedLoad.current.sets)} / ${atTop.sharedLoad.current.reps} reps`
                  : `${work(atTop.previous!.volume)} → ${work(atTop.current.volume)} ${unitLabel(unit)}·reps`}
              </small>
            </span>
            <ChevronDown size={16} aria-hidden="true" />
          </button>
          <div id={winId} hidden={!showWin}>
            {showWin && (
              <PerformanceRows
                rows={[atTop, ...wins.filter((row) => row !== atTop)]}
                unit={unit}
              />
            )}
          </div>
        </div>
      )}
      <details className="weekly-work-method">
        <summary>What counts as work?</summary>
        <p>
          Volume = weight × reps across completed working sets. Weekly totals
          measure training dose, not maximal strength. More work can reflect
          extra sets or different exercises.
        </p>
        <p>
          Includes weighted lifts and lighter weeks. Warm-ups, samples, cardio,
          timed holds, bodyweight-only lifts and pain-limited sessions are
          excluded. A pain-limited or planned lighter week pauses the percentage
          comparison. Session details compare the same exercise, routine,
          variation and gym. New or swapped exercises are excluded from matched
          work.
        </p>
      </details>
    </section>
  );
}
