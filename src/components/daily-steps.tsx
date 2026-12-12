"use client";
import { useEffect, useId, useRef, useState } from "react";
import {
  ArrowUpRight,
  ChartColumnIncreasing,
  Check,
  CalendarDays,
  Footprints,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import type { AppState } from "@/lib/model";
import { localDate } from "@/lib/training";
import { saveSteps, stepSummary } from "@/lib/steps";
import { Modal, num } from "./ui";
import GroupedIntegerField from "./grouped-integer-field";
import StepTrends from "./step-trends";
import Pagination from "./pagination";
import QuickDates from "./quick-dates";
import EntryUndo from "./entry-undo";
import { restoreDeletedEntry } from "@/lib/entry-recovery";

const dayLabel = (date: string) =>
  new Date(date + "T12:00:00").toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });

export function StepsCard({
  state,
  onLog,
  onInsights,
  today = localDate(),
  compact = false,
}: {
  state: AppState;
  onLog: () => void;
  onInsights: () => void;
  today?: string;
  compact?: boolean;
}) {
  const summary = stepSummary(state, today);
  return (
    <section
      className={
        "card daily-steps-card steps-summary-card" +
        (compact ? " compact-steps" : "")
      }
      aria-label="Daily steps"
    >
      <div className="steps-summary-heading">
        <h2>
          <Footprints size={18} />
          Daily steps
        </h2>
        <button className="btn secondary" onClick={onLog}>
          {summary.today === null ? <Plus size={15} /> : <Pencil size={15} />}
          {summary.today === null ? "Log steps" : "Edit steps"}
        </button>
      </div>
      <div className="steps-summary-values">
        <div>
          <span>Today</span>
          <strong>{summary.today === null ? "—" : num(summary.today)}</strong>
          <small>
            {summary.today === null
              ? "Not logged"
              : summary.today >= summary.goal
                ? "Goal reached"
                : `${num(summary.goal - summary.today)} to goal`}
          </small>
        </div>
        <div>
          <span>7-day average</span>
          <strong>
            {summary.average === null ? "—" : num(summary.average)}
          </strong>
          <small>
            {summary.loggedDays} {summary.loggedDays === 1 ? "day" : "days"}{" "}
            logged
          </small>
        </div>
      </div>
      <div
        className="steps-meter"
        role="progressbar"
        aria-label="Today's step goal"
        aria-valuemin={0}
        aria-valuemax={summary.goal}
        aria-valuenow={Math.min(summary.today ?? 0, summary.goal)}
        aria-valuetext={
          summary.today === null
            ? "No steps logged today"
            : `${num(summary.today)} of ${num(summary.goal)} steps`
        }
      >
        <span
          style={{
            width: `${Math.min(100, ((summary.today ?? 0) / summary.goal) * 100)}%`,
          }}
        />
      </div>
      <div className="steps-summary-footer">
        <small>Goal {num(summary.goal)}</small>
        <button className="text-btn" onClick={onInsights}>
          <ChartColumnIncreasing size={15} />
          View insights
          <ArrowUpRight size={14} />
        </button>
      </div>
    </section>
  );
}

