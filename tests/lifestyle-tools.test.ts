import { describe, it, expect } from "vitest";
import { initialState, EXERCISES } from "../src/lib/exercises";
import {
  type AppState,
  type TrainingProgram,
  type Workout,
  uid,
  stateSchema,
} from "../src/lib/model";
import { defaultPlates } from "../src/lib/plates";
import {
  updatePreferences,
  toCm,
  toLengthDisplay,
  toKg,
  scaleSuggestedLoad,
} from "../src/lib/units";
import {
  makeDraft,
  progression,
  validateReferences,
  localDate,
} from "../src/lib/training";
import { buildPlan } from "../src/lib/planning";
import {
  saveProgram,
  programSession,
  applyProgramDraft,
  programEnd,
  programExercise,
} from "../src/lib/programs";
import { startSuggestedSession } from "../src/lib/insights";
import {
  editWorkoutDraft,
  saveWorkoutEdit,
  trashWorkout,
  restoreWorkout,
} from "../src/lib/workout-history";
import { workoutCardContent, type CardOptions } from "../src/lib/workout-card";
import { restAlertDue } from "../src/lib/rest-alerts";
const now = new Date(2026, 9, 22, 12),
  normal = (): Workout => {
    const s = initialState(),
      d = makeDraft(s, s.routines[0].id);
    return {
      ...d,
      id: uid(),
      startedAt: new Date(2026, 9, 20, 12).toISOString(),
      completedAt: new Date(2026, 9, 20, 13).toISOString(),
      duration: 3600,
      exercises: d.exercises.slice(0, 1).map((e) => ({
        ...e,
        sets: e.sets.map((row) => ({
          ...row,
          weight: 60,
          reps: 8,
          done: true,
        })),
      })),
    };
  };
