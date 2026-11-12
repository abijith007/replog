import { visitSection, workoutControl } from "./app-navigation";
import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { initialState } from "../../src/lib/exercises";
import { localDate, makeDraft } from "../../src/lib/training";
import { normalizeUnits } from "../../src/lib/units";
import type { AppState } from "../../src/lib/model";
const origin = "http://127.0.0.1:3109";
test.use({
  browserName: process.env.MOBILE_ENGINE === "webkit" ? "webkit" : "chromium",
});
const relativeDate = (offset: number) => {
  const day = new Date();
  day.setDate(day.getDate() + offset);
  return localDate(day);
};
async function state(page: Page): Promise<AppState> {
  return (await (await page.request.get("/api/state")).json()).state;
}
async function seed(page: Page, live = false) {
  const r = await page.request.post("/api/auth/signup", {
    headers: { origin },
    data: {
      email: `manual-${randomUUID()}@forma.test`,
      password: "Manual-workout-test-2026",
      name: "Manual Athlete",
    },
  });
  expect(r.ok()).toBe(true);
  const current = await (await page.request.get("/api/state")).json();
  const s = normalizeUnits(initialState());
  s.planning = {
    restDays: [1, 4],
    carryForward: true,
    startsOn: relativeDate(-7),
    exceptions: [],
  };
  s.routines[0].name = "Push";
  s.routines[0].exercises = s.routines[0].exercises.slice(0, 1);
  if (live) {
    s.draft = makeDraft(s, "lower-a");
    s.draft.notes = "Keep my live workout";
    s.draft.exercises[0].sets[0] = {
      ...s.draft.exercises[0].sets[0],
      weight: 75,
      reps: 6,
      done: true,
    };
    s.draft.restEndsAt = Date.now() + 120000;
  }
  const put = await page.request.put("/api/state", {
    headers: { origin },
    data: { state: s, version: current.version },
  });
  expect(put.ok()).toBe(true);
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Open settings" }),
  ).toBeVisible();
  return s;
}
async function saved(page: Page) {
  await expect(page.locator(".sync-status")).toContainText("Synced");
}
const saveButton = (page: Page) =>
  page
    .locator(".workout-sticky-header")
    .getByRole("button", { name: "Save workout", exact: true });

test("manual workout entry survives reload and saves actual sets without disturbing a live draft", async ({
  page,
}) => {
  const before = await seed(page, true);
  await visitSection(page, "History");
  await page
    .getByRole("button", { name: /^Log (?:completed )?workout$/ })
    .click();
  await expect(page.locator(".manual-entry-mode")).toBeVisible();
  await expect(
    page.getByLabel("Workout weight unit", { exact: true }),
  ).toHaveCount(1);
  for (const width of [320, 390, 468, 760, 768, 936, 1024, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    const duration = page.getByLabel("Workout duration in minutes", {
      exact: true,
    });
    const routine = page.getByLabel("Routine for completed workout", {
      exact: true,
    });
    await routine.scrollIntoViewIfNeeded();
    const first = (await duration.boundingBox())!;
    const second = (await routine.boundingBox())!;
    expect(Math.abs(first.y - second.y)).toBeLessThan(2);
    expect(first.x + first.width).toBeLessThanOrEqual(second.x);
    expect(second.x + second.width).toBeLessThanOrEqual(width);
    const date = (await page
      .getByLabel("Date finished", { exact: true })
      .boundingBox())!;
    const time = (await page
      .getByLabel("Finish time", { exact: true })
      .boundingBox())!;
    if (width <= 480) {
      expect(date.width).toBeGreaterThanOrEqual(150);
      expect(time.width).toBeGreaterThanOrEqual(150);
      expect(date.y + date.height).toBeLessThanOrEqual(time.y);
    }
    await page.screenshot({
      path: `artifacts/workout-detail/${process.env.MOBILE_ENGINE ?? "chromium"}-${width}-manual-fields.png`,
    });
    const header = page.locator(".workout-sticky-header");
    const title = header.getByLabel("Workout name", { exact: true });
    const headerBox = (await header.boundingBox())!;
    const titleBox = (await title.boundingBox())!;
    expect(
      Math.abs(titleBox.x - headerBox.x),
      `title at ${width}px`,
    ).toBeLessThan(2);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".rest-timer")).toHaveCount(0);
  await expect(page.getByRole("progressbar")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /^Complete .* set/ }),
  ).toHaveCount(0);
  await page
    .getByLabel("Date finished", { exact: true })
    .fill(relativeDate(-1));
  await page.getByLabel("Finish time", { exact: true }).fill("18:30");
  await page
    .getByLabel("Workout duration in minutes", { exact: true })
    .fill("45");
  await page
    .getByLabel("Routine for completed workout", { exact: true })
    .selectOption("upper-a");
  await page
    .getByLabel("Workout weight unit", { exact: true })
    .selectOption("lb");
  await page
    .getByRole("spinbutton", { name: "Bench Press set 1 weight", exact: true })
    .fill("135");
  await page
    .getByRole("spinbutton", { name: "Bench Press set 1 reps", exact: true })
    .fill("8");
  await page
    .getByRole("button", { name: "Remove Bench Press set 3", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Remove Bench Press set 2", exact: true })
    .click();
  await workoutControl(page, "Save & close");
  await saved(page);
  expect((await state(page)).draft).toEqual(before.draft);
  expect((await state(page)).workouts).toHaveLength(0);
  await page.reload();
  await page
    .getByRole("button", { name: "Continue entry", exact: true })
    .click();
  const completedExercise = page.getByRole("button", {
    name: "Bench Press",
    exact: true,
  });
  if ((await completedExercise.getAttribute("aria-expanded")) === "false")
    await completedExercise.click();
  await expect(page.getByLabel("Date finished", { exact: true })).toHaveValue(
    relativeDate(-1),
  );
  await expect(
    page.getByRole("spinbutton", {
      name: "Bench Press set 1 weight",
      exact: true,
    }),
  ).toHaveValue("135");
  await expect(
    page.getByLabel("Workout duration in minutes", { exact: true }),
  ).toHaveValue("45");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.screenshot({
    path: join(tmpdir(), "forma-log-completed-mobile.png"),
    fullPage: true,
  });
  await saveButton(page).click();
  await expect(page.getByRole("dialog")).toContainText("Workout saved");
  await saved(page);
  const after = await state(page),
    w = after.workouts[0];
  expect(after.manualDraft).toBeNull();
  expect(after.draft).toEqual(before.draft);
  expect(after.routines).toEqual(before.routines);
  expect(w.entryMode).toBe("manual");
  expect(w.duration).toBe(2700);
  expect(w.durationRecorded).toBe(true);
  expect(localDate(w.startedAt)).toBe(relativeDate(-1));
  expect(w.exercises[0].sets).toHaveLength(1);
  expect(w.exercises[0].sets[0]).toMatchObject({ done: true, reps: 8 });
  expect(w.exercises[0].sets[0].weight).toBeCloseTo(135 / 2.2046226218, 9);
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await expect(page.locator(".history-item").first()).toContainText(
    "Logged later",
  );
  await page.reload();
  await visitSection(page, "History");
  await expect(page.locator(".history-item")).toHaveCount(1);
});

