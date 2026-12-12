"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { APP_NAME } from "@/lib/brand";
import { ArrowUpRight, Activity } from "lucide-react";
import ChartSelection, { focusChartControl } from "./chart-selection";
export const num = (n: number, dec = 0) =>
  n.toLocaleString(undefined, { maximumFractionDigits: dec });
export function HelpDetails({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <details className="help-details">
      <summary>{title}</summary>
      <div>{children}</div>
    </details>
  );
}
export function Mark({ small = false }: { small?: boolean }) {
  return (
    <div className={"brand " + (small ? "small" : "")}>
      <img
        className="brand-symbol"
        src="/app-mark.svg"
        width="38"
        height="38"
        alt=""
      />
      <span>
        {APP_NAME}
        <span className="brand-dot">.</span>
      </span>
    </div>
  );
}
export { default as Modal } from "./modal-surface";
export function Empty({
  title,
  text,
  action,
}: {
  title: string;
  text: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      <p>{text}</p>
      {action}
    </div>
  );
}
export function Chart({
  values,
  labels,
  unit = "",
  color = "#ef8758",
  height = 185,
}: {
  values: number[];
  labels: string[];
  unit?: string;
  color?: string;
  height?: number;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [selection, setSelection] = useState<number | null>(null);
  const shadeId = useId();
  const selected =
    selection !== null && selection < values.length ? selection : null;
  useEffect(() => {
    const el = container.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) =>
      setWidth(entries[0].contentRect.width),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const w = Math.max(250, width),
    h = height,
    p = 34,
    max = Math.max(...values, 1) * 1.15;
  const points = values.map((v, i) => [
    values.length === 1 ? w / 2 : p + (i * (w - p * 2)) / (values.length - 1),
    h - p - (v / max) * (h - p * 2),
  ]);
  const path = points
    .map(([x, y], i) => `${i ? "L" : "M"} ${x} ${y}`)
    .join(" ");
  return (
    <div className="chart" ref={container}>
      <div className="interactive-chart-plot">
        <svg
          viewBox={`0 0 ${w} ${h}`}
          role="img"
          aria-label={values
            .map((v, i) => `${labels[i]}: ${num(v, 1)} ${unit}`)
            .join(", ")}
        >
          <defs>
            <linearGradient id={shadeId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity=".17" />
              <stop offset="100%" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, 1, 2, 3].map((i) => (
            <g key={i}>
              <line
                x1={p}
                x2={w - p}
                y1={p + (i * (h - 2 * p)) / 3}
                y2={p + (i * (h - 2 * p)) / 3}
                stroke="var(--line)"
                strokeDasharray="3 5"
              />
              <text
                x={0}
                y={p + (i * (h - 2 * p)) / 3 + 4}
                fill="var(--muted)"
                fontSize="11"
              >
                {num(
                  (max * (1 - i / 3)) / (max > 1000 ? 1000 : 1),
                  max > 1000 ? 1 : 0,
                )}
                {max > 1000 ? "k" : ""}
              </text>
            </g>
          ))}
          {values.length > 0 && (
            <>
              {values.length > 1 && (
                <path
                  d={`${path} L ${w - p} ${h - p} L ${p} ${h - p} Z`}
                  fill={`url(#${shadeId})`}
                />
              )}
              {values.length > 1 && (
                <path
                  d={path}
                  fill="none"
                  stroke={color}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              {points.map(([x, y], i) => (
                <g key={i}>
                  <circle
                    cx={x}
                    cy={y}
                    r={selected === i ? 6 : 4}
                    fill="var(--surface)"
                    stroke={color}
                    strokeWidth="2"
                  >
                    <title>
                      {labels[i]}: {num(values[i], 1)} {unit}
                    </title>
                  </circle>
                  {(i % Math.ceil(values.length / (w < 450 ? 4 : 8)) === 0 ||
                    i === values.length - 1) && (
                    <text
                      x={x}
                      y={h - 7}
                      textAnchor="middle"
                      fill="var(--muted)"
                      fontSize="11"
                    >
                      {labels[i]}
                    </text>
                  )}
                </g>
              ))}
            </>
          )}
        </svg>
        <div className="chart-point-controls" aria-label="Chart dates">
          {points.map(([x, y], i) => (
            <button
              key={i}
              type="button"
              className="chart-point-target"
              aria-label={`${labels[i]}: ${num(values[i], 1)} ${unit}. Show chart details`}
              aria-pressed={selected === i}
              style={{ left: `${(x / w) * 100}%`, top: `${(y / h) * 100}%` }}
              onClick={(event) => {
                focusChartControl(event.currentTarget);
                setSelection(i);
              }}
            />
          ))}
        </div>
      </div>
      {values.length === 1 && (
        <p className="chart-baseline-note">
          Baseline recorded · add another entry to see a trend.
        </p>
      )}
      {selected !== null && (
        <ChartSelection
          title={labels[selected]}
          onClose={() => setSelection(null)}
        >
          <p>
            <strong>
              {num(values[selected], 1)} {unit}
            </strong>
            {selected > 0 && (
              <>
                {" "}
                · {values[selected] - values[selected - 1] > 0 ? "+" : ""}
                {num(values[selected] - values[selected - 1], 1)} {unit} vs{" "}
                {labels[selected - 1]}
              </>
            )}
          </p>
        </ChartSelection>
      )}
      <details className="chart-values">
        <summary>View chart values</summary>
        <table>
          <thead>
            <tr>
              <th>Period</th>
              <th>Value ({unit})</th>
            </tr>
          </thead>
          <tbody>
            {values.map((v, i) => (
              <tr key={i}>
                <td>{labels[i]}</td>
                <td>{num(v, 1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
export { default as MuscleFigure } from "./muscle-figure";
export function SectionTitle({
  eyebrow,
  title,
  action,
}: {
  eyebrow?: string;
  title: string;
  action?: ReactNode;
}) {
  return (
    <div className="section-title">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h2>{title}</h2>
      </div>
      {action}
    </div>
  );
}
export function LinkButton({
  children,
  onClick,
}: {
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button className="text-btn" onClick={onClick}>
      {children}
      <ArrowUpRight size={15} />
    </button>
  );
}
export function Stat({
  label,
  value,
  unit,
  icon,
  foot,
}: {
  label: string;
  value: string;
  unit?: string;
  icon: ReactNode;
  foot?: ReactNode;
}) {
  return (
    <div className="stat">
      <div className="stat-top">
        <span>{label}</span>
        {icon}
      </div>
      <div className="stat-value">
        {value}
        <span>{unit}</span>
      </div>
      <div className="stat-foot">
        {foot ?? (
          <>
            <Activity size={12} /> Your training, at a glance
          </>
        )}
      </div>
    </div>
  );
}
