import { dailyStepsSchema, type AppState } from "./model";
import { localDate, weekStart } from "./training";
import { datePlus } from "./programs";

export function saveSteps(
  state: AppState,
  date: string,
  steps: number,
  today = localDate(),
): AppState {
  const entry = dailyStepsSchema.parse({ date, steps });
  if (date > today) throw new Error("Choose today or an earlier date.");
  const rows = state.dailySteps ?? [];
  if (!rows.some((row) => row.date === date) && rows.length >= 20000)
    throw new Error(
      "Step history is full. Export a backup before removing older entries.",
    );
  return {
    ...state,
    dailySteps: [...rows.filter((row) => row.date !== date), entry].sort(
      (a, b) => a.date.localeCompare(b.date),
    ),
  };
}

export function stepSummary(state: AppState, today = localDate()) {
  const goal = state.settings.dailyStepGoal ?? 8000;
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = datePlus(today, i - 6);
    return {
      date,
      steps: state.dailySteps?.find((row) => row.date === date)?.steps ?? null,
    };
  });
  const logged = days.filter((day) => day.steps !== null);
  const total = logged.reduce((sum, day) => sum + day.steps!, 0);
  return {
    goal,
    days,
    today: days[6].steps,
    total,
    loggedDays: logged.length,
    average: logged.length ? Math.round(total / logged.length) : null,
    goalDays: logged.filter((day) => day.steps! >= goal).length,
  };
}

export function stepTrends(
  state: AppState,
  range: 7 | 30 | 90 = 7,
  today = localDate(),
) {
  const goal = state.settings.dailyStepGoal ?? 8000;
  const byDate = new Map(state.dailySteps?.map((row) => [row.date, row.steps]));
  const period = (offset: number) => {
    const days = Array.from({ length: range }, (_, i) => {
      const date = datePlus(today, i - range + 1 + offset);
      return { date, steps: byDate.get(date) ?? null };
    });
    const logged = days.filter(
      (day): day is { date: string; steps: number } => day.steps !== null,
    );
    const total = logged.reduce((sum, day) => sum + day.steps, 0);
    const goalDays = logged.filter((day) => day.steps >= goal).length;
    return {
      days,
      loggedDays: logged.length,
      total,
      average: logged.length ? total / logged.length : null,
      goalDays,
      goalRate: logged.length
        ? Math.round((goalDays / logged.length) * 100)
        : null,
      best: logged.reduce<(typeof logged)[number] | null>(
        (best, day) => (!best || day.steps >= best.steps ? day : best),
        null,
      ),
    };
  };
  const current = period(0),
    previous = period(-range);
  const comparable = current.loggedDays >= 3 && previous.loggedDays >= 3;
  const change = comparable ? current.average! - previous.average! : null;
  const changePercent =
    comparable && previous.average! > 0
      ? (change! / previous.average!) * 100
      : null;
  let streak = 0;
  let date = byDate.has(today) ? today : datePlus(today, -1);
  while ((byDate.get(date) ?? -1) >= goal) {
    streak++;
    date = datePlus(date, -1);
  }
  return { ...current, range, goal, previous, change, changePercent, streak };
}

export type StepInsightPeriod =
  "week" | "month" | "quarter" | "year" | "last7" | "last30" | "last90";
const asDate = (date: string) => new Date(date + "T12:00:00");
const monthDate = (year: number, month: number, day = 1) =>
  localDate(new Date(year, month, day, 12));
function shiftMonths(date: string, months: number) {
  const original = asDate(date);
  const target = new Date(
    original.getFullYear(),
    original.getMonth() + months,
    1,
    12,
  );
  const lastDay = new Date(
    target.getFullYear(),
    target.getMonth() + 1,
    0,
    12,
  ).getDate();
  return monthDate(
    target.getFullYear(),
    target.getMonth(),
    Math.min(original.getDate(), lastDay),
  );
}
export function shiftStepPeriod(
  period: StepInsightPeriod,
  anchor: string,
  direction: -1 | 1,
) {
  if (period === "week") return datePlus(anchor, direction * 7);
  if (period.startsWith("last"))
    return datePlus(anchor, direction * Number(period.slice(4)));
  return shiftMonths(
    anchor,
    direction * (period === "month" ? 1 : period === "quarter" ? 3 : 12),
  );
}
export function stepPeriodBounds(period: StepInsightPeriod, anchor: string) {
  const date = asDate(anchor),
    year = date.getFullYear(),
    month = date.getMonth();
  if (period.startsWith("last"))
    return {
      start: datePlus(anchor, 1 - Number(period.slice(4))),
      end: anchor,
    };
  if (period === "week") {
    const start = localDate(weekStart(date));
    return { start, end: datePlus(start, 6) };
  }
  const firstMonth =
    period === "year"
      ? 0
      : period === "quarter"
        ? Math.floor(month / 3) * 3
        : month;
  return {
    start: monthDate(year, firstMonth),
    end: monthDate(
      year,
      firstMonth + (period === "year" ? 12 : period === "quarter" ? 3 : 1),
      0,
    ),
  };
}
const dateLabel = (date: string) =>
  asDate(date).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
