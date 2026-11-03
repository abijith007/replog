"use client";
import { useState } from "react";
import {
  CalendarRange,
  Plus,
  StopCircle,
  Pencil,
  Copy,
  Trash2,
} from "lucide-react";
import { type AppState, type TrainingProgram, uid } from "@/lib/model";
import { localDate } from "@/lib/training";
import { datePlus, programEnd, saveProgram } from "@/lib/programs";
import { planningFor, DAY_NAMES } from "@/lib/planning";
import { Modal } from "./ui";
import NumberField from "./number-field";
export default function ProgramBuilder({
  state,
  onChange,
  onClose,
}: {
  state: AppState;
  onChange: (fn: (s: AppState) => AppState) => void;
  onClose: () => void;
}) {
  const today = localDate(),
    [editing, setEditing] = useState<TrainingProgram | null>(null),
    [confirmStop, setConfirmStop] = useState<TrainingProgram | null>(null),
    [error, setError] = useState(""),
    rest = planningFor(state).restDays;
  function create(source?: TrainingProgram) {
    setError("");
    setEditing(
      source
        ? {
            ...structuredClone(source),
            id: uid(),
            name: `${source.name} copy`.slice(0, 80),
            startsOn: today,
            endsOn: undefined,
          }
        : {
            id: uid(),
            name: "",
            startsOn: today,
            weeks: Array.from({ length: 6 }, (_, i) => ({
              label: `Week ${i + 1}`,
              loadPercent: 100,
              setsPercent: 100,
            })),
            days: state.routines
              .flatMap((r) =>
                r.days
                  .filter((day) => !rest.includes(day))
                  .map((day) => ({
                    day,
                    routineId: r.id,
                    rotation: [null, ...(r.variations ?? []).map((v) => v.id)],
                  })),
              )
              .filter((d, i, a) => a.findIndex((x) => x.day === d.day) === i),
          },
    );
  }
  if (editing)
    return (
      <Modal
        title="Build a training block"
        subtitle="Use your routines, rotate lineups, and choose your own lighter weeks."
        onClose={() => setEditing(null)}
        wide
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            try {
              onChange((s) => saveProgram(s, editing, today));
              setEditing(null);
              setError("");
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          <div className="form-grid">
            <label>
              Program name
              <input
                aria-label="Program name"
                required
                maxLength={80}
                value={editing.name}
                placeholder="e.g. Six-week strength block"
                onChange={(e) =>
                  setEditing({ ...editing, name: e.target.value })
                }
              />
            </label>
            <label>
              Start date
              <input
                aria-label="Program start date"
                type="date"
                min={today}
                max="2100-01-01"
                required
                value={editing.startsOn}
                onChange={(e) => {
                  if (e.target.value)
                    setEditing({ ...editing, startsOn: e.target.value });
                }}
              />
            </label>
            <label>
              Number of weeks
              <NumberField
                aria-label="Program weeks"
                value={editing.weeks.length}
                min={1}
                max={24}
                step={1}
                decimals={0}
                required
                onValueChange={(v) => {
                  if (v !== null)
                    setEditing({
                      ...editing,
                      weeks: Array.from(
                        { length: v },
                        (_, i) =>
                          editing.weeks[i] ?? {
                            label: `Week ${i + 1}`,
                            loadPercent: 100,
                            setsPercent: 100,
                          },
                      ),
                    });
                }}
              />
            </label>
          </div>
          <h3 className="tool-section-title">Weekly sessions</h3>
          <p className="instruction-text">
            Your weekly rest days stay in place. A program temporarily supplies
            the routine assignments; your usual week resumes when it ends.
          </p>
          <div className="program-days">
            {[0, 1, 2, 3, 4, 5, 6].map((day) => {
              const slot = editing.days.find((d) => d.day === day),
                routine = state.routines.find((r) => r.id === slot?.routineId);
              return (
                <article key={day}>
                  <strong>{DAY_NAMES[day]}</strong>
                  <label>
                    <span className="sr-only">{DAY_NAMES[day]} routine</span>
                    <select
                      aria-label={`${DAY_NAMES[day]} program routine`}
                      disabled={rest.includes(day)}
                      value={slot?.routineId ?? ""}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          days: [
                            ...editing.days.filter((d) => d.day !== day),
                            ...(e.target.value
                              ? [
                                  {
                                    day,
                                    routineId: e.target.value,
                                    rotation: [
                                      null,
                                      ...(
                                        state.routines.find(
                                          (r) => r.id === e.target.value,
                                        )?.variations ?? []
                                      ).map((v) => v.id),
                                    ],
                                  },
                                ]
                              : []),
                          ],
                        })
                      }
                    >
                      <option value="">
                        {rest.includes(day)
                          ? "Preferred rest day"
                          : "Rest / open day"}
                      </option>
                      {state.routines.map((r) => (
                        <option value={r.id} key={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  {slot && routine && (
                    <label className="program-rotation">
                      Lineup rotation
                      <select
                        aria-label={`${DAY_NAMES[day]} lineup rotation`}
                        value={
                          slot.rotation.length > 1
                            ? "alternate"
                            : (slot.rotation[0] ?? "original")
                        }
                        onChange={(e) =>
                          setEditing({
                            ...editing,
                            days: editing.days.map((d) =>
                              d.day === day
                                ? {
                                    ...d,
                                    rotation:
                                      e.target.value === "alternate"
                                        ? [
                                            null,
                                            ...(routine.variations ?? []).map(
                                              (v) => v.id,
                                            ),
                                          ]
                                        : [
                                            e.target.value === "original"
                                              ? null
                                              : e.target.value,
                                          ],
                                  }
                                : d,
                            ),
                          })
                        }
                      >
                        <option value="original">Original every week</option>
                        {!!routine.variations?.length && (
                          <option value="alternate">
                            Alternate original + variations
                          </option>
                        )}
                        {routine.variations?.map((v) => (
                          <option value={v.id} key={v.id}>
                            {v.name} every week
                          </option>
                        ))}
                      </select>
                      <small>
                        {slot.rotation.length > 1
                          ? slot.rotation
                              .map((id) =>
                                id
                                  ? routine.variations?.find((v) => v.id === id)
                                      ?.name
                                  : routine.name,
                              )
                              .join(" → ")
                          : "Same lineup each week"}
                      </small>
                    </label>
                  )}
                </article>
              );
            })}
          </div>
          <h3 className="tool-section-title">Week-by-week targets</h3>
          <p className="instruction-text">
            100% follows your normal targets. A lighter week scales suggested
            loads and set counts; it never marks sets complete. Cardio is
            unchanged.
          </p>
          <div className="program-weeks">
            {editing.weeks.map((w, i) => (
              <details key={i}>
                <summary>
                  <span>
                    Week {i + 1} · {w.label}
                  </span>
                  <small>
                    {w.loadPercent}% load · {w.setsPercent}% sets
                  </small>
                </summary>
                <div className="form-grid">
                  <label>
                    Week label
                    <input
                      aria-label={`Week ${i + 1} label`}
                      required
                      maxLength={60}
                      value={w.label}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          weeks: editing.weeks.map((x, j) =>
                            i === j ? { ...x, label: e.target.value } : x,
                          ),
                        })
                      }
                    />
                  </label>
                  <label>
                    Load (% of usual)
                    <NumberField
                      aria-label={`Week ${i + 1} load percent`}
                      value={w.loadPercent}
                      min={10}
                      max={100}
                      step={1}
                      required
                      decimals={0}
                      onValueChange={(v) => {
                        if (v !== null)
                          setEditing({
                            ...editing,
                            weeks: editing.weeks.map((x, j) =>
                              i === j ? { ...x, loadPercent: v } : x,
                            ),
                          });
                      }}
                    />
                  </label>
                  <label>
                    Working sets (%)
                    <NumberField
                      aria-label={`Week ${i + 1} sets percent`}
                      value={w.setsPercent}
                      min={25}
                      max={100}
                      step={1}
                      required
                      decimals={0}
                      onValueChange={(v) => {
                        if (v !== null)
                          setEditing({
                            ...editing,
                            weeks: editing.weeks.map((x, j) =>
                              i === j ? { ...x, setsPercent: v } : x,
                            ),
                          });
                      }}
                    />
                  </label>
                </div>
              </details>
            ))}
          </div>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button className="btn primary full" disabled={!editing.days.length}>
            Save training block
          </button>
        </form>
      </Modal>
    );
  return (
    <Modal
      title="Training programs"
      subtitle="Give the next few weeks a plan. Your existing routines stay yours."
      onClose={onClose}
      wide
    >
      <button
        className="btn primary"
        disabled={!state.routines.length}
        onClick={() => create()}
      >
        <Plus size={17} />
        Build a program
      </button>
      <div className="program-list">
        {state.programs?.map((p) => {
          const end = programEnd(p),
            active = p.startsOn <= today && end > today,
            upcoming = p.startsOn > today;
          return (
            <article key={p.id}>
              <CalendarRange size={23} />
              <div>
                <strong>{p.name}</strong>
                <small>
                  {p.startsOn} – {datePlus(end, -1)} · {p.weeks.length} planned
                  weeks
                </small>
                <span className="program-badge">
                  {active
                    ? "In progress"
                    : upcoming
                      ? "Upcoming"
                      : "Completed / stopped"}
                </span>
              </div>
              <div className="tool-actions">
                {upcoming && (
                  <button
                    className="icon-btn"
                    aria-label={`Edit program ${p.name}`}
                    onClick={() => {
                      setEditing(structuredClone(p));
                      setError("");
                    }}
                  >
                    <Pencil size={16} />
                  </button>
                )}
                <button
                  className="icon-btn"
                  aria-label={`Copy program ${p.name}`}
                  onClick={() => create(p)}
                >
                  <Copy size={16} />
                </button>
                {(active || upcoming) && (
                  <button
                    className="text-btn"
                    onClick={() => setConfirmStop(p)}
                  >
                    {active ? <StopCircle size={15} /> : <Trash2 size={15} />}{" "}
                    {active ? "Stop" : "Remove"}
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {!state.programs?.length && (
        <p className="instruction-text">
          Build a block from one to 24 weeks. You can alternate saved variations
          and set lighter weeks without changing your base routines.
        </p>
      )}
      {confirmStop && (
        <Modal
          title={
            confirmStop.startsOn > today
              ? "Remove upcoming program?"
              : "Stop this program after today?"
          }
          subtitle="Recorded workouts stay in History. Your regular weekly plan resumes afterward."
          onClose={() => setConfirmStop(null)}
        >
          <div className="modal-actions">
            <button
              className="btn secondary"
              onClick={() => setConfirmStop(null)}
            >
              Keep program
            </button>
            <button
              className="btn danger"
              onClick={() => {
                const p = confirmStop;
                onChange((s) => ({
                  ...s,
                  programs:
                    p.startsOn > today
                      ? s.programs?.filter((x) => x.id !== p.id)
                      : s.programs?.map((x) =>
                          x.id === p.id
                            ? { ...x, endsOn: datePlus(today, 1) }
                            : x,
                        ),
                }));
                setConfirmStop(null);
              }}
            >
              {confirmStop.startsOn > today
                ? "Remove program"
                : "Stop after today"}
            </button>
          </div>
        </Modal>
      )}
    </Modal>
  );
}
