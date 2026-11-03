import { describe, it, expect } from "vitest";
import { defaultRoutines, initialState, EXERCISES } from "../src/lib/exercises";
import {
  demoState,
  e1rm,
  makeDraft,
  previousSets,
  progression,
  toDisplay,
  toKg,
  validateReferences,
  volume,
  weekStart,
  localDate,
  workSets,
} from "../src/lib/training";
import {
  stateSchema,
  setSchema,
  type Workout,
  type SetEntry,
} from "../src/lib/model";
const target = defaultRoutines()[0].exercises[0];
const set = (patch: Partial<SetEntry> = {}): SetEntry => ({
  id: crypto.randomUUID(),
  weight: 60,
  reps: 8,
  rpe: 8,
  kind: "normal",
  done: true,
  ...patch,
});
const workout = (
  sets: SetEntry[],
  date = "2026-10-20T12:00:00.000Z",
): Workout => ({
  id: crypto.randomUUID(),
  name: "Upper",
  routineId: "upper-a",
  startedAt: date,
  completedAt: "2026-10-20T13:00:00.000Z",
  duration: 3600,
  notes: "",
  exercises: [{ exerciseId: "bench", notes: "", sets }],
});
describe("training progression", () => {
  it("accepts sets without the retired field while retaining older backup values", () => {
    const { rpe, ...entry } = set();
    expect(setSchema.parse(entry).rpe).toBeNull();
    expect(setSchema.parse({ ...entry, rpe }).rpe).toBe(rpe);
  });
  it("waits for a baseline instead of prescribing an invented weight", () =>
    expect(progression([], target, 2.5)).toMatchObject({
      mode: "baseline",
      weight: 0,
    }));
  it("increases only once all planned working sets reach the upper range", () => {
    const w = workout([set(), set(), set()]);
    expect(progression([w], target, 2.5)).toMatchObject({
      mode: "increase",
      weight: 62.5,
    });
  });
  it("keeps the same load when even one working set misses the range", () => {
    expect(
      progression([workout([set(), set(), set({ reps: 7 })])], target, 2.5)
        .mode,
    ).toBe("repeat");
  });
  it("does not increase after an incomplete session and ignores legacy effort ratings", () => {
    expect(progression([workout([set(), set()])], target, 2.5).mode).toBe(
      "repeat",
    );
    expect(
      progression([workout([set(), set(), set({ rpe: 10 })])], target, 2.5)
        .mode,
    ).toBe("increase");
  });
  it("excludes warmups and incomplete sets", () => {
    const w = workout([
      set({ kind: "warmup", weight: 20, reps: 12 }),
      set(),
      set(),
      set(),
      set({ done: false, weight: 100, reps: 1 }),
    ]);
    expect(previousSets([w], "bench")).toHaveLength(3);
    expect(volume(w)).toBe(1440);
    expect(workSets(w)).toHaveLength(3);
  });
  it("never uses sample history to prescribe real training loads", () => {
    const w = { ...workout([set(), set(), set()]), sample: true };
    expect(progression([w], target, 2.5).mode).toBe("baseline");
  });
  it("does not infer a load increase for added-load-free bodyweight sets", () =>
    expect(
      progression(
        [workout([set({ weight: 0 }), set({ weight: 0 }), set({ weight: 0 })])],
        target,
        2.5,
      ).mode,
    ).toBe("repeat"));
  it("uses the most recent logged session, regardless of input order", () => {
    const older = workout([set({ weight: 50 })], "2026-10-01T12:00:00.000Z");
    const recent = workout([set({ weight: 60 })]);
    expect(previousSets([recent, older], "bench")[0].weight).toBe(60);
  });
  it("suggests the next load while leaving reps blank", () => {
    const s = initialState();
    s.workouts = [workout([set(), set(), set()])];
    const d = makeDraft(s, "upper-a");
    expect(
      d.exercises[0].sets.every(
        (x) => x.weight === 62.5 && x.reps === 0 && !x.done,
      ),
    ).toBe(true);
  });
  it("does not progress a set marked as failure", () =>
    expect(
      progression(
        [workout([set(), set(), set({ kind: "failure" })])],
        target,
        2.5,
      ).mode,
    ).toBe("repeat"));
  it("does not progress when working loads are mixed", () =>
    expect(
      progression([workout([set(), set(), set({ weight: 55 })])], target, 2.5)
        .mode,
    ).toBe("repeat"));
  it("converts kg and lb reversibly without changing stored mass", () =>
    expect(toKg(toDisplay(75, "lb"), "lb")).toBeCloseTo(75, 10));
  it("estimates singles exactly and uses Epley for rep sets", () => {
    expect(e1rm(100, 1)).toBe(100);
    expect(e1rm(60, 10)).toBe(80);
  });
  it("creates valid demo data without replacing real workouts", () => {
    const s = initialState();
    const real = workout([set()]);
    s.workouts = [real];
    const d = demoState(s);
    expect(stateSchema.safeParse(d).success).toBe(true);
    expect(d.workouts).toContainEqual(real);
    expect(d.workouts.filter((w) => w.sample).length).toBeGreaterThan(20);
    expect(demoState(d).workouts.length).toBe(d.workouts.length);
  });
  it("validates exercise references before restore", () => {
    const s = initialState();
    expect(
      validateReferences(
        s,
        EXERCISES.map((x) => x.id),
      ),
    ).toBe(true);
    s.routines[0].exercises[0].exerciseId = "missing";
    expect(
      validateReferences(
        s,
        EXERCISES.map((x) => x.id),
      ),
    ).toBe(false);
  });
  it("rejects duplicate record identities and invalid rep ranges", () => {
    const s = initialState();
    s.routines.push({ ...s.routines[0] });
    expect(stateSchema.safeParse(s).success).toBe(false);
    const t = initialState();
    t.routines[0].exercises[0].repMin = 20;
    expect(stateSchema.safeParse(t).success).toBe(false);
  });
  it.each([
    [new Date(2026, 9, 25, 14), "2026-10-25"],
    [new Date(2026, 9, 26, 14), "2026-10-25"],
    [new Date(2026, 9, 31, 23, 59), "2026-10-25"],
    [new Date(2026, 10, 1, 14), "2026-11-01"],
    [new Date(2027, 0, 1, 14), "2026-12-27"],
  ])("starts the local training week on Sunday for %s", (date, expected) => {
    const start = weekStart(date);
    expect(start.getDay()).toBe(0);
    expect(localDate(start)).toBe(expected);
    expect(start.getHours()).toBe(0);
    expect(start.getMinutes()).toBe(0);
    expect(date.getHours()).not.toBe(0);
  });
});