function summarizePeriod(state: AppState, start: string, end: string) {
  const goal = state.settings.dailyStepGoal ?? 8000;
  const byDate = new Map(
    state.dailySteps?.map((entry) => [entry.date, entry.steps]),
  );
  const days: { date: string; steps: number | null }[] = [];
  for (let date = start; date <= end; date = datePlus(date, 1))
    days.push({ date, steps: byDate.get(date) ?? null });
  const logged = days.filter(
    (day): day is { date: string; steps: number } => day.steps !== null,
  );
  const total = logged.reduce((sum, day) => sum + day.steps, 0);
  const goalDays = logged.filter((day) => day.steps >= goal).length;
  let run = 0,
    longestStreak = 0;
  for (const day of days) {
    run = day.steps !== null && day.steps >= goal ? run + 1 : 0;
    longestStreak = Math.max(longestStreak, run);
  }
  return {
    start,
    end,
    days,
    total,
    loggedDays: logged.length,
    eligibleDays: days.length,
    average: logged.length ? total / logged.length : null,
    goalDays,
    goalRate: logged.length
      ? Math.round((goalDays / logged.length) * 100)
      : null,
    best: logged.reduce<(typeof logged)[number] | null>(
      (best, day) => (!best || day.steps >= best.steps ? day : best),
      null,
    ),
    longestStreak,
  };
}

export function stepPeriodInsights(
  state: AppState,
  period: StepInsightPeriod = "week",
  anchor = localDate(),
  today = localDate(),
) {
  const safeAnchor =
    anchor < "2000-01-01" ? "2000-01-01" : anchor > today ? today : anchor;
  const bounds = stepPeriodBounds(period, safeAnchor);
  const end = bounds.end > today ? today : bounds.end;
  const start = bounds.start < "2000-01-01" ? "2000-01-01" : bounds.start;
  const previousBounds = stepPeriodBounds(
    period,
    shiftStepPeriod(period, safeAnchor, -1),
  );
  const partial = end < bounds.end;
  const previousEnd = partial
    ? shiftStepPeriod(period, end, -1)
    : previousBounds.end;
  const current = summarizePeriod(state, start, end);
  const previous = summarizePeriod(state, previousBounds.start, previousEnd);
  const comparable = current.loggedDays >= 3 && previous.loggedDays >= 3;
  const change = comparable ? current.average! - previous.average! : null;
  const changePercent =
    comparable && previous.average! > 0
      ? (change! / previous.average!) * 100
      : null;
  const granularity =
    period === "year" ? "month" : period === "quarter" ? "week" : "day";
  const grouped = new Map<string, typeof current.days>();
  for (const day of current.days) {
    const key =
      granularity === "month"
        ? day.date.slice(0, 7)
        : granularity === "week"
          ? stepPeriodBounds("week", day.date).start
          : day.date;
    grouped.set(key, [...(grouped.get(key) ?? []), day]);
  }
  const buckets = [...grouped].map(([key, days]) => {
    const logged = days.filter((day) => day.steps !== null);
    const total = logged.reduce((sum, day) => sum + day.steps!, 0);
    return {
      key,
      start: days[0].date,
      end: days.at(-1)!.date,
      total,
      value: logged.length ? total / logged.length : null,
      loggedDays: logged.length,
      eligibleDays: days.length,
      label:
        granularity === "month"
          ? asDate(days[0].date).toLocaleDateString("en-US", {
              month: "long",
              year: "numeric",
            })
          : granularity === "week"
            ? `${dateLabel(days[0].date)} – ${dateLabel(days.at(-1)!.date)}`
            : dateLabel(days[0].date),
    };
  });
  const date = asDate(safeAnchor);
  const label =
    period === "month"
      ? date.toLocaleDateString("en-US", { month: "long", year: "numeric" })
      : period === "year"
        ? String(date.getFullYear())
        : period === "quarter"
          ? `Q${Math.floor(date.getMonth() / 3) + 1} ${date.getFullYear()}`
          : period === "week"
            ? `Week of ${dateLabel(bounds.start)}`
            : bounds.end === today
              ? `Last ${period.slice(4)} days`
              : `${dateLabel(bounds.start)} – ${dateLabel(bounds.end)}`;
  const currentBounds = stepPeriodBounds(period, today);
  return {
    ...current,
    period,
    bounds,
    label,
    partial,
    previous,
    change,
    changePercent,
    buckets,
    granularity,
    goal: state.settings.dailyStepGoal ?? 8000,
    comparisonLabel: `${dateLabel(previous.start)} – ${dateLabel(previous.end)}`,
    currentPeriod:
      bounds.start === currentBounds.start && bounds.end === currentBounds.end,
    canPrevious:
      stepPeriodBounds(period, shiftStepPeriod(period, safeAnchor, -1)).end >=
      "2000-01-01",
    canNext: !period.startsWith("last")
      ? stepPeriodBounds(period, shiftStepPeriod(period, safeAnchor, 1))
          .start <= today
      : shiftStepPeriod(period, safeAnchor, 1) <= today,
  };
}