test("small phone offers both modes, validates dates and reps, and supports unknown duration", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await seed(page);
  await visitSection(page, "Routines");
  await expect(
    page.getByRole("button", { name: "Start empty workout", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: /^Log (?:completed )?workout$/ })
    .click();
  await page
    .getByRole("button", { name: "Choose an exercise", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^Bench Press/ })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Add 1 exercise", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Swap Bench Press", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^Chest Press/ })
    .click();
  await expect(
    page.getByRole("heading", { name: "Bench Press", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Chest Press", exact: true }),
  ).toBeVisible();
  await page.getByLabel("Date finished", { exact: true }).fill(relativeDate(1));
  await saveButton(page).click();
  expect((await state(page)).workouts).toHaveLength(0);
  await page
    .getByLabel("Date finished", { exact: true })
    .fill(relativeDate(-1));
  await page.getByLabel("Finish time", { exact: true }).fill("18:00");
  const reps = page.getByRole("spinbutton", {
    name: "Chest Press set 1 reps",
    exact: true,
  });
  await reps.fill("");
  await saveButton(page).click();
  expect((await state(page)).workouts).toHaveLength(0);
  await reps.fill("8");
  for (const set of [2, 3])
    await page
      .getByLabel(`Choose Chest Press set ${set} reps`, { exact: true })
      .selectOption("8");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await saveButton(page).click();
  await expect(page.getByRole("dialog")).toContainText("Workout saved");
  await saved(page);
  const w = (await state(page)).workouts[0];
  expect(w.durationRecorded).toBe(false);
  expect(w.duration).toBe(0);
  expect(w.exercises[0].sets.every((s) => s.done)).toBe(true);
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await expect(page.locator(".history-item").first()).toContainText(
    "Time unlogged",
  );
});

test("history calendar opens a manual entry on the chosen day and discard keeps a live draft", async ({
  page,
}) => {
  const before = await seed(page, true);
  await visitSection(page, "History");
  const day = new Date();
  day.setDate(day.getDate() - 1);
  await page.locator(".history-calendar > summary").click();
  await page
    .getByLabel("Calendar month", { exact: true })
    .fill(localDate(day).slice(0, 7));
  await page
    .locator(".calendar-grid")
    .getByRole("button", { name: String(day.getDate()), exact: true })
    .click();
  await expect(page.getByLabel("Date finished", { exact: true })).toHaveValue(
    localDate(day),
  );
  await workoutControl(page, "Discard workout entry");
  await expect(page.getByRole("dialog")).toContainText(
    "Discard this workout entry?",
  );
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await saved(page);
  const after = await state(page);
  expect(after.manualDraft).toBeNull();
  expect(after.draft).toEqual(before.draft);
  expect(after.workouts).toHaveLength(0);
});