function block(): TrainingProgram {
  return {
    id: "block",
    name: "Strength block",
    startsOn: "2026-10-19",
    weeks: [
      { label: "Build", loadPercent: 100, setsPercent: 100 },
      { label: "Lighter", loadPercent: 70, setsPercent: 50 },
    ],
    days: [{ day: 2, routineId: "upper-a", rotation: [null, "b"] }],
  };
}
function programState() {
  const s = initialState();
  s.routines[0].variations = [
    {
      id: "b",
      name: "Upper B",
      exercises: s.routines[0].exercises.slice(0, 2),
    },
  ];
  s.planning = {
    restDays: [1, 4],
    startsOn: "2026-10-19",
    carryForward: true,
    exceptions: [],
  };
  s.workouts = [normal()];
  return saveProgram(s, block(), "2026-10-19");
}
describe("gym profiles", () => {
  it("switches inventory and equipment together without changing units or logged data", () => {
    const s = initialState();
    s.draft = makeDraft(s, s.routines[0].id);
    s.gyms = [
      {
        id: "home",
        name: "Home",
        equipment: ["Dumbbell", "Bodyweight"],
        plateProfile: { ...defaultPlates("lb"), bar: 35 },
      },
    ];
    const next = updatePreferences(s, { activeGymId: "home" });
    expect(next.settings.equipment).toEqual(["Dumbbell", "Bodyweight"]);
    expect(next.settings.plateProfile?.bar).toBe(35);
    expect(next.settings.unit).toBe(s.settings.unit);
    expect(next.draft).toEqual(s.draft);
    expect(stateSchema.safeParse(next).success).toBe(true);
  });
  it("keeps edits with the selected gym and validates active references", () => {
    const s = initialState();
    s.gyms = [
      {
        id: "home",
        name: "Home",
        equipment: ["Dumbbell"],
        plateProfile: defaultPlates("kg"),
      },
    ];
    const next = updatePreferences(
      updatePreferences(s, { activeGymId: "home" }),
      {
        plateProfile: { ...defaultPlates("kg"), bar: 15 },
        equipment: ["Bodyweight"],
      },
    );
    expect(next.gyms![0]).toMatchObject({
      plateProfile: { bar: 15 },
      equipment: ["Bodyweight"],
    });
    next.settings.activeGymId = "missing";
    expect(
      validateReferences(
        next,
        EXERCISES.map((e) => e.id),
      ),
    ).toBe(false);
  });
});
describe("multiweek programs", () => {
  it("rotates saved variants on original occurrence dates and carries targets with catch-up", () => {
    const s = programState(),
      plan = buildPlan(s, "2026-11-10", new Date(2026, 9, 27, 12)),
      session = plan.sessions.find(
        (x) => x.routineId === "upper-a" && x.originalDate === "2026-10-27",
      );
    expect(session).toMatchObject({
      variationId: "b",
      programContext: { week: 2, label: "Lighter", loadPercent: 70 },
    });
    const first = programSession(s, "2026-10-20", "upper-a");
    expect(first?.variationId).toBeUndefined();
    expect(programEnd(s.programs![0])).toBe("2026-11-02");
  });
  it("returns to the existing week after a program ends and never changes templates", () => {
    const s = programState(),
      days = structuredClone(s.routines);
    s.planning!.restDays = [];
    const plan = buildPlan(s, "2026-11-10", now);
    expect(
      plan.sessions.some(
        (x) => x.routineId === "upper-a" && x.originalDate === "2026-11-02",
      ),
    ).toBe(true);
    expect(s.routines).toEqual(days);
    expect(stateSchema.safeParse(s).success).toBe(true);
  });
  it("reduces only suggested strength loads and set counts, preserving actual logs", () => {
    const s = programState(),
      d = applyProgramDraft(s, makeDraft(s, "upper-a", "b"), "2026-10-27");
    expect(d.programContext?.week).toBe(2);
    expect(d.exercises[0].sets).toHaveLength(2);
    expect(d.exercises[0].sets[0]).toMatchObject({
      weight: 43.75,
      done: false,
    });
    expect(d.exercises[0].target).toMatchObject({ sets: 2, loadPercent: 70 });
    expect(s.workouts[0].exercises[0].sets[0].weight).toBe(60);
    expect(programExercise(d.exercises[0], d.programContext!)).toEqual(
      d.exercises[0],
    );
  });
  it("does not reset regular-load progression after a lighter week", () => {
    const s = programState(),
      w = normal(),
      light = {
        ...normal(),
        id: uid(),
        startedAt: new Date(2026, 9, 21, 12).toISOString(),
        programContext: {
          id: "block",
          name: "Block",
          week: 1,
          label: "Lighter",
          loadPercent: 70,
          setsPercent: 50,
        },
      };
    light.exercises[0].sets.forEach((row) => (row.weight = 42));
    expect(
      progression([w, light], s.routines[0].exercises[0], 2.5).weight,
    ).toBe(62.5);
  });
  it("honors program variants and lighter targets when starting an insight preview", () => {
    const s = programState();
    s.workouts = [{ ...normal(), plannedSessionId: "upper-a@2026-10-20" }];
    const result = startSuggestedSession(
      s,
      "upper-a",
      "routine",
      new Date(2026, 9, 27, 12),
    );
    expect(result.draft?.programContext?.week).toBe(2);
    expect(result.draft?.variationId).toBe("b");
    expect(result.draft?.exercises[0].sets).toHaveLength(2);
    expect(result.draft?.exercises[0].sets[0].weight).toBe(43.75);
  });
  it("rejects overlapping dates, duplicate days, missing references and editing past blocks", () => {
    const s = programState();
    expect(() =>
      saveProgram(s, { ...block(), id: "other" }, "2026-10-19"),
    ).toThrow("overlap");
    expect(() =>
      saveProgram(s, { ...block(), startsOn: "2026-10-18" }, "2026-10-19"),
    ).toThrow("today or later");
    expect(() =>
      saveProgram(
        initialState(),
        { ...block(), days: [block().days[0], block().days[0]] },
        "2026-10-19",
      ),
    ).toThrow();
    const next = {
      ...s,
      programs: [
        {
          ...block(),
          days: [{ day: 2, routineId: "missing", rotation: [null] }],
        },
      ],
    };
    expect(
      validateReferences(
        next,
        EXERCISES.map((e) => e.id),
      ),
    ).toBe(false);
  });
});
describe("editable history and undo", () => {
  it("corrects sets while preserving identity, times, occurrence and both independent drafts", () => {
    const s = initialState(),
      w = { ...normal(), plannedSessionId: "upper-a@2026-10-20" };
    s.workouts = [w];
    s.draft = makeDraft(s, "upper-a");
    s.historyEdit = { workoutId: w.id, draft: editWorkoutDraft(w) };
    const d = editWorkoutDraft(w);
    d.exercises[0].sets[0].weight = 65;
    const next = saveWorkoutEdit(s, w.id, d, now);
    expect(next.workouts[0]).toMatchObject({
      id: w.id,
      startedAt: w.startedAt,
      completedAt: w.completedAt,
      plannedSessionId: w.plannedSessionId,
    });
    expect(next.workouts[0].exercises[0].sets[0]).toMatchObject({
      weight: 65,
      done: true,
    });
    expect(next.draft).toEqual(s.draft);
    expect(next.historyEdit).toBeNull();
    expect(s.workouts[0].exercises[0].sets[0].weight).toBe(60);
  });
  it("corrects dates and unknown duration without inventing or relinking a calendar occurrence", () => {
    const s = initialState(),
      w = normal();
    s.workouts = [w];
    const d = editWorkoutDraft(w);
    d.performedOn = "2026-10-19";
    d.durationMinutes = null;
    const next = saveWorkoutEdit(s, w.id, d, now);
    expect(localDate(next.workouts[0].startedAt)).toBe("2026-10-19");
    expect(next.workouts[0]).toMatchObject({
      duration: 0,
      durationRecorded: false,
    });
    d.performedOn = "2099-01-01";
    expect(() => saveWorkoutEdit(s, w.id, d, now)).toThrow();
  });
  it("restores exact deleted sessions across state serialization with no duplicates", () => {
    const s = initialState(),
      w = normal();
    s.workouts = [w];
    const deleted = stateSchema.parse(trashWorkout(s, w.id, now));
    expect(deleted.workouts).toHaveLength(0);
    const restored = restoreWorkout(deleted, w.id);
    expect(restored.workouts).toEqual([w]);
    expect(restored.deletedWorkouts).toEqual([]);
    expect(() => restoreWorkout(restored, w.id)).toThrow();
  });
  it("keeps only the 20 most recently deleted sessions", () => {
    let s = initialState();
    s.workouts = Array.from({ length: 22 }, () => normal());
    const ids = s.workouts.map((w) => w.id);
    for (const id of ids) s = trashWorkout(s, id);
    expect(s.deletedWorkouts).toHaveLength(20);
    expect(s.deletedWorkouts![0].workout.id).toBe(ids.at(-1));
  });
});
describe("private share cards and measurements", () => {
  const options: CardOptions = {
    mode: "session",
    exerciseId: "bench",
    showTitle: false,
    showDate: false,
    showDuration: false,
    showExercises: false,
    showWeights: false,
  };
  it("exports selected fields rather than account information or private notes", () => {
    const s = initialState(),
      w = normal();
    w.name = "Private title";
    w.notes = "Private session note";
    w.exercises[0].notes = "Private exercise note";
    const content = JSON.stringify(
      workoutCardContent(w, s, EXERCISES, options),
    );
    expect(content).not.toContain("Private");
    expect(content).not.toContain("60 kg");
    expect(content).not.toContain("2026");
    expect(content).not.toContain("Bench Press");
  });
  it("labels a lift as a PR only when actual performance exceeds prior logs", () => {
    const s = initialState(),
      w = normal(),
      prior = {
        ...normal(),
        startedAt: new Date(2026, 9, 19, 12).toISOString(),
      };
    prior.exercises[0].sets.forEach((row) => (row.weight = 55));
    s.workouts = [prior, w];
    expect(
      workoutCardContent(w, s, EXERCISES, {
        ...options,
        mode: "lift",
        showWeights: true,
      }).eyebrow,
    ).toBe("PERSONAL RECORD");
    expect(
      workoutCardContent({ ...w, sample: true }, s, EXERCISES, {
        ...options,
        mode: "lift",
      }).eyebrow,
    ).toBe("SAMPLE WORKOUT");
  });
  it("converts inches reversibly while storing centimetres and validates measurements", () => {
    expect(toCm(30, "in")).toBe(76.2);
    expect(toLengthDisplay(76.2, "in")).toBe(30);
    const s = initialState();
    s.bodyMetrics = [
      { id: uid(), date: "2026-10-20", metric: "Waist", value: 76.2, note: "" },
    ];
    expect(stateSchema.parse(s).bodyMetrics?.[0].value).toBe(76.2);
  });
});
describe("rest alert clock", () => {
  it("fires once for a recent expiry and ignores paused/unset or stale timers", () => {
    expect(restAlertDue(1000, 1001, 0)).toBe(true);
    expect(restAlertDue(1000, 1001, 1000)).toBe(false);
    expect(restAlertDue(1000, 999, 0)).toBe(false);
    expect(restAlertDue(0, 1001, 0)).toBe(false);
    expect(restAlertDue(1000, 40000, 0)).toBe(false);
  });
});

describe("precise load scaling", () => {
  it("preserves the mass of pounds-based targets at 100% and scales in the chosen logging unit", () => {
    const kg = toKg(135, "lb");
    expect(scaleSuggestedLoad(kg, 100, "lb")).toBe(kg);
    expect(scaleSuggestedLoad(kg, 70, "lb")).toBeCloseTo(toKg(94.5, "lb"), 10);
    const s = initialState(),
      w = normal();
    w.exercises[0].sets.forEach((row) => {
      row.weight = kg;
      row.reps = 6;
    });
    s.workouts = [w];
    expect(makeDraft(s, s.routines[0].id).exercises[0].sets[0].weight).toBe(kg);
  });
});
