"use client";
import { InjuryNote } from "./injury-note";
import { useEffect, useId, useRef, useState, type MouseEvent } from "react";
import {
  CalendarDays,
  Flag,
  X,
  History,
  Pencil,
  Plus,
  Scale,
  ChevronLeft,
  ChevronRight,
  Trash2,
} from "lucide-react";
import type { AppState, Exercise, WeightUnit } from "@/lib/model";
import { uid } from "@/lib/model";
import { type WeighIn } from "@/lib/bodyweight-strength";
import {
  overallBodyweightStrength,
  strengthPresentation,
} from "@/lib/overall-strength";
import { sessionPerformance } from "@/lib/session-performance";
import StrengthContributors from "./strength-contributors";
import WorkCapacity, { PerformanceRows } from "./exercise-performance";
import { localDate } from "@/lib/training";
import {
  getBodyweightUnit,
  getReportUnit,
  toDisplay,
  toKg,
  unitLabel,
} from "@/lib/units";
import { Modal, num } from "./ui";
import NumberField from "./number-field";
import Pagination from "./pagination";
import ChartSelection, { focusChartControl } from "./chart-selection";
import { useViewState } from "./view-memory";

const dateLabel = (date: string) =>
  new Date(date + "T12:00:00").toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
const percent = (value: number | null) =>
  value === null ? "Baseline" : `${value > 0 ? "+" : ""}${num(value, 1)}%`;

