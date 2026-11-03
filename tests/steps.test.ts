import { describe, it, expect } from "vitest";
import { initialState } from "../src/lib/exercises";
import { stateSchema } from "../src/lib/model";
import {
  saveSteps,
  stepSummary,
  stepTrends,
  stepPeriodInsights,
  stepPeriodBounds,
  shiftStepPeriod,
} from "../src/lib/steps";
import { datePlus } from "../src/lib/programs";

describe("daily steps", () => {
  it("compares the same elapsed calendar week without including future or later comparison dates", () => {
    const state = {
      ...initialState(),
      dailySteps: [
        { date: "2026-10-19", steps: 10000 },
        { date: "2026-10-20", steps: 0 },
        { date: "2026-10-23", steps: 20000 },
        { date: "2026-10-12", steps: 5000 },
        { date: "2026-10-13", steps: 5000 },
        { date: "2026-10-16", steps: 5000 },
        { date: "2026-10-17", steps: 99999 },
        { date: "2026-10-25", steps: 200000 },
      ],
    };
    const result = stepPeriodInsights(
      state,
      "week",
      "2026-10-23",
      "2026-10-23",
    );
    expect(result).toMatchObject({
      start: "2026-10-18",
      end: "2026-10-23",
      eligibleDays: 6,
      total: 30000,
      loggedDays: 3,
      average: 10000,
      goalRate: 67,
      partial: true,
      canNext: false,
      previous: {
        start: "2026-10-11",
        end: "2026-10-16",
        total: 15000,
        loggedDays: 3,
      },
      change: 5000,
      changePercent: 100,
    });
    expect(result.buckets).toHaveLength(6);
    expect(result.buckets[2].value).toBe(0);
    expect(result.buckets[3].value).toBeNull();
  });
  it("uses full historical months and real month lengths, with safe month/year navigation", () => {
    const state = initialState();
    expect(
      stepPeriodInsights(state, "month", "2026-09-23", "2026-10-23"),
    ).toMatchObject({
      start: "2026-09-01",
      end: "2026-09-30",
      eligibleDays: 30,
      partial: false,
      previous: { start: "2026-08-01", end: "2026-08-31", eligibleDays: 31 },
      canNext: true,
    });
    expect(
      stepPeriodInsights(state, "month", "2024-02-29", "2024-03-10")
        .eligibleDays,
    ).toBe(29);
    expect(shiftStepPeriod("month", "2024-01-31", 1)).toBe("2024-02-29");
    expect(shiftStepPeriod("month", "2026-03-31", -1)).toBe("2026-02-28");
    expect(shiftStepPeriod("year", "2024-02-29", -1)).toBe("2023-02-28");
    expect(stepPeriodBounds("week", "2027-01-01")).toEqual({
      start: "2026-12-27",
      end: "2027-01-02",
    });
  });
  it("groups a leap year into monthly averages while weighting its overall average by logged days", () => {
    const state = {
      ...initialState(),
      dailySteps: [
        { date: "2024-01-01", steps: 1000 },
        { date: "2024-01-02", steps: 1000 },
        { date: "2024-02-29", steps: 10000 },
      ],
    };
    const result = stepPeriodInsights(
      state,
      "year",
      "2024-12-31",
      "2026-10-23",
    );
    expect(result).toMatchObject({
      eligibleDays: 366,
      total: 12000,
      average: 4000,
      loggedDays: 3,
      granularity: "month",
      longestStreak: 1,
    });
    expect(result.buckets).toHaveLength(12);
    expect(result.buckets[0]).toMatchObject({
      value: 1000,
      total: 2000,
      loggedDays: 2,
      eligibleDays: 31,
    });
    expect(result.buckets[1]).toMatchObject({
      value: 10000,
      total: 10000,
      loggedDays: 1,
      eligibleDays: 29,
    });
    expect(result.buckets[2].value).toBeNull();
    expect(result.buckets.reduce((sum, bucket) => sum + bucket.total, 0)).toBe(
      result.total,
    );
  });
  it("aligns year-to-date comparisons by calendar date across leap years", () => {
    const result = stepPeriodInsights(
      initialState(),
      "year",
      "2024-03-01",
      "2024-03-01",
    );
    expect(result).toMatchObject({
      end: "2024-03-01",
      eligibleDays: 61,
      previous: { start: "2023-01-01", end: "2023-03-01", eligibleDays: 60 },
      currentPeriod: true,
      canNext: false,
    });
    expect(result.buckets).toHaveLength(3);
  });
  it("clips weekly buckets to the chosen quarter and compares matching elapsed portions", () => {
    const result = stepPeriodInsights(
      initialState(),
      "quarter",
      "2026-10-23",
      "2026-10-23",
    );
    expect(result).toMatchObject({
      start: "2026-10-01",
      end: "2026-10-23",
      eligibleDays: 23,
      granularity: "week",
      previous: { start: "2026-07-01", end: "2026-07-23", eligibleDays: 23 },
    });
    expect(result.buckets[0]).toMatchObject({
      start: "2026-10-01",
      end: "2026-10-03",
      eligibleDays: 3,
    });
    expect(
      result.buckets.reduce((sum, bucket) => sum + bucket.eligibleDays, 0),
    ).toBe(23);
    expect(result.buckets.every((bucket) => bucket.value === null)).toBe(true);
  });
  it("retains rolling ranges and avoids invalid changes from an all-zero baseline", () => {
    const state = {
      ...initialState(),
      dailySteps: [
        { date: "2026-10-19", steps: 1000 },
        { date: "2026-10-20", steps: 1000 },
        { date: "2026-10-21", steps: 1000 },
        { date: "2026-10-12", steps: 0 },
        { date: "2026-10-13", steps: 0 },
        { date: "2026-10-14", steps: 0 },
      ],
    };
    const result = stepPeriodInsights(
      state,
      "week",
      "2026-10-23",
      "2026-10-23",
    );
    expect(result).toMatchObject({
      change: 1000,
      changePercent: null,
      previous: { average: 0, loggedDays: 3 },
    });
    for (const range of [7, 30, 90] as const) {
      const rolling = stepPeriodInsights(
        state,
        `last${range}`,
        "2026-10-23",
        "2026-10-23",
      );
      const legacy = stepTrends(state, range, "2026-10-23");
      expect(rolling.total).toBe(legacy.total);
      expect(rolling.average).toBe(legacy.average);
      expect(rolling.eligibleDays).toBe(range);
    }
  });
  it("supports older backups without fabricating step totals", () => {
    const state = stateSchema.parse(initialState());
    expect(state.dailySteps).toBeUndefined();
    expect(stepSummary(state, "2026-10-22")).toMatchObject({
      today: null,
      average: null,
      loggedDays: 0,
    });
  });
  it("replaces a day's total and preserves all training and preferences", () => {
    const state = initialState();
    const first = saveSteps(state, "2026-10-21", 9000, "2026-10-22");
    const result = saveSteps(first, "2026-10-21", 10500, "2026-10-22");
    expect(result.dailySteps).toEqual([{ date: "2026-10-21", steps: 10500 }]);
    expect({ ...result, dailySteps: undefined }).toEqual({
      ...state,
      dailySteps: undefined,
    });
    expect(state.dailySteps).toBeUndefined();
  });
  it("averages only logged days and includes explicit zero, using the current goal", () => {
    const state = {
      ...initialState(),
      dailySteps: [
        { date: "2026-10-22", steps: 0 },
        { date: "2026-10-21", steps: 10000 },
        { date: "2026-10-01", steps: 20000 },
      ],
    };
    expect(stepSummary(state, "2026-10-22")).toMatchObject({
      today: 0,
      total: 10000,
      average: 5000,
      loggedDays: 2,
      goalDays: 1,
    });
    state.settings = { ...state.settings, dailyStepGoal: 12000 };
    expect(stepSummary(state, "2026-10-22").goalDays).toBe(0);
  });
  it("uses consecutive calendar dates across daylight saving and year boundaries", () => {
    expect(
      stepSummary(initialState(), "2026-11-03").days.map((day) => day.date),
    ).toEqual([
      "2026-10-28",
      "2026-10-29",
      "2026-10-30",
      "2026-10-31",
      "2026-11-01",
      "2026-11-02",
      "2026-11-03",
    ]);
    expect(stepSummary(initialState(), "2027-01-02").days[0].date).toBe(
      "2026-12-27",
    );
  });
  it("rejects invalid dates, future entry, fractions, negative counts and duplicate dates", () => {
    const state = initialState();
    for (const [date, steps] of [
      ["2026-02-30", 4],
      ["2026-10-23", 4],
      ["2026-10-22", -1],
      ["2026-10-22", 1.2],
      ["2026-10-22", 200001],
      ["1999-12-31", 5],
    ] as const)
      expect(() => saveSteps(state, date, steps, "2026-10-22")).toThrow();
    expect(
      stateSchema.safeParse({
        ...state,
        dailySteps: [
          { date: "2026-10-22", steps: 0 },
          { date: "2026-10-22", steps: 4 },
        ],
      }).success,
    ).toBe(false);
    expect(
      stateSchema.safeParse({
        ...state,
        settings: { ...state.settings, dailyStepGoal: 0 },
      }).success,
    ).toBe(false);
    const saved = saveSteps(state, "2026-10-22", 200000, "2026-10-22");
    expect(stateSchema.parse(saved).dailySteps).toEqual(saved.dailySteps);
  });
  it("compares adjacent calendar periods without treating missing days as zero", () => {
    const state = {
      ...initialState(),
      dailySteps: [
        { date: "2026-10-22", steps: 10000 },
        { date: "2026-10-21", steps: 8000 },
        { date: "2026-10-20", steps: 0 },
        { date: "2026-10-15", steps: 2000 },
        { date: "2026-10-14", steps: 4000 },
        { date: "2026-10-13", steps: 6000 },
        { date: "2026-10-08", steps: 200000 },
      ],
    };
    const result = stepTrends(state, 7, "2026-10-22");
    expect(result).toMatchObject({
      loggedDays: 3,
      total: 18000,
      average: 6000,
      goalDays: 2,
      goalRate: 67,
      previous: { loggedDays: 3, total: 12000, average: 4000 },
      change: 2000,
      changePercent: 50,
      streak: 2,
      best: { date: "2026-10-22", steps: 10000 },
    });
    expect(result.days[0]).toEqual({ date: "2026-10-16", steps: null });
    expect(result.days[4].steps).toBe(0);
    expect(
      stepTrends(
        { ...state, dailySteps: state.dailySteps.slice(0, 2) },
        7,
        "2026-10-22",
      ).change,
    ).toBeNull();
  });
  it("handles empty periods, zero baselines and longer ranges without invalid percentages", () => {
    const state = initialState();
    expect(stepTrends(state, 30, "2026-10-22")).toMatchObject({
      average: null,
      total: 0,
      goalRate: null,
      best: null,
      change: null,
      streak: 0,
    });
    const rows = Array.from({ length: 14 }, (_, i) => ({
      date: datePlus("2026-10-22", -i),
      steps: i < 7 ? 8000 : 0,
    }));
    const logged = { ...state, dailySteps: rows };
    expect(stepTrends(logged, 7, "2026-10-22")).toMatchObject({
      change: 8000,
      changePercent: null,
      streak: 7,
    });
    for (const range of [30, 90] as const) {
      const result = stepTrends(logged, range, "2026-10-22");
      expect(result.days).toHaveLength(range);
      expect(result).toMatchObject({
        loggedDays: 14,
        total: 56000,
        average: 4000,
        goalRate: 50,
        change: null,
      });
      expect(result.previous.days.at(-1)?.date).toBe(
        datePlus("2026-10-22", -range),
      );
    }
  });
  it("keeps yesterday's streak when today is unlogged, breaks it for zero or a gap, and uses the current goal", () => {
    const state = {
      ...initialState(),
      dailySteps: [
        { date: "2027-01-01", steps: 9000 },
        { date: "2026-12-31", steps: 10000 },
        { date: "2026-12-29", steps: 10000 },
      ],
    };
    expect(stepTrends(state, 7, "2027-01-02").streak).toBe(2);
    expect(
      stepTrends(
        saveSteps(state, "2027-01-02", 0, "2027-01-02"),
        7,
        "2027-01-02",
      ).streak,
    ).toBe(0);
    expect(
      stepTrends(
        { ...state, settings: { ...state.settings, dailyStepGoal: 10000 } },
        7,
        "2027-01-02",
      ).streak,
    ).toBe(0);
    expect(
      stepTrends(state, 7, "2027-01-02").days.map((day) => day.date),
    ).toEqual([
      "2026-12-27",
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
    ]);
  });
});
