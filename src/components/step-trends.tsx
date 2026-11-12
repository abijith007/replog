"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ChevronDown } from "lucide-react";
import type { AppState } from "@/lib/model";
import {
  stepPeriodInsights,
  shiftStepPeriod,
  type StepInsightPeriod,
} from "@/lib/steps";
import { localDate } from "@/lib/training";
import { num } from "./ui";
import { useViewState } from "./view-memory";
import ChartSelection, { focusChartControl } from "./chart-selection";

const label = (date: string) =>
  new Date(date + "T12:00:00").toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });

export default function StepTrends({
  state,
  today = localDate(),
}: {
  state: AppState;
  today?: string;
}) {
  const [period, setPeriod] = useViewState<StepInsightPeriod>(
    "step-period",
    "week",
  );
  const [anchor, setAnchor] = useViewState("step-anchor", today);
  const [selection, setSelection] = useViewState<{
    period: StepInsightPeriod;
    anchor: string;
    key: string;
  } | null>("step-selection", null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const descriptionId = useId();
  const chart = useRef<HTMLDivElement>(null);
  const [availableWidth, setAvailableWidth] = useState(600);
  useEffect(() => {
    if (!chart.current) return;
    const observer = new ResizeObserver(([entry]) =>
      setAvailableWidth(Math.round(entry.contentRect.width)),
    );
    observer.observe(chart.current);
    return () => observer.disconnect();
  }, []);
  const trend = useMemo(
    () => stepPeriodInsights(state, period, anchor, today),
    [state, period, anchor, today],
  );
  const rememberedIndex =
    selection?.period === period && selection.anchor === anchor
      ? trend.buckets.findIndex((bucket) => bucket.key === selection.key)
      : -1;
  const selectedIndex =
    rememberedIndex >= 0 ? rememberedIndex : trend.buckets.length - 1;
  const selected = trend.buckets[selectedIndex];
  const ceiling =
    Math.max(trend.goal, ...trend.buckets.map((bucket) => bucket.value ?? 0)) *
    1.12;
  const y = (steps: number) => 150 - (steps / ceiling) * 130;
  const chartWidth = Math.max(availableWidth, trend.buckets.length * 44 + 40);
  const width = (chartWidth - 40) / trend.buckets.length;
  useEffect(() => {
    // Keep the remembered day visible when reopening a horizontally scrolling chart.
    if (chart.current)
      chart.current.scrollLeft = Math.max(
        0,
        20 + selectedIndex * width - (chart.current.clientWidth - width) / 2,
      );
  }, [period, anchor, chartWidth, selectedIndex, width]);
  const select = (index: number) => {
    const bucket = trend.buckets[index];
    if (!bucket) return;
    setSelection({ period, anchor, key: bucket.key });
    setDetailsOpen(true);
    const element = chart.current;
    if (!element) return;
    const left = 20 + index * width;
    if (left < element.scrollLeft) element.scrollLeft = left;
    else if (left + width > element.scrollLeft + element.clientWidth)
      element.scrollLeft = left + width - element.clientWidth;
  };
  const valueText = (bucket: typeof selected) =>
    bucket.value === null
      ? "Not logged"
      : `${num(Math.round(bucket.value))} ${trend.granularity === "day" ? "steps" : "steps/day"}`;
  const chartLabel =
    trend.granularity === "day"
      ? "Daily steps"
      : trend.granularity === "month"
        ? "Monthly daily averages"
        : "Weekly daily averages";
  const navigate = (direction: -1 | 1) => {
    setDetailsOpen(false);
    setAnchor(shiftStepPeriod(period, anchor, direction));
    setSelection(null);
  };
  return (
    <section className="step-trends-panel" aria-label="Step trends">
      <div className="step-trends-heading">
        <h3>Step insights</h3>
        <select
          className="step-period-select"
          aria-label="Step insight period"
          value={period}
          onChange={(event) => {
            setPeriod(event.target.value as StepInsightPeriod);
            setSelection(null);
          }}
        >
          <option value="week">Weekly</option>
          <option value="month">Monthly</option>
          <option value="quarter">Quarterly</option>
          <option value="year">Yearly</option>
          <option value="last7">Last 7 days</option>
          <option value="last30">Last 30 days</option>
          <option value="last90">Last 90 days</option>
        </select>
      </div>
      <div className="step-period-navigation">
        <button
          className="icon-btn"
          aria-label="Previous step period"
          disabled={!trend.canPrevious}
          onClick={() => navigate(-1)}
        >
          <ChevronLeft size={18} />
        </button>
        <div className="step-period-caption" aria-live="polite">
          <strong>{trend.label}</strong>
          <span>
            {label(trend.start)} – {label(trend.end)}
            {trend.partial ? " · To date" : ""}
          </span>
          {!trend.currentPeriod && (
            <button
              className="text-btn"
              onClick={() => {
                setAnchor(today);
                setSelection(null);
              }}
            >
              Back to current
            </button>
          )}
        </div>
        <button
          className="icon-btn"
          aria-label="Next step period"
          disabled={!trend.canNext}
          onClick={() => navigate(1)}
        >
          <ChevronRight size={18} />
        </button>
      </div>
      <div className="step-trend-metrics">
        <div>
          <span>Daily average</span>
          <strong>
            {trend.average === null ? "—" : num(Math.round(trend.average))}
          </strong>
          <small>
            {trend.loggedDays} of {trend.eligibleDays} days logged
          </small>
        </div>
        <div>
          <span>Total steps</span>
          <strong>{num(trend.total)}</strong>
          <small>Across logged days</small>
        </div>
        <div>
          <span>Goal consistency</span>
          <strong>
            {trend.goalRate === null ? "—" : `${trend.goalRate}%`}
          </strong>
          <small>
            {trend.goalDays} of {trend.loggedDays} logged days at goal
          </small>
        </div>
        <div>
          <span>Best day</span>
          <strong>{trend.best ? num(trend.best.steps) : "—"}</strong>
          <small>
            {trend.best ? label(trend.best.date) : "No days logged yet"}
          </small>
        </div>
      </div>
      <div className="step-trend-chart">
        <div className="step-chart-key">
          <span>
            <i />
            {chartLabel}
          </span>
          <span>
            <i className="goal-key" />
            Goal: {num(trend.goal)}/day
          </span>
        </div>
        <div className="step-chart-scroll" ref={chart}>
          <svg
            viewBox={`0 0 ${chartWidth} 180`}
            style={{ width: chartWidth }}
            role="group"
            aria-label={`${chartLabel} for ${trend.label}`}
            aria-describedby={descriptionId}
          >
            <desc id={descriptionId}>
              Bars show {chartLabel.toLowerCase()}. The dashed line is your
              current daily goal. Missing days are unlogged. Tap a bar to read
              its exact steps. Use arrow keys to move between dates.
            </desc>
            <line
              x1="20"
              x2={chartWidth - 20}
              y1="150"
              y2="150"
              stroke="#ddd6ce"
            />
            <line
              x1="20"
              x2={chartWidth - 20}
              y1={y(trend.goal)}
              y2={y(trend.goal)}
              stroke="#8a7c6f"
              strokeDasharray="5 5"
            />
            {trend.buckets.map((bucket, index) => {
              const x = 20 + index * width;
              return (
                <g
                  key={bucket.key}
                  className="step-chart-bar"
                  role="button"
                  tabIndex={index === selectedIndex ? 0 : -1}
                  aria-label={`${bucket.label}: ${valueText(bucket)}`}
                  aria-pressed={index === selectedIndex}
                  onClick={(event) => {
                    focusChartControl(event.currentTarget);
                    select(index);
                  }}
                  onKeyDown={(event) => {
                    const next =
                      event.key === "Home"
                        ? 0
                        : event.key === "End"
                          ? trend.buckets.length - 1
                          : event.key === "ArrowLeft"
                            ? Math.max(0, index - 1)
                            : event.key === "ArrowRight"
                              ? Math.min(trend.buckets.length - 1, index + 1)
                              : event.key === "Enter" || event.key === " "
                                ? index
                                : null;
                    if (next === null) return;
                    event.preventDefault();
                    select(next);
                    chart.current
                      ?.querySelectorAll<SVGGElement>(".step-chart-bar")
                      [next]?.focus({ preventScroll: true });
                  }}
                >
                  <title>
                    {bucket.label}: {valueText(bucket)}
                  </title>
                  {index === selectedIndex && (
                    <rect
                      x={x}
                      y="14"
                      width={width}
                      height="138"
                      fill="var(--theme-accent-soft, #f4ebe4)"
                      rx="3"
                    />
                  )}
                  {bucket.value === null ? (
                    <circle
                      cx={x + width / 2}
                      cy="150"
                      r="1.5"
                      fill="#aaa19a"
                    />
                  ) : (
                    <rect
                      x={x + width * 0.18}
                      y={Math.min(148, y(bucket.value))}
                      width={Math.max(2, width * 0.64)}
                      height={Math.max(2, 150 - y(bucket.value))}
                      rx={Math.min(4, width * 0.16)}
                      fill={bucket.value >= trend.goal ? "#b75024" : "#e5b79e"}
                    />
                  )}
                  <rect
                    className="step-bar-hit"
                    x={x}
                    y="14"
                    width={width}
                    height="138"
                    rx="3"
                    fill="transparent"
                  />
                  <text
                    x={x + width / 2}
                    y="174"
                    fill="var(--muted, #696270)"
                    textAnchor="middle"
                    aria-hidden="true"
                  >
                    {trend.granularity === "month"
                      ? new Date(bucket.start + "T12:00:00").toLocaleDateString(
                          undefined,
                          { month: "short" },
                        )
                      : label(bucket.start)}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
        <p className="step-chart-help">
          Tap a bar for details.
          {chartWidth > availableWidth + 1 ? " Swipe for more dates." : ""}
        </p>
        <button
          className="step-detail-trigger"
          type="button"
          onClick={(event) => {
            focusChartControl(event.currentTarget);
            setDetailsOpen(true);
          }}
          aria-label={`Step details: ${selected.label}, ${valueText(selected)}`}
        >
          <span>
            {selected.label}
            <strong>{valueText(selected)}</strong>
          </span>
          <ChevronDown size={16} aria-hidden="true" />
        </button>
        {detailsOpen && (
          <ChartSelection
            className="step-point-details"
            title={selected.label}
            onClose={() => setDetailsOpen(false)}
            closeLabel="Close step details"
          >
            <div className="step-day-selector">
              <button
                className="icon-btn"
                aria-label={
                  trend.granularity === "day"
                    ? "Previous step day"
                    : "Previous chart period"
                }
                disabled={selectedIndex === 0}
                onClick={() => select(selectedIndex - 1)}
              >
                <ChevronLeft size={18} />
              </button>
              <output aria-live="polite">
                <strong>{valueText(selected)}</strong>
                {trend.granularity !== "day" && (
                  <small>
                    {num(selected.total)} total · {selected.loggedDays}/
                    {selected.eligibleDays} days logged
                  </small>
                )}
              </output>
              <button
                className="icon-btn"
                aria-label={
                  trend.granularity === "day"
                    ? "Next step day"
                    : "Next chart period"
                }
                disabled={selectedIndex === trend.buckets.length - 1}
                onClick={() => select(selectedIndex + 1)}
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </ChartSelection>
        )}
      </div>
      <div className="step-trend-notes">
        <p>
          <strong>
            {trend.change === null
              ? "Build your comparison"
              : Math.abs(trend.change) < 1
                ? "Daily average steady (within 1 step)"
                : `Daily average ${trend.change > 0 ? "up" : "down"} ${num(Math.abs(Math.round(trend.change)))} steps${trend.changePercent === null ? "" : ` (${Math.abs(trend.changePercent).toFixed(1)}%)`}`}
          </strong>
          <span>
            {trend.change === null
              ? `Logged days: ${Math.min(3, trend.loggedDays)}/3 now · ${Math.min(3, trend.previous.loggedDays)}/3 previously.`
              : `${trend.partial ? "Same portion of previous period" : "Previous period"}: ${trend.comparisonLabel} · ${trend.loggedDays} vs ${trend.previous.loggedDays} days logged.`}
          </span>
        </p>
        <p>
          <strong>
            {trend.longestStreak
              ? `${trend.longestStreak}-day goal streak`
              : "No goal streak yet"}
          </strong>
          <span>
            {trend.longestStreak
              ? "Longest streak this period."
              : "Log steps to begin."}
          </span>
        </p>
      </div>
      <p className="step-trend-footnote">
        Logged days only · current goal {num(trend.goal)} steps.
      </p>
    </section>
  );
}
