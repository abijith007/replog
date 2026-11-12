"use client";
import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { AppState, Exercise } from "@/lib/model";
import { weeklyCheckin } from "@/lib/weekly-checkin";
import {
  getBodyweightUnit,
  getReportUnit,
  toDisplay,
  toLengthDisplay,
  unitLabel,
} from "@/lib/units";
import { num } from "./ui";

export default function WeeklyCheckin({
  state,
  exercises,
  onInsights,
  initiallyExpanded = false,
}: {
  state: AppState;
  exercises: Exercise[];
  onInsights: () => void;
  initiallyExpanded?: boolean;
}) {
  const [offset, setOffset] = useState(0);
  const review = weeklyCheckin(state, exercises, offset);
  const unit = getBodyweightUnit(state.settings),
    lengthUnit = state.settings.lengthUnit ?? "cm";
  const shortDate = (date: string) =>
    new Date(date + "T12:00:00").toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
  const weight = (value: number | null) =>
    value === null
      ? "—"
      : `${num(toDisplay(value, unit), 1)} ${unitLabel(unit)}`;
  const change = (value: number | null, format: (value: number) => string) =>
    value === null
      ? "More data needed to compare"
      : `${value > 0 ? "+" : value < 0 ? "−" : ""}${format(Math.abs(value))} vs previous`;
  return (
    <details
      className="card weekly-checkin"
      open={initiallyExpanded || undefined}
    >
      <summary>
        <span>
          <strong>Weekly check-in</strong>
          <small>
            {shortDate(review.from)} – {shortDate(review.through)}
          </small>
          <span>{review.headline}</span>
        </span>
        <ChevronRight size={17} aria-hidden="true" />
      </summary>
      <div className="weekly-checkin-body">
        <div className="weekly-checkin-navigation">
          <button
            className="icon-btn"
            aria-label="Previous check-in week"
            onClick={() => setOffset((value) => value - 1)}
            disabled={offset <= -520}
          >
            <ChevronLeft size={17} />
          </button>
          <span>
            {offset === 0
              ? "This week"
              : `${shortDate(review.from)} – ${shortDate(review.through)}`}{" "}
            · {review.current.length} sessions
          </span>
          <button
            className="icon-btn"
            aria-label="Next check-in week"
            onClick={() => setOffset((value) => Math.min(0, value + 1))}
            disabled={offset === 0}
          >
            <ChevronRight size={17} />
          </button>
        </div>
        <dl
          className={`weekly-checkin-metrics${review.waist ? "" : " without-waist"}`}
        >
          <div>
            <dt>Average bodyweight</dt>
            <dd>
              <span>{weight(review.weight.value)}</span>
              <small>
                {review.weight.days} days logged ·{" "}
                {change(review.weightChange, (value) => weight(value))}
              </small>
            </dd>
          </div>
          {review.waist && (
            <div>
              <dt>Latest waist</dt>
              <dd>
                <span>
                  {`${num(toLengthDisplay(review.waist.value, lengthUnit), 1)} ${lengthUnit}`}
                </span>
                <small>
                  {change(
                    review.waistChange,
                    (value) =>
                      `${num(toLengthDisplay(value, lengthUnit), 1)} ${lengthUnit}`,
                  )}
                </small>
              </dd>
            </div>
          )}
          <div>
            <dt>Estimated strength</dt>
            <dd>
              <span>
                {review.lifts.length
                  ? `${review.improved} ${review.improved === 1 ? "lift" : "lifts"} up`
                  : "—"}
              </span>
              <small>
                {review.lifts.length}{" "}
                {review.lifts.length === 1 ? "lift" : "lifts"} compared ·{" "}
                {review.declined} down
              </small>
            </dd>
          </div>
          <div>
            <dt>Average steps</dt>
            <dd>
              <span>
                {review.steps.value === null
                  ? "—"
                  : num(Math.round(review.steps.value))}
              </span>
              <small>
                {review.steps.days} days logged
                {review.previousSteps.value === null
                  ? ""
                  : ` · previously ${num(Math.round(review.previousSteps.value))}`}
              </small>
            </dd>
          </div>
        </dl>
        <p className="weekly-checkin-focus">
          <strong>Focus next</strong>
          {review.focus}
        </p>
        <details className="weekly-checkin-evidence">
          <summary>Comparison details</summary>
          <p>
            {review.partial
              ? "Same portion of the previous week"
              : "Previous week"}
            : {shortDate(review.previousFrom)} –{" "}
            {shortDate(review.previousThrough)}. Unlogged days aren’t zero.
            Weight comparisons need three logged days in each period. Strength
            uses estimated one-rep max for the same weighted exercises, from
            working sets of 1–12 reps.{" "}
            {review.waist ? "Weight and waist changes" : "Weight changes"} do
            not directly measure body fat.
          </p>
          {review.lifts.map((lift) => (
            <p key={lift.id}>
              <strong>{lift.name}</strong> ·{" "}
              {num(toDisplay(lift.previous, getReportUnit(state.settings)), 1)}{" "}
              → {num(toDisplay(lift.current, getReportUnit(state.settings)), 1)}{" "}
              {unitLabel(getReportUnit(state.settings))} estimated 1RM (
              {lift.change > 0 ? "+" : ""}
              {num(lift.change, 1)}%)
            </p>
          ))}
        </details>
        <button className="text-btn" onClick={onInsights}>
          Open Progress <ChevronRight size={15} />
        </button>
      </div>
    </details>
  );
}
