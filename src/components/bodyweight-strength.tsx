"use client";
import { InjuryNote } from "./injury-note";
import { useEffect, useId, useRef, useState } from "react";
import {
  CalendarDays,
  Flag,
  X,
  History,
  Pencil,
  Plus,
  Scale,
  Trash2,
} from "lucide-react";
import type { AppState, Exercise, WeightUnit } from "@/lib/model";
import { uid } from "@/lib/model";
import { type WeighIn } from "@/lib/bodyweight-strength";
import { overallBodyweightStrength } from "@/lib/overall-strength";
import { localDate } from "@/lib/training";
import { getBodyweightUnit, toDisplay, toKg, unitLabel } from "@/lib/units";
import { Modal, num } from "./ui";
import NumberField from "./number-field";
import Pagination from "./pagination";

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
  const [selectedInjuryDate, setSelectedInjuryDate] = useState<string | null>(
    null,
  );
  const svg = useRef<SVGSVGElement>(null);
  const [chartSize, setChartSize] = useState({ width: 520, height: 180 });
  const data = overallBodyweightStrength(state, exercises, period ?? days);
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
    value: (point.weight / data.weights[0].weight - 1) * 100,
  }));
  const strengthPoints = data.strength.map((point) => ({
    date: point.date,
    value: point.index - 100,
  }));
  const extent = Math.max(
    5,
    Math.ceil(
      Math.max(
        0,
        ...weightPoints.map((point) => Math.abs(point.value)),
        ...strengthPoints.map((point) => Math.abs(point.value)),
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
          Pain-limited sessions are flagged below and excluded from strength trends.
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
          Overall strength <strong>{percent(data.strengthChange)}</strong>
        </span>
        <small>
          {data.cohort.length} repeated{" "}
          {data.cohort.length === 1 ? "lift" : "lifts"}
          {data.baselineDate
            ? ` · since ${dateLabel(data.baselineDate)}`
            : " · repeat lifts on two dates to begin"}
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
      {hasPoints && (
        <>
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
              Overall strength <b>{percent(data.strengthChange)}</b>
            </span>
          </div>
          <div className="body-strength-chart-shell">
            <svg
              ref={svg}
              className="body-strength-chart"
              viewBox={`0 0 ${chartSize.width} ${chartSize.height}`}
              role="img"
              aria-label={`Bodyweight and overall strength change. Bodyweight ${data.weights.length ? percent(data.weightChange) : "not logged"}. Overall strength ${percent(data.strengthChange)}, based on ${data.cohort.length} repeated lifts. ${data.injuryEvents.length} injury or pain context markers; these are not strength values.`}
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
              {[
                { points: weightPoints, cls: "body-series" },
                { points: strengthPoints, cls: "lift-series" },
              ].map(({ points, cls }) => (
                <g key={cls} className={cls}>
                  {points.length > 1 && (
                    <polyline
                      fill="none"
                      strokeWidth="2.5"
                      points={points
                        .map((point) => `${x(point.date)},${y(point.value)}`)
                        .join(" ")}
                    />
                  )}
                  {points.map((point) => (
                    <circle
                      key={point.date}
                      cx={x(point.date)}
                      cy={y(point.value)}
                      r="3.5"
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
                  style={{ left: cluster.position }}
                  aria-label={label}
                  title={label}
                  aria-pressed={activeCluster === cluster}
                  onClick={() =>
                    setSelectedInjuryDate(
                      activeCluster === cluster ? null : cluster.dates[0],
                    )
                  }
                >
                  <Flag size={16} aria-hidden="true" />
                  {events.length > 1 && (
                    <small aria-hidden="true">{events.length}</small>
                  )}
                </button>
              );
            })}
          </div>
          {data.injuryEvents.length > 0 && (
            <p className="body-injury-key">
              <Flag size={13} aria-hidden="true" /> Injury / pain · tap a flag
              for context
            </p>
          )}
          {selectedInjuries.length > 0 && (
            <div className="body-injury-details" aria-live="polite">
              <div className="body-injury-details-heading">
                <strong>Injury / pain context</strong>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Close injury details"
                  onClick={() => setSelectedInjuryDate(null)}
                >
                  <X size={16} />
                </button>
              </div>
              {selectedInjuries.map((event) => (
                <section key={event.workoutId}>
                  <h3>
                    {dateLabel(event.date)} · {event.name}
                  </h3>
                  <InjuryNote value={event.injury} />
                </section>
              ))}
            </div>
          )}
        </>
      )}
      <div className="body-strength-observation">
        <strong>{data.headline}</strong>
        <p>
          {data.enoughStrength
            ? data.comparisonWeightChange === null
              ? data.days <= 7
                ? "Choose 4 weeks or longer for a steadier weight comparison alongside strength."
                : "Strength compares the same lifts. More weigh-ins across two weeks will make the weight trend clearer."
              : `Matched 7-day weight averages: ${percent(data.comparisonWeightChange)}. Weight change does not directly measure body fat.`
            : "Repeat at least two weighted lifts on different dates for a broader strength trend."}
        </p>
      </div>
      <button
        className="text-btn bodyweight-history-action"
        onClick={onEntries ?? onLog}
      >
        <History size={15} /> Edit weight history
      </button>
      <details className="body-strength-method">
        <summary>Log values & how this works</summary>
        <p>
          Overall strength is an equal-weight index of repeated lifts, each
          compared with its own starting estimate. It uses completed working
          sets of 1–12 reps and estimated one-rep max, not a tested maximum.
          More sets, new exercises and heavier exercise types do not
          automatically raise the score. Samples, warm-ups, cardio, timed holds,
          and bodyweight or assisted exercises are excluded. Injury /
          pain-limited sessions are excluded when marked.
        </p>
        <p>
          The basket stays fixed within the selected period. Estimates are
          carried forward for up to 28 days; no future result is used. An
          exercise needs two logged dates to qualify. Bodyweight points are
          daily means and start at their first log. The weight-trend conclusion
          compares seven-day means with at least three logged days each, at
          least a week apart, over the strength comparison window. Unlogged days
          are not zero. Weight alone does not measure body fat.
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
          {editing ? "Update measurement" : "Save measurement"}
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
