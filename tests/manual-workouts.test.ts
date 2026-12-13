import { describe, expect, it } from "vitest";
import { initialState, EXERCISES } from "../src/lib/exercises";
import {
  makeDraft,
  localDate,
  volume,
  validateReferences,
  previousSets,
  progression,
} from "../src/lib/training";
import {
  createManualDraft,
  hasManualEntry,
  manualExercise,
  finalizeManualWorkout,
  swapManualExercise,
  manualEnd,
} from "../src/lib/manual-workouts";
import { stateSchema } from "../src/lib/model";
import { buildPlan } from "../src/lib/planning";
import { toKg } from "../src/lib/units";
const now = new Date(2026, 9, 21, 20, 0);
const fixture = () => {
  const state = initialState();
  state.planning = {
    restDays: [1, 4],
    carryForward: true,
    startsOn: "2026-10-19",
    exceptions: [],
  };
  state.routines[0].days = [2];
  const draft = createManualDraft(
    state,
    { routineId: "upper-a", date: "2026-10-20" },
    now,
  );
  draft.exercises = draft.exercises.slice(0, 1);
  draft.finishedAt = "18:30";
  draft.exercises[0].sets = draft.exercises[0].sets.map((s) => ({
    ...s,
    weight: 60,
    reps: 8,
  }));
  return { state, draft };
};
describe("logging completed workouts without live tracking", () => {
  it("starts a separately saved entry without disturbing a running workout", () => {
    const { state } = fixture();
    state.draft = makeDraft(state, "lower-a");
    const live = structuredClone(state.draft);
    const entry = createManualDraft(
      state,
      { routineId: "upper-a", date: "2026-10-20" },
      now,
    );
    expect(entry.name).toBe("Upper Body A");
    expect(entry.performedOn).toBe("2026-10-20");
    expect(entry.restEndsAt).toBeUndefined();
    expect(entry.durationMinutes).toBeNull();
    expect(state.draft).toEqual(live);
    expect(entry.id).not.toBe(live.id);
    expect(
      stateSchema.safeParse({ ...state, manualDraft: entry }).success,
    ).toBe(true);
  });
  it("ignores old untouched forms but preserves partial manual entries", () => {
    const blank = createManualDraft(initialState(), {}, now);
    expect(hasManualEntry(blank)).toBe(false);
    for (const edit of [
      { notes: "One set left" },
      { name: "Push" },
      { durationMinutes: 15 },
      { performedOn: "2026-10-20" },
      { finishedAt: "19:00" },
    ]) {
      expect(hasManualEntry({ ...blank, ...edit })).toBe(true);
    }
  });
  it("logs every entered set on the actual past date with no per-set completion toggle", () => {
    const { state, draft } = fixture();
    const workout = finalizeManualWorkout(state, draft, now);
    expect(workout.exercises[0].sets.every((s) => s.done)).toBe(true);
    expect(localDate(workout.startedAt)).toBe("2026-10-20");
    expect(workout.entryMode).toBe("manual");
    expect(volume(workout)).toBe(1440);
    expect(draft.exercises[0].sets.every((s) => !s.done)).toBe(true);
  });
  it("does not invent a duration when none is recorded", () => {
    const { state, draft } = fixture();
    const w = finalizeManualWorkout(state, draft, now);
    expect(w.duration).toBe(0);
    expect(w.durationRecorded).toBe(false);
    expect(w.startedAt).toBe(w.completedAt);
  });
  it("uses a provided duration to calculate the real start, including crossing midnight", () => {
    const { state, draft } = fixture();
    draft.performedOn = "2026-10-21";
    draft.finishedAt = "00:30";
    draft.durationMinutes = 90;
    const w = finalizeManualWorkout(state, draft, now);
    expect(w.duration).toBe(5400);
    expect(w.durationRecorded).toBe(true);
    expect(localDate(w.startedAt)).toBe("2026-10-20");
    expect(new Date(w.startedAt).getHours()).toBe(23);
  });
  it("includes manual sessions in exercise history and progression", () => {
    const { state, draft } = fixture();
    const w = finalizeManualWorkout(state, draft, now);
    expect(previousSets([w], "bench")[0].weight).toBe(60);
    expect(progression([w], state.routines[0].exercises[0], 2.5)).toMatchObject(
      { mode: "increase", weight: 62.5 },
    );
  });
  it("satisfies the original calendar occurrence rather than creating another catch-up workout", () => {
    const { state, draft } = fixture();
    const w = finalizeManualWorkout(state, draft, now);
    expect(w.plannedSessionId).toBe("upper-a@2026-10-20");
    const plan = buildPlan({ ...state, workouts: [w] }, undefined, now);
    expect(
      plan.sessions.find((s) => s.id === w.plannedSessionId),
    ).toMatchObject({ status: "completed", date: "2026-10-20" });
  });
  it("does not consume an occurrence already being tracked live", () => {
    const { state, draft } = fixture();
    state.draft = {
      ...makeDraft(state, "upper-a"),
      plannedSessionId: "upper-a@2026-10-20",
    };
    expect(
      finalizeManualWorkout(state, draft, now).plannedSessionId,
    ).toBeUndefined();
    const manual = finalizeManualWorkout(state, draft, now);
    const plan = buildPlan({ ...state, workouts: [manual] }, undefined, now);
    expect(
      plan.sessions.find((s) => s.id === state.draft!.plannedSessionId)?.status,
    ).toBe("active");
  });
  it("does not apply a future progression suggestion or use workouts after the selected date as prefill", () => {
    const { state, draft } = fixture();
    const w = finalizeManualWorkout(state, draft, now);
    state.workouts = [w];
    expect(manualExercise(state, "bench", "2026-10-19").sets[0].weight).toBe(0);
    expect(manualExercise(state, "bench", "2026-10-21").sets[0].weight).toBe(
      60,
    );
  });
  it("preserves entered pounds as canonical kg and optional effort ratings", () => {
    const { state, draft } = fixture();
    draft.unit = "lb";
    draft.exercises[0].unit = "lb";
    draft.exercises[0].sets[0] = {
      ...draft.exercises[0].sets[0],
      weight: toKg(135, "lb"),
      rpe: 8.5,
    };
    const w = finalizeManualWorkout(state, draft, now);
    expect(w.unit).toBe("lb");
    expect(w.exercises[0].sets[0].weight).toBe(toKg(135, "lb"));
    expect(w.exercises[0].sets[0].rpe).toBe(8.5);
  });
  it("swaps an unsubmitted manual lineup in place without duplicating sets", () => {
    const { state, draft } = fixture();
    draft.exercises[0].sets = draft.exercises[0].sets.slice(0, 1);
    const next = swapManualExercise(state, draft, 0, "chest-machine");
    expect(next.exercises).toHaveLength(1);
    expect(next.exercises[0].exerciseId).toBe("chest-machine");
    expect(next.exercises[0].sets).toHaveLength(1);
    expect(next.exercises[0].sets[0].weight).toBe(0);
    expect(next.performedOn).toBe(draft.performedOn);
  });
  it("rejects future dates and times, invalid calendar dates, empty entries and zero reps", () => {
    const { state, draft } = fixture();
    expect(() =>
      finalizeManualWorkout(
        state,
        { ...draft, performedOn: "2026-10-22" },
        now,
      ),
    ).toThrow("past");
    expect(() =>
      finalizeManualWorkout(
        state,
        { ...draft, performedOn: "2026-10-21", finishedAt: "23:00" },
        now,
      ),
    ).toThrow("past");
    expect(() => manualEnd({ ...draft, performedOn: "2026-02-30" })).toThrow(
      "valid",
    );
    expect(() =>
      finalizeManualWorkout(state, { ...draft, exercises: [] }, now),
    ).toThrow("exercise");
    draft.exercises[0].sets[0].reps = 0;
    expect(() => finalizeManualWorkout(state, draft, now)).toThrow("rep");
  });
  it("rejects duplicate saves and invalid durations", () => {
    const { state, draft } = fixture();
    state.workouts = [finalizeManualWorkout(state, draft, now)];
    expect(() => finalizeManualWorkout(state, draft, now)).toThrow("already");
    expect(
      stateSchema.safeParse({
        ...state,
        manualDraft: { ...draft, durationMinutes: 1441 },
      }).success,
    ).toBe(false);
  });
  it("round trips both live and manual drafts in backups and validates their exercise references", () => {
    const { state, draft } = fixture();
    state.draft = makeDraft(state, "lower-a");
    state.manualDraft = draft;
    expect(stateSchema.parse(JSON.parse(JSON.stringify(state)))).toEqual(state);
    expect(
      validateReferences(
        state,
        EXERCISES.map((e) => e.id),
      ),
    ).toBe(true);
    state.manualDraft.exercises[0].exerciseId = "missing";
    expect(
      validateReferences(
        state,
        EXERCISES.map((e) => e.id),
      ),
    ).toBe(false);
  });
});
