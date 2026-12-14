import { num } from "./ui";

type Point = { date: string; value: number; segment?: number };

/** A summary of real observations, including gaps between comparison segments. */
export default function MiniTrend({
  points,
  label,
  kind,
}: {
  points: Point[];
  label: string;
  kind: "weight" | "strength" | "work";
}) {
  if (!points.length)
    return (
      <span className="progress-mini-empty">No readings yet</span>
    );
  const first = Date.parse(points[0].date),
    last = Date.parse(points.at(-1)!.date);
  const values = points.map((p) => p.value),
    min = Math.min(...values),
    max = Math.max(...values),
    range = max - min || 1;
  const x = (p: Point) =>
    first === last
      ? 110
      : 8 + ((Date.parse(p.date) - first) / (last - first)) * 204;
  const y = (p: Point) =>
    max === min ? 24 : 42 - ((p.value - min) / range) * 32;
  return (
    <svg
      className={`progress-mini-trend ${kind}`}
      viewBox="0 0 220 50"
      role="img"
      aria-label={label}
      preserveAspectRatio="none"
    >
      {[...new Set(points.map((p) => p.segment ?? 0))].map((segment) => (
        <polyline
          key={segment}
          fill="none"
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
          points={points
            .filter((p) => (p.segment ?? 0) === segment)
            .map((p) => `${x(p)},${y(p)}`)
            .join(" ")}
        />
      ))}
      {points.map((p, i) => (
        <circle
          key={`${p.date}-${i}`}
          cx={x(p)}
          cy={y(p)}
          r={points.length === 1 ? 3 : 2}
        >
          <title>
            {p.date}: {num(p.value, 2)}
          </title>
        </circle>
      ))}
    </svg>
  );
}
