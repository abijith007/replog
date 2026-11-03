import { it, expect } from "vitest";
import { initialState } from "../src/lib/exercises";
import {
  assignDay,
  buildPlan,
  changeSession,
  removeSession,
  resetSession,
  sessionId,
} from "../src/lib/planning";
import { stateSchema } from "../src/lib/model";
import { makeDraft } from "../src/lib/training";
const now = new Date(2026, 9, 24, 12),
  date = "2026-10-24";
function setup() {
  const s = initialState();
  s.routines[0].name = "Push";
  s.routines[0].days = [0];
  s.routines[1].name = "Pull";
  s.routines[1].days = [2];
  s.routines[2].days = [3];
  s.routines[3].days = [5];
  s.planning = {
    startsOn: date,
    restDays: [1, 4],
    carryForward: true,
    exceptions: [],
  };
  return s;
}
const find = (s: ReturnType<typeof setup>, id: string) =>
  buildPlan(s, undefined, now).sessions.find((x) => x.id === id)!;
it("removes a repeating occurrence without regenerating it after serialization and can restore it", () => {
  const s = setup(),
    id = sessionId(s.routines[0].id, "2026-10-25");
  const next = removeSession(s, find(s, id), now);
  const saved = stateSchema.parse(JSON.parse(JSON.stringify(next)));
  expect(find(saved, id)).toMatchObject({
    status: "skipped",
    date: null,
    removed: true,
  });
  expect(saved.routines).toEqual(s.routines);
  expect(find(resetSession(saved, id), id)).toMatchObject({
    status: "planned",
    date: "2026-10-25",
  });
});
it("preserves the moved date when a skipped occurrence is removed and then restored", () => {
  const s = setup(),
    id = sessionId(s.routines[0].id, "2026-10-25");
  const moved = changeSession(s, find(s, id), "2026-10-29"),
    skipped = changeSession(moved, find(moved, id), null);
  const removed = removeSession(skipped, find(skipped, id), now);
  expect(find(removed, id).removed).toBe(true);
  expect(find(resetSession(removed, id), id)).toMatchObject({
    date: "2026-10-29",
    explicit: true,
  });
});
it("replaces unstarted and skipped sessions with Push while keeping completed history and drafts", () => {
  let s = setup();
  s = assignDay(s, date, s.routines[1].id, false, now);
  s = changeSession(s, find(s, sessionId(s.routines[1].id, date)), null);
  const draft = makeDraft(s, s.routines[3].id);
  s.workouts = [
    {
      ...draft,
      id: crypto.randomUUID(),
      startedAt: new Date(2026, 9, 24, 8).toISOString(),
      completedAt: new Date(2026, 9, 24, 9).toISOString(),
      duration: 3600,
      entryMode: "manual",
      exercises: draft.exercises.map((e) => ({
        ...e,
        sets: e.sets.map((r) => ({ ...r, done: true, weight: 30, reps: 8 })),
      })),
    },
  ];
  s.manualDraft = {
    ...draft,
    performedOn: date,
    finishedAt: "09:00",
    durationMinutes: 60,
  };
  const next = assignDay(s, date, s.routines[0].id, true, now);
  expect(
    buildPlan(next, date, now)
      .sessions.filter((x) => x.date === date && x.status === "planned")
      .map((x) => x.routine.name),
  ).toEqual(["Push"]);
  expect(find(next, sessionId(s.routines[1].id, date)).removed).toBe(true);
  expect(next.workouts).toEqual(s.workouts);
  expect(next.manualDraft).toEqual(s.manualDraft);
  expect(next.routines).toEqual(s.routines);
  expect(stateSchema.safeParse(next).success).toBe(true);
});
it("adding another session preserves an existing explicit plan, while replacement removes it", () => {
  const s = setup(),
    a = assignDay(s, date, s.routines[0].id, false, now);
  const b = assignDay(a, date, s.routines[1].id, false, now);
  expect(
    buildPlan(b, date, now).sessions.filter(
      (x) => x.date === date && x.status === "planned",
    ),
  ).toHaveLength(2);
  const c = assignDay(b, date, s.routines[2].id, true, now);
  expect(
    buildPlan(c, date, now)
      .sessions.filter((x) => x.date === date && x.status === "planned")
      .map((x) => x.routineId),
  ).toEqual([s.routines[2].id]);
});
it("protects active workouts and validates the selected date and routine", () => {
  const s = setup(),
    assigned = assignDay(s, date, s.routines[0].id, false, now),
    id = sessionId(s.routines[0].id, date);
  assigned.draft = {
    ...makeDraft(assigned, s.routines[0].id),
    startedAt: now.toISOString(),
    plannedSessionId: id,
  };
  expect(removeSession(assigned, find(assigned, id), now)).toBe(assigned);
  expect(() => assignDay(assigned, date, s.routines[1].id, true, now)).toThrow(
    /in progress/,
  );
  expect(() => assignDay(s, "2026-10-23", s.routines[0].id, true, now)).toThrow(
    /today/,
  );
  expect(() => assignDay(s, date, "missing", true, now)).toThrow(/routine/);
});