export default function BodyweightStrength({
  state,
  exercises,
  onLog,
  onEntries,
  period,
}: {
  state: AppState;
  exercises: Exercise[];
  onLog: () => void;
  onMeasures: () => void;
  onEntries?: () => void;
  period?: number;
}) {
  const [days, setDays] = useState(84);
  const [selection, setSelection] = useState<{
    date: string;
    series: string;
  } | null>(null);
  const [selectedInjuryDate, setSelectedInjuryDate] = useState<string | null>(
    null,
  );
  const svg = useRef<SVGSVGElement>(null);
  const chartShell = useRef<HTMLDivElement>(null);
  const [chartSize, setChartSize] = useState({ width: 520, height: 180 });
  const data = overallBodyweightStrength(state, exercises, period ?? days);
  const performances = sessionPerformance(state, exercises);
  const strengthLabel = strengthPresentation(data).label;
  const driverPoint = data.strength.at(-1);
  const selectedStrength =
    selection?.series === "lift-series" ||
    selection?.series === "both" ||
    selection?.series === "trend"
      ? data.strength.find((point) => point.date === selection.date)
      : undefined;
  const selectedWeight =
    selection?.series === "body-series" || selection?.series === "both"
      ? data.weights.find((point) => point.date === selection.date)
      : undefined;
  const selectedPerformances = selectedStrength
    ? performances.filter((row) => row.date === selection?.date)
    : [];
  const liftUnit = getReportUnit(state.settings);
  const setLabel = (set: { weight: number; reps: number }) =>
    `${num(toDisplay(set.weight, liftUnit), 2)} ${unitLabel(liftUnit)} × ${set.reps}`;
  const bodyUnit = getBodyweightUnit(state.settings);
  const weight = (value: number) =>
    `${num(toDisplay(value, bodyUnit), 1)} ${unitLabel(bodyUnit)}`;
  const dates = [
    ...new Set([
      ...data.weights.map((point) => point.date),
      ...data.strength.map((point) => point.date),
      ...data.injuryEvents.map((event) => event.date),
    ]),
  ].sort();
  const hasPoints = dates.length > 0;
  useEffect(() => {
    if (!svg.current) return;
    const observer = new ResizeObserver(([entry]) =>
      setChartSize({
        width: Math.max(220, Math.round(entry.contentRect.width)),
        height: Math.max(120, Math.round(entry.contentRect.height)),
      }),
    );
    observer.observe(svg.current);
    return () => observer.disconnect();
  }, [hasPoints]);
  const weightPoints = data.weights.map((point) => ({
    date: point.date,
    value: (point.weight / data.weightBaseline! - 1) * 100,
  }));
  const strengthPoints = data.strength.map((point) => ({
    date: point.date,
    value: point.index - 100,
    segment: point.segment,
  }));
  const averagePoints = data.strength.map((point) => ({
    date: point.date,
    value: point.averageIndex - 100,
    segment: point.segment,
  }));
  const extent = Math.max(
    5,
    Math.ceil(
      Math.max(
        0,
        ...weightPoints.map((point) => Math.abs(point.value)),
        ...strengthPoints.map((point) => Math.abs(point.value)),
        ...averagePoints.map((point) => Math.abs(point.value)),
      ) / 5,
    ) * 5,
  );
  const dayTime = (date: string) => Date.parse(date + "T12:00:00Z");
  const first = dates[0],
    last = dates.at(-1);
  const x = (date: string) =>
    first === last
      ? chartSize.width / 2
      : 44 +
        ((dayTime(date) - dayTime(first)) / (dayTime(last!) - dayTime(first))) *
          (chartSize.width - 76);
  const plotTop = data.injuryEvents.length ? 44 : 18;
  const plotBottom = chartSize.height - 36;
  const centre = (plotTop + plotBottom) / 2;
  const y = (value: number) =>
    centre - (value / extent) * ((plotBottom - plotTop) / 2);
  const sharedDates = new Set(
    weightPoints
      .filter((point) => {
        const strength = strengthPoints.find(
          (other) => other.date === point.date,
        );
        return strength && Math.abs(y(strength.value) - y(point.value)) < 44;
      })
      .map((point) => point.date),
  );
  const touchPoints = [
    ...weightPoints.map((point) => {
      const strength = sharedDates.has(point.date)
        ? strengthPoints.find((other) => other.date === point.date)!
        : null;
      return {
        date: point.date,
        series: strength ? "both" : "body-series",
        position: strength
          ? (y(point.value) + y(strength.value)) / 2
          : y(point.value),
        anchors: strength
          ? [y(point.value), y(strength.value)]
          : [y(point.value)],
        label: strength
          ? `Weight and strength, ${dateLabel(point.date)}. Show details`
          : `Bodyweight, ${dateLabel(point.date)}, ${percent(point.value)}. Show details`,
      };
    }),
    ...strengthPoints
      .filter((point) => !sharedDates.has(point.date))
      .map((point) => ({
        date: point.date,
        series: "lift-series",
        position: y(point.value),
        anchors: [y(point.value)],
        label: `Strength, ${dateLabel(point.date)}, ${percent(point.value)}. Show details`,
      })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  const selectNearestPoint = (
    event: MouseEvent<HTMLElement>,
    keyboardPoint?: (typeof touchPoints)[number],
  ) => {
    if (event.detail === 0 && keyboardPoint) {
      setSelection({ date: keyboardPoint.date, series: keyboardPoint.series });
      return;
    }
    const bounds = chartShell.current?.getBoundingClientRect();
    if (!bounds || !touchPoints.length || !bounds.width || !bounds.height)
      return;
    const tapX =
      ((event.clientX - bounds.left) / bounds.width) * chartSize.width;
    const tapY =
      ((event.clientY - bounds.top) / bounds.height) * chartSize.height;
    const distance = (point: (typeof touchPoints)[number]) =>
      Math.min(
        ...point.anchors.map(
          (anchor) => (x(point.date) - tapX) ** 2 + (anchor - tapY) ** 2,
        ),
      );
    const nearest = touchPoints.reduce((best, point) =>
      distance(point) < distance(best) ? point : best,
    );
    chartShell.current
      ?.querySelector<HTMLButtonElement>(
        `[data-chart-date="${nearest.date}"][data-chart-series="${nearest.series}"]`,
      )
      ?.focus({ preventScroll: true });
    setSelection({ date: nearest.date, series: nearest.series });
  };
  const recordedDates = [...new Set(touchPoints.map((point) => point.date))];
  const selectedDateIndex = selection
    ? recordedDates.indexOf(selection.date)
    : -1;
  const selectRecordedDate = (date: string) => {
    const hasWeight = weightPoints.some((point) => point.date === date);
    const hasStrength = strengthPoints.some((point) => point.date === date);
    setSelection({
      date,
      series:
        hasWeight && hasStrength
          ? "both"
          : hasStrength
            ? "lift-series"
            : "body-series",
    });
  };
  const coverageCounts =
    driverPoint?.averageCoverage.map((lift) => lift.observations) ?? [];
  const coverageLabel = coverageCounts.length
    ? `${Math.min(...coverageCounts) === Math.max(...coverageCounts) ? Math.min(...coverageCounts) : `${Math.min(...coverageCounts)}–${Math.max(...coverageCounts)}`} of 3 training dates per lift`
    : "Log a weighted lift to start the average";
  const injuryClusters: { dates: string[]; position: number }[] = [];
  for (const date of [
    ...new Set(data.injuryEvents.map((event) => event.date)),
  ]) {
    const position = x(date),
      previous = injuryClusters.at(-1);
    if (previous && position - previous.position < 44) {
      previous.dates.push(date);
      previous.position =
        previous.dates.reduce((sum, value) => sum + x(value), 0) /
        previous.dates.length;
    } else injuryClusters.push({ dates: [date], position });
  }
  const activeCluster = injuryClusters.find(
    (cluster) =>
      selectedInjuryDate && cluster.dates.includes(selectedInjuryDate),
  );
  const selectedInjuries = activeCluster
    ? data.injuryEvents.filter((event) =>
        activeCluster.dates.includes(event.date),
      )
    : [];
  return (
    <section
      className="card body-strength-card"
      aria-label="Bodyweight and strength"
    >
      <div className="body-strength-heading">
        <h2>
          <Scale size={19} /> Weight & strength
        </h2>
        <button className="btn primary compact-weight-log" onClick={onLog}>
          <Plus size={15} /> Log weight
        </button>
      </div>
      {data.injuryEvents.some(
        (event) => event.injury.excludeFromPerformance,
      ) && (
        <p className="injury-context-hint">
          Pain-limited sessions excluded from comparisons.
        </p>
      )}
      <div className="body-strength-stats">
        <div>
          <span>Latest bodyweight</span>
          <strong>{data.latest ? weight(data.latest.weight) : "—"}</strong>
          <small>
            {data.latest ? dateLabel(data.latest.date) : "No weigh-ins yet"}
          </small>
        </div>
        <div>
          <span>7-day average</span>
          <strong>{data.average !== null ? weight(data.average) : "—"}</strong>
          <small>
            {data.averageDays
              ? `${data.averageDays} of 7 days logged`
              : "Log a weigh-in this week"}
          </small>
        </div>
      </div>
      <div className="overall-strength-summary">
        <span>
          {strengthLabel} <strong>{percent(data.strengthChange)}</strong>
        </span>
        <small>
          {data.cohort.length} tracked{" "}
          {data.cohort.length === 1 ? "lift" : "lifts"}
          {data.strength.length
            ? ` · ${data.strength.length} training dates`
            : ""}
          {data.baselineDate
            ? ` · since ${dateLabel(data.baselineDate)}`
            : " · repeat a lift to compare recorded sets"}
        </small>
      </div>
      {period === undefined && (
        <label className="overall-strength-period">
          Period
          <select
            aria-label="Bodyweight and strength period"
            value={days}
            onChange={(event) => setDays(Number(event.target.value))}
          >
            <option value={28}>4 weeks</option>
            <option value={84}>12 weeks</option>
            <option value={182}>26 weeks</option>
          </select>
        </label>
      )}
      <div className="body-progress-visuals">
        {hasPoints && (
          <div className="body-trend-visual">
            <h3>Strength & weight trend</h3>
            <div className="body-strength-legend">
              <span className="body-series">
                Bodyweight{" "}
                <b>
                  {data.weights.length
                    ? percent(data.weightChange)
                    : "Not logged"}
                </b>
              </span>
              <span className="lift-series">
                Recorded strength <b>{percent(data.strengthChange)}</b>
              </span>
              <span className="strength-average-series">
                3-date avg <b>{percent(data.strengthAverageChange)}</b>
              </span>
            </div>
            <p className="body-chart-reference">
              {data.baselineDate && (
                <>Baseline: {dateLabel(data.baselineDate)} · </>
              )}
              {data.weightBaseline !== null && data.weightBaselineDate && (
                <>
                  Weight {weight(data.weightBaseline)}{" "}
                  {data.weightBaselineDate === data.baselineDate
                    ? `(7-day avg · ${data.weightBaselineDays} logs)`
                    : `baseline ${dateLabel(data.weightBaselineDate)}`}
                  {data.weightBaselineDays < 3 && " · Early estimate"}
                </>
              )}
            </p>
            <div
              className="body-strength-chart-shell"
              ref={chartShell}
              onClick={(event) => {
                if ((event.target as Element).closest(".body-injury-marker"))
                  return;
                selectNearestPoint(event);
              }}
            >
              <svg
                ref={svg}
                className="body-strength-chart"
                viewBox={`0 0 ${chartSize.width} ${chartSize.height}`}
                role="img"
                aria-label={`Bodyweight and strength change. Bodyweight ${data.weights.length ? percent(data.weightChange) : "not logged"}. ${strengthLabel} ${percent(data.strengthChange)}, based on ${data.cohort.length} tracked lifts. Recorded-set dots and an equal-weight average of up to 3 training dates ${percent(data.strengthAverageChange)}. ${coverageLabel}. ${data.confidence}. ${data.injuryEvents.length} injury or pain context markers; these are not strength values.`}
              >
                {[-extent, 0, extent].map((value) => (
                  <g key={value}>
                    <line
                      x1="42"
                      x2={chartSize.width - 12}
                      y1={y(value)}
                      y2={y(value)}
                      className={
                        value === 0 ? "body-chart-baseline" : "body-chart-grid"
                      }
                    />
                    <text x="36" y={y(value) + 4} textAnchor="end">
                      {value > 0 ? "+" : ""}
                      {num(value)}%
                    </text>
                  </g>
                ))}
                {selection && selection.series !== "trend" && (
                  <line
                    className="body-chart-selected-date"
                    aria-hidden="true"
                    x1={x(selection.date)}
                    x2={x(selection.date)}
                    y1={plotTop}
                    y2={plotBottom}
                  />
                )}
                {[
                  {
                    points: weightPoints,
                    cls: "body-series",
                    connect: true,
                    dots: true,
                  },
                  {
                    points: averagePoints,
                    cls: "strength-average-series",
                    connect: true,
                    dots: false,
                  },
                  {
                    points: strengthPoints,
                    cls: "lift-series",
                    connect: false,
                    dots: true,
                  },
                ].map(({ points, cls, connect, dots }) => (
                  <g key={cls} className={cls}>
                    {connect &&
                      [
                        ...new Set(
                          points.map((point) =>
                            "segment" in point ? point.segment : 0,
                          ),
                        ),
                      ].map((segment) => (
                        <polyline
                          key={String(segment)}
                          fill="none"
                          strokeWidth="2.5"
                          points={points
                            .filter(
                              (point) =>
                                ("segment" in point ? point.segment : 0) ===
                                segment,
                            )
                            .map(
                              (point) => `${x(point.date)},${y(point.value)}`,
                            )
                            .join(" ")}
                        />
                      ))}
                    {dots &&
                      points.map((point) => (
                        <circle
                          key={point.date}
                          cx={x(point.date)}
                          cy={y(point.value)}
                          r={
                            selection?.date === point.date &&
                            (selection.series === cls ||
                              selection.series === "both")
                              ? 5.5
                              : 3.5
                          }
                        >
                          <title>
                            {dateLabel(point.date)} · {percent(point.value)}
                          </title>
                        </circle>
                      ))}
                  </g>
                ))}
                {data.injuryEvents.map((event) => (
                  <line
                    key={event.workoutId}
                    className="body-injury-line"
                    aria-hidden="true"
                    x1={x(event.date)}
                    x2={x(event.date)}
                    y1="38"
                    y2={chartSize.height - 28}
                  />
                ))}
                <text x="44" y={chartSize.height - 6}>
                  {dateLabel(first)}
                </text>
                {first !== last && (
                  <text
                    x={chartSize.width - 12}
                    y={chartSize.height - 6}
                    textAnchor="end"
                  >
                    {dateLabel(last!)}
                  </text>
                )}
              </svg>
              {touchPoints.map((point) => (
                <button
                  key={`${point.series}-${point.date}`}
                  data-chart-date={point.date}
                  data-chart-series={point.series}
                  type="button"
                  className={`body-chart-point ${point.series}`}
                  style={{
                    left: `${(x(point.date) / chartSize.width) * 100}%`,
                    top: `${(point.position / chartSize.height) * 100}%`,
                  }}
                  aria-label={point.label}
                  aria-pressed={
                    selection?.date === point.date &&
                    selection.series === point.series
                  }
                  onClick={(event) => {
                    event.stopPropagation();
                    focusChartControl(event.currentTarget);
                    selectNearestPoint(event, point);
                  }}
                />
              ))}
              {injuryClusters.map((cluster) => {
                const events = data.injuryEvents.filter((event) =>
                  cluster.dates.includes(event.date),
                );
                const label = `Injury / pain, ${dateLabel(cluster.dates[0])}${cluster.dates.length > 1 ? ` – ${dateLabel(cluster.dates.at(-1)!)}` : ""}, ${events.length} ${events.length === 1 ? "session" : "sessions"}`;
                return (
                  <button
                    key={cluster.dates.join(",")}
                    type="button"
                    className="body-injury-marker"
                    style={{
                      left: `${(cluster.position / chartSize.width) * 100}%`,
                    }}
                    aria-label={label}
                    title={label}
                    aria-pressed={activeCluster === cluster}
                    onClick={(event) => {
                      focusChartControl(event.currentTarget);
                      setSelectedInjuryDate(
                        activeCluster === cluster ? null : cluster.dates[0],
                      );
                    }}
                  >
                    <Flag size={16} aria-hidden="true" />
                    {events.length > 1 && (
                      <small aria-hidden="true">{events.length}</small>
                    )}
                  </button>
                );
              })}
            </div>
            <p className="body-chart-tap-hint">
              {coverageLabel}. Tap near a dot for details.
            </p>
            {!selection && driverPoint && (
              <StrengthContributors
                point={driverPoint}
                unit={liftUnit}
                scope="trend"
                onSelect={() =>
                  setSelection({
                    date: driverPoint.date,
                    series: "trend",
                  })
                }
              />
            )}
            {(selectedStrength || selectedWeight) && (
              <ChartSelection
                className="body-point-details"
                onClose={() => setSelection(null)}
                closeLabel="Close point details"
                title={
                  <>
                    {dateLabel(selection!.date)} ·{" "}
                    {selectedStrength && selectedWeight
                      ? "Weight & strength"
                      : selectedStrength
                        ? "Strength changes"
                        : "Bodyweight"}
                  </>
                }
              >
                {selection?.series !== "trend" && (
                  <nav
                    className="body-point-navigation"
                    aria-label="Recorded date navigation"
                  >
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label="Previous recorded date"
                      disabled={selectedDateIndex <= 0}
                      onClick={() =>
                        selectRecordedDate(recordedDates[selectedDateIndex - 1])
                      }
                    >
                      <ChevronLeft size={18} />
                    </button>
                    <span>
                      {selectedDateIndex + 1} of {recordedDates.length} dates
                    </span>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label="Next recorded date"
                      disabled={
                        selectedDateIndex < 0 ||
                        selectedDateIndex >= recordedDates.length - 1
                      }
                      onClick={() =>
                        selectRecordedDate(recordedDates[selectedDateIndex + 1])
                      }
                    >
                      <ChevronRight size={18} />
                    </button>
                  </nav>
                )}
                {selectedWeight && (
                  <p>
                    {weight(selectedWeight.weight)} ·{" "}
                    {percent(
                      (selectedWeight.weight / data.weightBaseline! - 1) * 100,
                    )}{" "}
                    compared with the weight baseline
                    {data.weightBaselineDate
                      ? ` on ${dateLabel(data.weightBaselineDate)}`
                      : ""}
                    .
                  </p>
                )}
                {selectedStrength && (
                  <>
                    <p>
                      {selection?.series === "trend"
                        ? "Lift changes contributing across the full strength baseline. "
                        : selectedStrength.change === null
                          ? "Starting point for this stretch of training."
                          : `${percent(selectedStrength.change)} recorded-set estimate change since ${dateLabel(selectedStrength.previousDate!)}.`}{" "}
                      {percent(selectedStrength.index - 100)} since this trend
                      began.
                    </p>
                    <p>
                      Average of up to 3 training dates:{" "}
                      {percent(selectedStrength.averageIndex - 100)}. Each lift
                      uses equally weighted observations.
                    </p>
                    <details className="body-average-coverage">
                      <summary>Dates used in the average</summary>
                      {selectedStrength.averageCoverage.map((lift) => (
                        <div key={lift.id}>
                          <strong>
                            {lift.name} · {lift.observations}/3 dates
                            {lift.observations < 3 ? " · early average" : ""}
                          </strong>
                          <small>{lift.dates.map(dateLabel).join(" · ")}</small>
                        </div>
                      ))}
                    </details>
                    <StrengthContributors
                      point={selectedStrength}
                      unit={liftUnit}
                      scope={selection?.series === "trend" ? "trend" : "step"}
                    />
                    {selection?.series ===
                    "trend" ? null : selectedPerformances.length > 0 ? (
                      <PerformanceRows
                        rows={selectedPerformances}
                        unit={liftUnit}
                      />
                    ) : (
                      <>
                        {[
                          ...new Set(
                            selectedStrength.lifts.map((lift) => lift.muscle),
                          ),
                        ].map((muscle) => (
                          <section key={muscle} className="body-point-muscle">
                            <h3>{muscle}</h3>
                            {selectedStrength.lifts
                              .filter((lift) => lift.muscle === muscle)
                              .map((lift) => (
                                <div key={lift.id} className="body-point-lift">
                                  <div>
                                    <strong>{lift.name}</strong>
                                    <span>
                                      {lift.previous
                                        ? `${setLabel(lift.previous)} → ${setLabel(lift.current)}`
                                        : setLabel(lift.current)}
                                    </span>
                                  </div>
                                  <b>
                                    {lift.change === null
                                      ? "New baseline"
                                      : `${percent(lift.change)} est.`}
                                  </b>
                                </div>
                              ))}
                          </section>
                        ))}
                        <small>
                          Best recorded sets · no smoothing between sessions.
                        </small>
                      </>
                    )}
                  </>
                )}
              </ChartSelection>
            )}
            {data.injuryEvents.length > 0 && (
              <p className="body-injury-key">
                <Flag size={13} aria-hidden="true" /> Injury / pain · tap a flag
                for context
              </p>
            )}
            {selectedInjuries.length > 0 && (
              <ChartSelection
                className="body-injury-details"
                title="Injury / pain context"
                onClose={() => setSelectedInjuryDate(null)}
                closeLabel="Close injury details"
              >
                {selectedInjuries.map((event) => (
                  <section key={event.workoutId}>
                    <h3>
                      {dateLabel(event.date)} · {event.name}
                    </h3>
                    <InjuryNote value={event.injury} />
                  </section>
                ))}
              </ChartSelection>
            )}
          </div>
        )}
        <WorkCapacity
          state={state}
          exercises={exercises}
          records={performances}
          days={period ?? days}
          unit={liftUnit}
        />
      </div>
      {data.enoughStrength && (
        <div className="body-strength-observation">
          <strong>
            {data.enoughStrength
              ? data.headline
              : data.activeLifts
                ? "More coverage needed"
                : "Building your baseline"}
          </strong>
          <p>
            {data.enoughStrength
              ? data.comparisonWeightChange === null
                ? data.days <= 7
                  ? "Use 4 weeks for a weight comparison."
                  : data.baselineWeight.days < 3 || data.endingWeight.days < 3
                    ? `Weigh-ins needed: starting week ${Math.min(3, data.baselineWeight.days)}/3 · latest ${Math.min(3, data.endingWeight.days)}/3.`
                    : "Weight comparisons need at least two weeks."
                : `7-day weight averages: ${percent(data.comparisonWeightChange)} · not a body-fat measurement.`
              : data.missingRegions.length
                ? `Repeat your ${data.missingRegions.join(" and ").toLowerCase()} lifts to build the comparison.`
                : "Repeat your usual lifts to build the comparison."}
          </p>
        </div>
      )}
      <button
        className="text-btn bodyweight-history-action"
        onClick={onEntries ?? onLog}
      >
        <History size={15} /> Edit weight history
      </button>
      <details className="strength-coverage-details">
        <summary>{data.confidence} · comparison coverage</summary>
        <div
          className="strength-confidence"
          aria-label="Strength trend confidence"
        >
          <strong>{data.confidence}</strong>
          {data.missingRegions.length > 0 && (
            <span>
              Repeat {data.missingRegions.join(" and ").toLowerCase()} lifts to
              widen the comparison.
            </span>
          )}
          <span>{data.activeLifts} comparable lifts · recent 28 days</span>
          <div className="strength-coverage">
            {data.coverage.map((group) => (
              <span key={group.name} data-ready={group.lifts > 0}>
                {group.name}{" "}
                {group.lifts ? `${group.lifts} ready` : "needs logs"}
              </span>
            ))}
          </div>
        </div>
      </details>
      <details className="body-strength-method">
        <summary>Log values & how this works</summary>
        <p>
          Weekly work uses actual load × reps totals, with Sunday–Saturday
          weeks. An unfinished week is compared with the same days last week,
          not a full week. Extra sets count as more work, not automatically more
          strength. Tap a week or a progress highlight for the actual sets and
          reps.
        </p>
        <p>
          The strength estimate links changes in repeated lifts at the same gym.
          Each lift starts at its first recorded comparable training date. Each
          later point uses the best recorded working set from that training
          date, converted to an estimated one-rep max from its actual load and
          reps. The dots and headline score use those recorded-set estimates.
          The trend line averages each lift’s latest three training dates within
          28 days before combining lifts. Dates have equal weight; with fewer
          than three, it uses the available dates. Untrained dates do not count
          as extra observations. Sets of 1–12 reps qualify; the result is an
          estimate, not a tested maximum. Drop sets count as work but do not
          establish strength estimates. More sets, new exercises and heavier
          exercise types do not automatically raise the score. Samples,
          warm-ups, cardio, timed holds, and bodyweight or assisted exercises
          are excluded. Injury / pain-limited sessions are excluded when marked.
        </p>
        <p>
          The date filter crops the chart without resetting its baseline.
          Corrections to saved workouts recalculate the history. Each step
          compares the same available lifts; a new lift joins without raising
          the score. Represented regions have equal influence. The overall
          verdict needs recent push, pull and leg comparisons; this is data
          coverage, not a statistical confidence interval. Different gym and
          machine variants stay separate. If recent observations do not overlap,
          the line breaks rather than assuming progress across the gap. No
          future results are used to construct earlier points.
        </p>
        <p>
          Both chart baselines use saved history rather than the selected date
          range. Weight uses the logged-day average in the seven days ending at
          the strength baseline. When no weigh-in exists in that week, its
          separate baseline date is shown above the chart. Fewer than three days
          is marked as an early estimate. Earlier weight dots can therefore
          appear above or below zero before the strength baseline begins. The
          verdict considers the recent 28 days, with ±3% strength change treated
          as broadly steady. This is a practical app threshold, not a validated
          test. The weight verdict compares seven-day means with at least three
          logged days each and at least two weeks between endpoints. Unlogged
          days are not zero. Getting lighter while maintaining or improving
          performance supports your goal, but these logs cannot confirm fat loss
          or muscle gain.
        </p>
        {data.cohort.length > 0 && (
          <p>
            Repeated lifts included:{" "}
            {data.cohort.map((lift) => lift.name).join(", ")}.
          </p>
        )}
        {hasPoints && (
          <div className="body-strength-table">
            <table>
              <caption>Recorded dates in the selected period</caption>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Bodyweight</th>
                  <th>Strength index</th>
                  <th>3-date avg</th>
                </tr>
              </thead>
              <tbody>
                {dates.map((date) => (
                  <tr key={date}>
                    <th scope="row">{dateLabel(date)}</th>
                    <td>
                      {data.weights.find((point) => point.date === date)
                        ? weight(
                            data.weights.find((point) => point.date === date)!
                              .weight,
                          )
                        : "—"}
                    </td>
                    <td>
                      {data.strength.find((point) => point.date === date)
                        ? num(
                            data.strength.find((point) => point.date === date)!
                              .index,
                            1,
                          )
                        : "—"}
                    </td>
                    <td>
                      {data.strength.find((point) => point.date === date)
                        ? num(
                            data.strength.find((point) => point.date === date)!
                              .averageIndex,
                            1,
                          )
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </details>
    </section>
  );
}

export function BodyweightDialog({
  state,
  onUpdate,
  onClose,
  initialHistory = false,
}: {
  state: AppState;
  onUpdate: (fn: (state: AppState) => AppState) => void;
  onClose: () => void;
  initialHistory?: boolean;
}) {
  const form = useRef<HTMLFormElement>(null);
  const weightId = useId();
  const unit = getBodyweightUnit(state.settings);
  const [date, setDate] = useState(localDate()),
    [value, setValue] = useState<number | null>(null),
    [note, setNote] = useState(""),
    [editing, setEditing] = useState<string | null>(null),
    [removing, setRemoving] = useState<string | null>(null),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(""),
    [pageIndex, setPageIndex] = useState(0);
  const rows = [...state.measurements].sort((a, b) =>
    b.date.localeCompare(a.date),
  );
  const page = Math.min(pageIndex, Math.max(0, Math.ceil(rows.length / 5) - 1));
  const reset = () => {
    setEditing(null);
    setDate(localDate());
    setValue(null);
    setNote("");
    setError("");
  };
  return (
    <Modal
      title="Bodyweight"
      className="bodyweight-manager quick-entry-modal"
      onClose={onClose}
    >
      <form
        ref={form}
        className="bodyweight-entry"
        onSubmit={(event) => {
          event.preventDefault();
          setError("");
          setSaved("");
          const kg = value === null ? null : toKg(value, unit);
          if (
            !date ||
            date > localDate() ||
            date < "2000-01-01" ||
            kg === null ||
            !Number.isFinite(kg) ||
            kg < 1 ||
            kg > 650
          ) {
            setError("Enter a valid date and bodyweight.");
            return;
          }
          if (!editing && state.measurements.length >= 5000) {
            setError(
              "Your weigh-in history is full. Remove an entry before adding another.",
            );
            return;
          }
          const entry: WeighIn = {
            id: editing ?? uid(),
            date,
            weight: kg,
            note,
          };
          onUpdate((current) => ({
            ...current,
            measurements: editing
              ? current.measurements.map((row) =>
                  row.id === editing ? entry : row,
                )
              : [...current.measurements, entry],
          }));
          setSaved(
            `${editing ? "Updated" : "Saved"} ${num(value!, 1)} ${unitLabel(unit)} for ${dateLabel(date)}.`,
          );
          reset();
          setPageIndex(0);
        }}
      >
        {editing && (
          <div className="bodyweight-edit-label">
            <strong>Editing weigh-in</strong>
            <button type="button" className="text-btn" onClick={reset}>
              Cancel edit
            </button>
          </div>
        )}
        <div className="bodyweight-entry-fields">
          <label>
            Date
            <span className="bodyweight-date">
              <span aria-hidden="true">
                {date
                  ? new Date(date + "T12:00:00").toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                    })
                  : "Choose date"}
              </span>
              <CalendarDays size={15} aria-hidden="true" />
              <input
                aria-label="Weigh-in date"
                type="date"
                min="2000-01-01"
                max={localDate()}
                required
                value={date}
                onChange={(event) => {
                  setDate(event.target.value);
                  setSaved("");
                }}
              />
            </span>
          </label>
          <div className="bodyweight-value-field">
            <label htmlFor={weightId}>Bodyweight ({unitLabel(unit)})</label>
            <div className="bodyweight-value-control">
              <NumberField
                id={weightId}
                aria-label={`Bodyweight (${unitLabel(unit)})`}
                value={value}
                onValueChange={setValue}
                min={toDisplay(1, unit)}
                max={toDisplay(650, unit)}
                step="any"
                inputMode="decimal"
                placeholder="0.0"
                required
              />
              <select
                aria-label="Bodyweight entry unit"
                value={unit}
                onChange={(event) => {
                  const next = event.target.value as WeightUnit;
                  setValue(
                    value === null ? null : toDisplay(toKg(value, unit), next),
                  );
                  setSaved("");
                  setError("");
                  onUpdate((current) => ({
                    ...current,
                    settings: { ...current.settings, bodyweightUnit: next },
                  }));
                }}
              >
                <option value="kg">kg</option>
                <option value="lb">lbs</option>
              </select>
            </div>
          </div>
        </div>
        <details className="bodyweight-note">
          <summary>Optional note</summary>
          <textarea
            aria-label="Weigh-in note"
            maxLength={3000}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Anything useful about this weigh-in…"
          />
        </details>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button className="btn primary bodyweight-save">
          {editing ? "Update weight" : "Save weight"}
        </button>
        {saved && (
          <p className="bodyweight-saved" role="status">
            {saved}
          </p>
        )}
      </form>
      <details
        className="quick-entry-secondary"
        open={initialHistory || undefined}
      >
        <summary>Weigh-in history</summary>
        <section className="bodyweight-history" aria-label="Bodyweight history">
          <h3>Weigh-in history</h3>
          {!rows.length && (
            <p className="fineprint">
              Your saved weigh-ins will appear here. Bodyweight is stored
              separately from exercise loads.
            </p>
          )}
          {rows.slice(page * 5, (page + 1) * 5).map((row) => (
            <div className="bodyweight-history-row" key={row.id}>
              <div>
                <time dateTime={row.date}>{dateLabel(row.date)}</time>
                {row.note && <small>{row.note}</small>}
              </div>
              <strong>
                {num(toDisplay(row.weight, unit), 1)} {unitLabel(unit)}
              </strong>
              <button
                className="icon-btn"
                aria-label={`Edit weigh-in ${dateLabel(row.date)}`}
                onClick={() => {
                  setEditing(row.id);
                  setDate(row.date);
                  setValue(toDisplay(row.weight, unit));
                  setNote(row.note);
                  setSaved("");
                  setError("");
                  form.current?.parentElement?.scrollTo({
                    top: 0,
                    behavior: "instant",
                  });
                }}
              >
                <Pencil size={16} />
              </button>
              <button
                className="icon-btn danger"
                aria-label={`Delete weigh-in ${dateLabel(row.date)}`}
                onClick={() => setRemoving(row.id)}
              >
                <Trash2 size={16} />
              </button>
              {removing === row.id && (
                <div className="bodyweight-delete-confirm">
                  <span>Delete this weigh-in?</span>
                  <button
                    className="text-btn"
                    onClick={() => setRemoving(null)}
                  >
                    Keep
                  </button>
                  <button
                    className="text-btn danger"
                    onClick={() => {
                      onUpdate((current) => ({
                        ...current,
                        measurements: current.measurements.filter(
                          (entry) => entry.id !== row.id,
                        ),
                      }));
                      setRemoving(null);
                      if (editing === row.id) reset();
                      setSaved("Weigh-in deleted.");
                    }}
                  >
                    Delete
                  </button>
                </div>
              )}
            </div>
          ))}
          <Pagination
            page={page}
            size={5}
            total={rows.length}
            label="Bodyweight history pages"
            onPage={setPageIndex}
          />
        </section>
      </details>
    </Modal>
  );
}