export default function DailySteps({
  state,
  onUpdate,
  onClose,
  initialView = "log",
  initialHistory = false,
}: {
  state: AppState;
  onUpdate: (fn: (state: AppState) => AppState) => void;
  onClose: () => void;
  initialView?: "log" | "trends";
  initialHistory?: boolean;
}) {
  const today = localDate();
  const sectionId = useId();
  const entryForm = useRef<HTMLFormElement>(null);
  const history = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (initialHistory)
      history.current?.scrollIntoView({ block: "start", behavior: "instant" });
  }, [initialHistory]);
  const [view, setView] = useState<"log" | "trends">(initialView);
  const [date, setDate] = useState(today),
    [steps, setSteps] = useState<number | null>(
      state.dailySteps?.find((row) => row.date === today)?.steps ?? null,
    ),
    [goal, setGoal] = useState<number | null>(
      state.settings.dailyStepGoal ?? 8000,
    ),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [page, setPage] = useState(0),
    [deleted, setDeleted] = useState<
      NonNullable<AppState["dailySteps"]>[number] | null
    >(null);
  const rows = [...(state.dailySteps ?? [])].sort((a, b) =>
    b.date.localeCompare(a.date),
  );
  const existing = rows.some((row) => row.date === date);
  const currentPage = Math.min(
    page,
    Math.max(0, Math.ceil(rows.length / 5) - 1),
  );
  function selectDate(date: string) {
    setDate(date);
    setSteps(state.dailySteps?.find((row) => row.date === date)?.steps ?? null);
    setError("");
    setNotice("");
  }
  return (
    <Modal
      className={
        "daily-steps-modal quick-entry-modal" +
        (view === "log" ? " quick-entry-log" : "")
      }
      title="Daily steps"
      onClose={onClose}
    >
      {deleted &&
        !state.dailySteps?.some((row) => row.date === deleted.date) &&
        (state.dailySteps?.length ?? 0) < 20000 && (
          <EntryUndo
            message={`Deleted steps for ${dayLabel(deleted.date)}.`}
            onDismiss={() => setDeleted(null)}
            onUndo={() => {
              onUpdate((current) => ({
                ...current,
                dailySteps: restoreDeletedEntry(
                  current.dailySteps ?? [],
                  deleted,
                  (entry) => entry.date,
                  20000,
                ),
              }));
              if (date === deleted.date) setSteps(deleted.steps);
              setDeleted(null);
              setNotice("Step total restored.");
            }}
          />
        )}
      <div
        className="steps-view-tabs"
        role="tablist"
        aria-label="Daily steps sections"
      >
        {(["log", "trends"] as const).map((section) => (
          <button
            key={section}
            role="tab"
            id={`${sectionId}-${section}-tab`}
            aria-selected={view === section}
            aria-controls={`${sectionId}-${section}`}
            tabIndex={view === section ? 0 : -1}
            onClick={() => setView(section)}
            onKeyDown={(event) => {
              if (
                !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)
              )
                return;
              event.preventDefault();
              const next =
                event.key === "Home"
                  ? "log"
                  : event.key === "End"
                    ? "trends"
                    : view === "log"
                      ? "trends"
                      : "log";
              setView(next);
              document.getElementById(`${sectionId}-${next}-tab`)?.focus();
            }}
          >
            {section === "log" ? "Log & history" : "Trends & insights"}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id={`${sectionId}-log`}
        aria-labelledby={`${sectionId}-log-tab`}
        hidden={view !== "log"}
      >
        <form
          ref={entryForm}
          onSubmit={(e) => {
            e.preventDefault();
            setError("");
            try {
              if (steps === null) throw new Error("Enter your step total.");
              saveSteps(state, date, steps, today);
              onUpdate((s) => saveSteps(s, date, steps, today));
              setNotice(
                `${existing ? "Updated" : "Saved"} ${num(steps)} steps for ${dayLabel(date)}.`,
              );
            } catch (error) {
              setError(
                error instanceof Error
                  ? error.message
                  : "Unable to save steps.",
              );
            }
          }}
        >
          <QuickDates value={date} onChange={selectDate} today={today} />
          <div className="steps-entry-row">
            <label>
              Date
              <span className="steps-date-control">
                <span className="steps-date-value" aria-hidden="true">
                  {date
                    ? new Date(date + "T12:00:00").toLocaleDateString(
                        undefined,
                        { month: "short", day: "numeric" },
                      )
                    : "Choose date"}
                  {date && (
                    <span className="steps-date-year">
                      , {new Date(date + "T12:00:00").getFullYear()}
                    </span>
                  )}
                </span>
                <CalendarDays size={14} aria-hidden="true" />
                <input
                  aria-label="Date"
                  type="date"
                  value={date}
                  min="2000-01-01"
                  max={today}
                  onChange={(e) => selectDate(e.target.value)}
                  required
                />
              </span>
            </label>
            <label>
              Total steps
              <GroupedIntegerField
                key={date}
                value={steps}
                onValueChange={setSteps}
                min={0}
                max={200000}
                required
                placeholder="e.g. 7,500"
              />
            </label>
            <button
              className="btn primary steps-save-button"
              aria-label={existing ? "Update steps" : "Save steps"}
              title={existing ? "Update steps" : "Save steps"}
            >
              <Check size={16} aria-hidden="true" />
              <span className="steps-save-full" aria-hidden="true">
                {existing ? "Update steps" : "Save steps"}
              </span>
              <span className="steps-save-short" aria-hidden="true">
                {existing ? "Update" : "Save"}
              </span>
            </button>
          </div>
          <p className="fineprint">
            {existing
              ? "Replaces this date’s total."
              : "Enter the daily total."}{" "}
            Zero counts; blank is unlogged.
          </p>
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
          {notice && (
            <p className="steps-save-notice" role="status">
              <Check size={16} />
              {notice}
            </p>
          )}
        </form>
        <details className="quick-entry-secondary">
          <summary>Daily goal</summary>
          <form
            className="steps-goal-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (
                goal === null ||
                !Number.isInteger(goal) ||
                goal < 1 ||
                goal > 200000
              )
                return;
              onUpdate((s) => ({
                ...s,
                settings: { ...s.settings, dailyStepGoal: goal },
              }));
              setNotice(`Daily goal updated to ${num(goal)} steps.`);
            }}
          >
            <label>
              Daily step goal
              <GroupedIntegerField
                value={goal}
                onValueChange={setGoal}
                min={1}
                max={200000}
                required
              />
            </label>
            <button className="btn secondary">Save goal</button>
          </form>
        </details>
        <details
          className="quick-entry-secondary"
          open={initialHistory || undefined}
        >
          <summary>Step history</summary>
          <div className="steps-history" ref={history}>
            <h3>
              Step history{" "}
              <small>
                {currentPage === 0 ? "Latest 5 entries" : "5 entries per page"}
              </small>
            </h3>
            {!rows.length && <p>No steps logged yet.</p>}
            {rows.slice(currentPage * 5, currentPage * 5 + 5).map((row) => (
              <div className="steps-history-row" key={row.date}>
                <button
                  className="steps-history-edit"
                  onClick={() => {
                    selectDate(row.date);
                    entryForm.current?.scrollIntoView({
                      block: "start",
                      behavior: "instant",
                    });
                  }}
                  aria-label={`Edit steps for ${row.date}`}
                >
                  <span>
                    {dayLabel(row.date)}
                    <small>{row.date.slice(0, 4)}</small>
                  </span>
                  <strong>
                    {num(row.steps)} <small>steps</small>
                  </strong>
                  <Pencil size={15} />
                </button>
                <button
                  className="icon-btn danger-text"
                  aria-label={`Delete steps for ${row.date}`}
                  onClick={() => {
                    setDeleted(row);
                    onUpdate((current) => ({
                      ...current,
                      dailySteps: current.dailySteps?.filter(
                        (entry) => entry.date !== row.date,
                      ),
                    }));
                    if (date === row.date) setSteps(null);
                    setNotice("");
                  }}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
            <Pagination
              page={currentPage}
              size={5}
              total={rows.length}
              label="Step history pages"
              onPage={(next) => {
                setPage(next);
              }}
            />
          </div>
        </details>
      </div>
      <div
        role="tabpanel"
        id={`${sectionId}-trends`}
        aria-labelledby={`${sectionId}-trends-tab`}
        hidden={view !== "trends"}
      >
        {view === "trends" && <StepTrends state={state} today={today} />}
      </div>
    </Modal>
  );
}
