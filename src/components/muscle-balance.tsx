"use client";
import { useId, useState } from "react";
import type { Exercise, Workout, WeightUnit } from "@/lib/model";
import {
  muscleExerciseLogs,
  type periodAnalysis,
} from "@/lib/training-overview";
import MuscleFigure, { type Muscle } from "./muscle-figure";
import MuscleLogDetails from "./muscle-log-details";
import ChartSelection, { focusChartControl } from "./chart-selection";

export default function MuscleBalance({
  muscles,
  period,
  history,
  exercises,
  unit,
}: {
  muscles: ReturnType<typeof periodAnalysis>["muscles"];
  period: number;
  history: Workout[];
  exercises: Exercise[];
  unit: WeightUnit;
}) {
  const [selected, setSelected] = useState<Muscle | "">("");
  const id = useId().replaceAll(":", "");
  const maximum = Math.max(
    1,
    ...muscles.flatMap((m) => [m.current, m.previous]),
  );
  const point = (index: number, radius: number) => {
    const angle = (index * Math.PI * 2) / muscles.length - Math.PI / 2;
    return {
      x: 210 + Math.cos(angle) * radius,
      y: 190 + Math.sin(angle) * radius,
    };
  };
  const polygon = (values: number[]) =>
    values
      .map((value, index) => {
        const p = point(index, (108 * value) / maximum);
        return `${p.x},${p.y}`;
      })
      .join(" ");
  const chosen = muscles.find((m) => m.muscle === selected);
  return (
    <div className="linked-muscles">
      <div className="linked-muscle-charts">
        <section
          className="linked-muscle-panel"
          aria-label="Human muscle diagram"
        >
          <h3>Your muscle map</h3>
          <MuscleFigure
            counts={Object.fromEntries(
              muscles.map((m) => [m.muscle, m.current]),
            )}
            selected={selected}
            onSelect={setSelected}
            periodLabel="this period"
            showControls={false}
          />
        </section>
        <section
          className="linked-muscle-panel"
          aria-label="Muscle radar chart"
        >
          <h3>Your training shape</h3>
          <svg
            className="linked-muscle-radar"
            viewBox="0 0 420 380"
            role="group"
            aria-label="Working sets by muscle"
            tabIndex={-1}
            onClick={(event) => {
              focusChartControl(event.currentTarget);
              const matrix = event.currentTarget.getScreenCTM();
              if (!matrix || !muscles.length) return;
              const p = new DOMPoint(
                event.clientX,
                event.clientY,
              ).matrixTransform(matrix.inverse());
              const angle =
                (Math.atan2(p.y - 190, p.x - 210) + Math.PI / 2 + Math.PI * 2) %
                (Math.PI * 2);
              const index =
                Math.round(angle / ((Math.PI * 2) / muscles.length)) %
                muscles.length;
              setSelected(muscles[index].muscle);
            }}
          >
            <defs>
              <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
                <stop stopColor="#ff955c" stopOpacity=".5" />
                <stop offset="1" stopColor="#bf4e24" stopOpacity=".14" />
              </linearGradient>
            </defs>
            {[0.25, 0.5, 0.75, 1].map((scale) => (
              <polygon
                key={scale}
                className="radar-grid"
                points={polygon(muscles.map(() => maximum * scale))}
              />
            ))}
            {muscles.map((m, i) => {
              const p = point(i, 108);
              return (
                <line
                  key={m.muscle}
                  x1="210"
                  y1="190"
                  x2={p.x}
                  y2={p.y}
                  className={
                    selected === m.muscle
                      ? "linked-radar-spoke is-selected"
                      : "linked-radar-spoke"
                  }
                />
              );
            })}
            <polygon
              className="radar-previous"
              points={polygon(muscles.map((m) => m.previous))}
            />
            <polygon
              className="radar-current"
              fill={`url(#${id})`}
              points={polygon(muscles.map((m) => m.current))}
            />
            {muscles.map((m, i) => {
              const label = point(i, 148),
                dot = point(i, (108 * m.current) / maximum);
              return (
                <g
                  key={m.muscle}
                  className="radar-region"
                  role="button"
                  tabIndex={0}
                  aria-label={`Explore ${m.muscle} ${m.current} working sets, ${m.previous} previous`}
                  aria-pressed={selected === m.muscle}
                  onClick={(event) => {
                    event.stopPropagation();
                    focusChartControl(event.currentTarget);
                    setSelected(m.muscle);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setSelected(m.muscle);
                    }
                  }}
                >
                  <rect
                    x={label.x - 42}
                    y={label.y - 39}
                    width="84"
                    height="78"
                    rx="9"
                    className="linked-radar-target"
                  />
                  <circle
                    cx={dot.x}
                    cy={dot.y}
                    r={selected === m.muscle ? 7 : 4}
                    className="radar-node"
                  />
                  <text
                    x={label.x}
                    y={label.y - 3}
                    textAnchor="middle"
                    className="radar-label"
                  >
                    {m.muscle}
                  </text>
                  <text
                    x={label.x}
                    y={label.y + 16}
                    textAnchor="middle"
                    className="radar-value"
                  >
                    {" "}
                    {m.current}
                  </text>
                </g>
              );
            })}
          </svg>
          <div className="linked-radar-legend">
            <span>
              <i />
              Current
            </span>
            <span>
              <i />
              Previous {period} days
            </span>
          </div>
        </section>
      </div>
      {chosen ? (
        <ChartSelection
          className="linked-muscle-selection"
          title={`${chosen.muscle} · ${chosen.current} working sets`}
          onClose={() => setSelected("")}
          closeLabel="Clear muscle selection"
        >
          <p className="muscle-map-readout">
            {chosen.previous} sets in the previous period
          </p>
          <MuscleLogDetails
            key={`${chosen.muscle}-${period}`}
            entries={muscleExerciseLogs(history, exercises, chosen.muscle)}
            muscle={chosen.muscle}
            unit={unit}
          />
        </ChartSelection>
      ) : (
        <p className="muscle-map-readout">
          Tap the chart or a muscle to see your exercises and sets.
        </p>
      )}
    </div>
  );
}
