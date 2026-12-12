"use client";
import type { AppState, Exercise } from "@/lib/model";
import { weeklySetPlan } from "@/lib/weekly-set-plan";
import { num } from "./ui";

export default function WeeklySetPlan({
  state,
  exercises,
  now = new Date(),
}: {
  state: AppState;
  exercises: Exercise[];
  now?: Date;
}) {
  const data = weeklySetPlan(state, exercises, now);
  const date = (value: string) =>
    new Date(value + "T12:00:00").toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
  return (
    <section
      className="card weekly-set-plan"
      aria-label="Planned and logged weekly sets"
    >
      <div className="weekly-plan-heading">
        <div>
          <h2>This week’s sets</h2>
          <small>
            Sun–Sat · {date(data.from)}–{date(data.through)}
          </small>
        </div>
        <div>
          <strong>{num(data.logged)}</strong> logged{" "}
          <span>· {num(data.planned)} planned</span>
        </div>
      </div>
      <details>
        <summary>Compare by muscle</summary>
        <div className="weekly-plan-muscles">
          {data.rows.length ? (
            data.rows.map((row) => (
              <div key={row.muscle}>
                <strong>{row.muscle}</strong>
                <span>
                  {row.logged} logged · {row.planned} planned
                </span>
                <small>
                  {row.essential} essential · {row.optional} optional planned
                  sets
                </small>
              </div>
            ))
          ) : (
            <p>Schedule a routine to see planned sets.</p>
          )}
        </div>
        <p className="fineprint">
          Current calendar plan versus completed sessions. Primary muscles only;
          warm-ups and samples excluded. Pain-limited work stays recorded.
          Unlogged sets carry no penalty.
        </p>
      </details>
    </section>
  );
}
