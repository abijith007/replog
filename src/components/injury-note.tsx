"use client";
import type { Workout } from "@/lib/model";
type Injury = NonNullable<Workout["injury"]>;
export function InjuryEditor({
  value,
  onChange,
  expanded = false,
}: {
  value?: Workout["injury"];
  expanded?: boolean;
  onChange: (value: Injury | null) => void;
}) {
  return (
    <details
      className={`injury-editor${expanded ? " injury-editor-expanded" : ""}`}
      open={expanded || undefined}
    >
      <summary>
        Injury / pain{value ? ` · ${value.area || "Session affected"}` : ""}
      </summary>
      <div className="injury-fields">
        <label className="injury-check">
          <input
            type="checkbox"
            checked={Boolean(value)}
            onChange={(e) =>
              onChange(
                e.target.checked
                  ? {
                      area: "",
                      notes: "",
                      cutShort: false,
                      excludeFromPerformance: true,
                    }
                  : null,
              )
            }
          />
          This session was affected by injury or pain
        </label>
        {value && (
          <>
            <label>
              Affected area
              <input
                aria-label="Affected area"
                value={value.area}
                maxLength={80}
                placeholder="e.g. Knee"
                onChange={(e) => onChange({ ...value, area: e.target.value })}
              />
            </label>
            <label>
              What happened?
              <textarea
                aria-label="Injury or pain notes"
                value={value.notes}
                maxLength={1000}
                placeholder="What you felt and which movement brought it on"
                onChange={(e) => onChange({ ...value, notes: e.target.value })}
              />
            </label>
            <label className="injury-check">
              <input
                type="checkbox"
                checked={value.cutShort}
                onChange={(e) =>
                  onChange({ ...value, cutShort: e.target.checked })
                }
              />
              I cut this session short
            </label>
            <label className="injury-check">
              <input
                type="checkbox"
                checked={value.excludeFromPerformance}
                onChange={(e) =>
                  onChange({
                    ...value,
                    excludeFromPerformance: e.target.checked,
                  })
                }
              />
              Exclude from performance comparisons and load suggestions
            </label>
            <p className="fineprint">
              Activity stays recorded. This is context, not a diagnosis.
            </p>
          </>
        )}
      </div>
    </details>
  );
}
export function InjuryNote({
  value,
  compact = false,
}: {
  value?: Workout["injury"];
  compact?: boolean;
}) {
  if (!value) return null;
  if (compact)
    return (
      <span className="injury-tag">
        {value.cutShort ? "Cut short" : "Injury / pain"}
        {value.area ? ` · ${value.area}` : ""}
      </span>
    );
  return (
    <aside className="injury-note" aria-label="Injury or pain context">
      <strong>
        {value.cutShort ? "Session cut short" : "Injury / pain recorded"}
        {value.area ? ` · ${value.area}` : ""}
      </strong>
      {value.notes && <p>{value.notes}</p>}
      <small>
        {value.recoveredOn && <>Recovery recorded {value.recoveredOn}. </>}
        {value.excludeFromPerformance
          ? "Excluded from strength trends, records and progression targets. Actual work remains logged."
          : "Included in comparisons by your choice."}
      </small>
    </aside>
  );
}
