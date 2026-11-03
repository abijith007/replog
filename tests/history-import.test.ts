import { describe, it, expect } from "vitest";
import { initialState } from "../src/lib/exercises";
import {
  HISTORY_TEMPLATE,
  applyHistoryImport,
  importDate,
  parseHistory,
  previewHistory,
  type ImportOptions,
} from "../src/lib/history-import";
import { makeDraft } from "../src/lib/training";
import { stateSchema } from "../src/lib/model";
const options: ImportOptions = {
    weightUnit: "kg",
    distanceUnit: "km",
    dateOrder: "MDY",
  },
  now = new Date("2026-10-22T20:00:00Z");
const header =
  "title,start_time,end_time,description,exercise_title,superset_id,exercise_notes,set_index,set_type,weight_kg,reps,distance_km,duration_seconds,rpe";
const hevy = (weight = "60", reps = "8") =>
  `${header}\nPush,"5 Jan 2026, 18:00","5 Jan 2026, 19:00",Session note,Bench Press (Barbell),,Pause,0,normal,${weight},${reps},,,8\n`;
describe("history import parsing", () => {
  it("ignores the retired effort column in older CSV files", () => {
    const s = initialState();
    const p = parseHistory(
      hevy().replace(",,,8\n", ",,,not-used\n"),
      s,
      options,
      now,
    );
    const v = previewHistory(s, p, p.mappings);
    expect(v.errors).toEqual([]);
    expect(v.workouts[0].exercises[0].sets[0]).toMatchObject({
      rpe: null,
      weight: 60,
      reps: 8,
    });
  });
  it("reads the generic template with explicit units and completed set state", () => {
    const s = initialState(),
      p = parseHistory(HISTORY_TEMPLATE, s, options, now),
      preview = previewHistory(s, p, p.mappings);
    expect(preview.errors).toEqual([]);
    expect(preview.workouts).toHaveLength(1);
    expect(preview.workouts[0].exercises[0]).toMatchObject({
      exerciseId: "bench",
      sets: [{ weight: 60, reps: 8, done: true }],
    });
  });
  it("maps a Hevy barbell name without losing set types or notes", () => {
    const s = initialState(),
      p = parseHistory(hevy(), s, options, now),
      v = previewHistory(s, p, p.mappings);
    expect(p.format).toBe("Hevy");
    expect(v.errors).toEqual([]);
    expect(v.workouts[0].notes).toBe("Session note");
    expect(v.workouts[0].exercises[0]).toMatchObject({
      exerciseId: "bench",
      notes: "Pause",
      sets: [{ rpe: null, kind: "normal" }],
    });
    expect(v.workouts[0].duration).toBe(3600);
  });
  it("converts explicit Hevy pounds and miles independently of selected defaults", () => {
    const s = initialState(),
      p = parseHistory(
        hevy("132.277357308").replace("weight_kg", "weight_lbs"),
        s,
        options,
        now,
      );
    expect(p.rows[0].weight).toBeCloseTo(60);
    const cardio = `${header.replace("weight_kg", "weight_lbs").replace("distance_km", "distance_miles")}\nCardio,"5 Jan 2026, 18:00","5 Jan 2026, 19:00",,Outdoor Run,,,0,normal,,0,1,600,\n`;
    const q = parseHistory(cardio, s, options, now);
    expect(q.rows[0]).toMatchObject({
      tracking: "cardio",
      weight: 0,
      reps: 0,
      time: 600,
    });
    expect(q.rows[0].distance).toBeCloseTo(1.609344);
  });
  it("reads Strong semicolon exports, decimal commas, duration strings and quoted multiline notes", () => {
    const input =
      'Date;Workout Name;Exercise Name;Set Order;Weight;Weight Unit;Reps;RPE;Distance;Distance Unit;Seconds;Notes;Workout Notes;Workout Duration\n2026-01-05 18:00:00;Upper;Bench Press (Barbell);1;"60,5";kg;8;8;;;0;"Pause; brace\nThen press";"Good session";1h 15m\n';
    const s = initialState(),
      p = parseHistory(input, s, options, now),
      v = previewHistory(s, p, p.mappings);
    expect(p.format).toBe("Strong");
    expect(v.errors).toEqual([]);
    expect(v.workouts[0].duration).toBe(4500);
    expect(v.workouts[0].exercises[0].sets[0].weight).toBe(60.5);
    expect(v.workouts[0].exercises[0].notes).toContain("\n");
  });
  it("asks for unknown exercise classification and preserves it as a custom movement", () => {
    const s = initialState(),
      p = parseHistory(
        HISTORY_TEMPLATE.replace("Bench Press", "V Squat"),
        s,
        options,
        now,
      );
    expect(previewHistory(s, p, p.mappings).errors[0]).toContain(
      "muscle group",
    );
    const mappings = p.mappings.map((m) => ({
      ...m,
      muscle: "Quads" as const,
      equipment: "Machine" as const,
    }));
    const next = applyHistoryImport(s, p, mappings);
    expect(next.customExercises).toHaveLength(1);
    expect(next.customExercises[0].name).toBe("V Squat");
    expect(next.workouts[0].exercises[0].exerciseId).toBe(
      next.customExercises[0].id,
    );
    expect(stateSchema.safeParse(next).success).toBe(true);
  });
  it("requires matching tracking types and prevents merging two distinct imported movements", () => {
    const s = initialState(),
      p = parseHistory(hevy(), s, options, now);
    const mismatched = p.mappings.map((m) => ({
      ...m,
      exerciseId: "treadmill",
    }));
    expect(previewHistory(s, p, mismatched).errors[0]).toContain("tracking");
    const twice =
      hevy().trim() +
      "\n" +
      hevy().split("\n")[1].replace("Bench Press (Barbell)", "Other Press") +
      "\n";
    const q = parseHistory(twice, s, options, now);
    expect(
      previewHistory(
        s,
        q,
        q.mappings.map((m) => ({ ...m, exerciseId: "bench" })),
      ).errors[0],
    ).toContain("multiple exercise names");
  });
  it("keeps sessions atomic when any row or set is invalid", () => {
    const s = initialState(),
      input = hevy().trim() + "\n" + hevy("-1").split("\n")[1] + "\n",
      p = parseHistory(input, s, options, now);
    expect(p.errors[0]).toContain("Weight");
    expect(() => applyHistoryImport(s, p, p.mappings)).toThrow();
    expect(s.workouts).toHaveLength(0);
  });
  it("rejects unsupported combined tracking, impossible dates, future dates and malformed CSV", () => {
    const s = initialState();
    expect(
      parseHistory(hevy().replace(",,8\n", ",30,8\n"), s, options, now)
        .errors[0],
    ).toContain("combines reps");
    expect(() => importDate("2026-02-30 18:00:00", "MDY")).toThrow();
    expect(
      parseHistory(hevy().replaceAll("2026", "2099"), s, options, now)
        .errors[0],
    ).toContain("future");
    expect(() =>
      parseHistory('start_time,exercise\n"2026-01-05,Bench', s, options, now),
    ).toThrow("closing quote");
  });
  it("handles slash date order explicitly and rejects invalid time components", () => {
    expect(new Date(importDate("05/01/2026 6:00 PM", "DMY")).getMonth()).toBe(
      0,
    );
    expect(new Date(importDate("05/01/2026 6:00 PM", "MDY")).getMonth()).toBe(
      4,
    );
    expect(() => importDate("2026-01-05 25:00:00", "MDY")).toThrow();
    expect(() => importDate("5/1/2026 13:00 PM", "MDY")).toThrow();
  });
  it("uses the chosen fallback unit only for unlabelled weights", () => {
    const s = initialState(),
      p = parseHistory(
        HISTORY_TEMPLATE.replace(",weight_unit", "").replace(",kg", ""),
        s,
        { ...options, weightUnit: "lb" },
        now,
      );
    expect(p.rows[0].weight).toBeCloseTo(27.2155);
    expect(p.warnings.some((w) => w.includes("not explicit"))).toBe(true);
  });
  it("rejects duplicate set numbers, oversize sets and unsupported headers", () => {
    const s = initialState(),
      row = hevy().split("\n")[1],
      p = parseHistory(`${header}\n${row}\n${row}`, s, options, now);
    expect(previewHistory(s, p, p.mappings).errors[0]).toContain(
      "duplicate set numbers",
    );
    const q = parseHistory(
      `${header}\n` +
        Array.from({ length: 21 }, (_, i) =>
          row.replace(",0,normal", `,${i},normal`),
        ).join("\n"),
      s,
      options,
      now,
    );
    expect(previewHistory(s, q, q.mappings).errors[0]).toContain("at most 20");
    expect(() => parseHistory("foo,bar\n1,2", s, options, now)).toThrow(
      "Missing exercise",
    );
  });
});
describe("history import application and duplicate safety", () => {
  it("adds sessions without modifying routines, schedule, goals or an active draft", () => {
    const s = initialState();
    s.draft = makeDraft(s, s.routines[0].id);
    const p = parseHistory(hevy(), s, options, now),
      next = applyHistoryImport(s, p, p.mappings);
    expect(next.routines).toEqual(s.routines);
    expect(next.planning).toEqual(s.planning);
    expect(next.draft).toEqual(s.draft);
    expect(next.workouts[0].routineId).toBeNull();
    expect(next.workouts[0].plannedSessionId).toBeUndefined();
  });
  it("skips matching history even when notes or workout title differ, but retains distinct sets", () => {
    const s = initialState(),
      p = parseHistory(hevy(), s, options, now),
      next = applyHistoryImport(s, p, p.mappings),
      q = parseHistory(
        hevy()
          .replace("Session note", "Another note")
          .replace("Push,", "Renamed,"),
        next,
        options,
        now,
      ),
      v = previewHistory(next, q, q.mappings);
    expect(v.duplicates).toHaveLength(1);
    expect(v.workouts).toHaveLength(0);
    expect(() => applyHistoryImport(next, q, q.mappings)).toThrow(
      "No new workouts",
    );
    const changed = parseHistory(hevy("62.5"), next, options, now);
    expect(
      previewHistory(next, changed, changed.mappings).duplicates,
    ).toHaveLength(0);
  });
  it("detects duplicates within one file and across repeated imports of new custom exercises", () => {
    const s = initialState(),
      text = HISTORY_TEMPLATE.replace("Bench Press", "V Squat"),
      p = parseHistory(text, s, options, now),
      m = p.mappings.map((x) => ({ ...x, muscle: "Quads" as const })),
      next = applyHistoryImport(s, p, m),
      again = parseHistory(text, next, options, now);
    expect(previewHistory(next, again, again.mappings).duplicates).toHaveLength(
      1,
    );
    const duplicate = `${header}\n${hevy().split("\n")[1]}\n${hevy().split("\n")[1].replace("Push,", "Push copy,")}\n`,
      q = parseHistory(duplicate, s, options, now);
    expect(previewHistory(s, q, q.mappings).duplicates).toHaveLength(1);
  });
  it("rejects unknown units and never invents a duration when it was not exported", () => {
    const s = initialState(),
      p = parseHistory(
        HISTORY_TEMPLATE.replace(",kg,", ",stone,"),
        s,
        options,
        now,
      );
    expect(p.errors[0]).toContain("Unknown weight unit");
    const q = parseHistory(
      "start_time,exercise,weight,reps\n2026-01-05 18:00:00,Bench Press,60,8",
      s,
      options,
      now,
    );
    expect(previewHistory(s, q, q.mappings).workouts[0]).toMatchObject({
      duration: 0,
      durationRecorded: false,
    });
  });
});
