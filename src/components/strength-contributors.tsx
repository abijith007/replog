"use client";
import { useState } from "react";
import type { WeightUnit } from "@/lib/model";
import type { overallBodyweightStrength } from "@/lib/overall-strength";
import { toDisplay, unitLabel } from "@/lib/units";
import { num } from "./ui";
import { focusChartControl } from "./chart-selection";

type Point = ReturnType<typeof overallBodyweightStrength>["strength"][number];
export default function StrengthContributors({
  point,
  unit,
  onSelect,
  scope = "step",
}: {
  point: Point;
  unit: WeightUnit;
  onSelect?: () => void;
  scope?: "step" | "trend";
}) {
  const [showAll, setShowAll] = useState(false);
  const rows = scope === "trend" ? point.drivers : point.contributors;
  if (!rows.length) return null;
  const set = (row: { weight: number; reps: number }) =>
    `${num(toDisplay(row.weight, unit), 2)} ${unitLabel(unit)} × ${row.reps}`;
  return (
    <section
      className="strength-drivers"
      aria-label="Lifts driving the strength trend"
    >
      <div className="strength-drivers-heading">
        <strong>
          {scope === "trend"
            ? "Driving recorded progress"
            : "What moved your strength"}
        </strong>
        <small>
          {new Date(point.date + "T12:00:00").toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
          })}
        </small>
      </div>
      {(showAll ? rows : rows.slice(0, 3)).map((row) => {
        const content = (
          <>
            <span>
              <strong>{row.name}</strong>
              <small>{row.muscle}</small>
              <small>
                {set(row.previous)} → {set(row.current)}
              </small>
            </span>
            <b>
              {(scope === "trend" ? row.contribution : row.change) > 0
                ? "+"
                : ""}
              {num(scope === "trend" ? row.contribution : row.change, 1)}
              {scope === "trend" ? " pts" : "%"}
              <small>
                {scope === "trend" ? "recorded contribution" : "set-based est."}
              </small>
            </b>
          </>
        );
        return onSelect ? (
          <button
            type="button"
            key={row.id}
            onClick={(event) => {
              focusChartControl(event.currentTarget);
              onSelect();
            }}
            title="Show strength comparison"
          >
            {content}
          </button>
        ) : (
          <div className="strength-driver" key={row.id}>
            {content}
          </div>
        );
      })}
      {rows.length > 3 && (
        <button
          type="button"
          className="text-btn"
          onClick={() => setShowAll(!showAll)}
        >
          {showAll
            ? "Show fewer lifts"
            : `See all ${rows.length} contributing lifts`}
        </button>
      )}
    </section>
  );
}
