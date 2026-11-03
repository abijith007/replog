import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { initialState } from "../../src/lib/exercises";
import { makeDraft } from "../../src/lib/training";
import { normalizeUnits, updatePreferences } from "../../src/lib/units";
import type { AppState, Workout } from "../../src/lib/model";
import { visitSection } from "./app-navigation";
test.use({
  browserName: process.env.MOBILE_ENGINE === "webkit" ? "webkit" : "chromium",
  hasTouch: true,
  reducedMotion: "reduce",
});
const origin = "http://127.0.0.1:3109";
const now = new Date(2026, 9, 28, 20);
async function remote(page: Page): Promise<AppState> {
  return (await (await page.request.get("/api/state")).json()).state;
}
async function seed(page: Page, live: boolean, hasWaist = true) {
  await page.clock.setFixedTime(now);
  expect(
    (
      await page.request.post("/api/auth/signup", {
        headers: { origin },
        data: {
          name: "Context Athlete",
          email: `context-${randomUUID()}@replog.test`,
          password: "Context-test-2026",
        },
      })
    ).ok(),
  ).toBeTruthy();
  const saved = await (await page.request.get("/api/state")).json();
  let state = normalizeUnits(initialState());
  state = updatePreferences(state, { unit: "lb", focusMode: false });
  state.routines[0].exercises = [
    { exerciseId: "bench", sets: 3, repMin: 6, repMax: 10, rest: 0, notes: "" },
  ];
  const session = (date: string, weight: number): Workout => ({
    id: randomUUID(),
    name: "Upper",
    routineId: null,
    startedAt: new Date(date + "T12:00:00").toISOString(),
    completedAt: new Date(date + "T13:00:00").toISOString(),
    duration: 3600,
    notes: "Session felt steady",
    exercises: [
      {
        exerciseId: "bench",
        notes: "Feet planted firmly",
        sets: [
          {
            id: randomUUID(),
            weight,
            reps: 8,
            done: true,
            kind: "normal",
            rpe: null,
          },
        ],
      },
    ],
  });
  state.workouts = [session("2026-10-19", 55), session("2026-10-26", 60)];
  state.measurements = [19, 20, 21, 26, 27, 28].map((day) => ({
    id: randomUUID(),
    date: `2026-10-${day}`,
    weight: day < 26 ? 80 : 79,
    note: "",
  }));
  state.dailySteps = [
    { date: "2026-10-26", steps: 10000 },
    { date: "2026-10-27", steps: 12000 },
  ];
  state.bodyMetrics = [
    {
      id: randomUUID(),
      date: "2026-10-20",
      metric: "Waist",
      value: 85,
      note: "",
    },
    {
      id: randomUUID(),
      date: "2026-10-27",
      metric: "Waist",
      value: 84,
      note: "",
    },
  ];
  if (!hasWaist) state.bodyMetrics = [];
  if (live) state.draft = makeDraft(state, state.routines[0].id);
  expect(
    (
      await page.request.put("/api/state", {
        headers: { origin },
        data: { state, version: saved.version },
      })
    ).ok(),
  ).toBeTruthy();
  await page.goto("/");
  await expect(page.locator(".sync-status")).toContainText("Synced");
  return state;
}
async function fits(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
}
test("last session stays read-only; saved increments follow recent loads; pinned swaps preserve completed work", async ({
  page,
}) => {
  const seeded = await seed(page, true);
  await visitSection(page, "Workout");
  const card = page.locator(".workout-exercise").filter({
    has: page.getByRole("heading", { name: "Bench Press", exact: true }),
  });
  await card
    .getByLabel("Last session for Bench Press", { exact: true })
    .click();
  await expect(card).toContainText("Feet planted firmly");
  await expect(card).toContainText("Session felt steady");
  await expect(
    card.getByLabel("Choose Bench Press set 1 reps", { exact: true }),
  ).toHaveValue("");
  expect((await remote(page)).draft).toEqual(seeded.draft);
  await card.locator("details.exercise-cues > summary").click();
  await card
    .getByRole("button", { name: "Weight increments", exact: true })
    .click();
  let dialog = page.getByRole("dialog");
  await dialog.getByLabel("Weight increment (lbs)", { exact: true }).fill("10");
  await dialog.getByRole("button", { name: "Save weight step" }).click();
  await expect
    .poll(
      async () =>
        (await remote(page)).settings.exercisePreferences?.bench.increment
          ?.value,
    )
    .toBe(10);
  await page.reload();
  await visitSection(page, "Workout");
  const weight = page.getByLabel("Choose Bench Press set 1 weight", {
    exact: true,
  });
  await weight.selectOption("custom");
  await page
    .getByLabel("Bench Press set 1 weight", { exact: true })
    .fill("135");
  await page.getByLabel("Bench Press set 1 weight", { exact: true }).blur();
  await page
    .getByLabel("Choose Bench Press set 1 reps", { exact: true })
    .selectOption("8");
  const second = page.getByLabel("Choose Bench Press set 2 weight", {
    exact: true,
  });
  await expect(second.locator('option[value="155"]')).toHaveCount(1);
  await expect(second.locator('option[value="150"]')).toHaveCount(0);
  await second.selectOption("155");
  await expect(
    page
      .getByLabel("Choose Bench Press set 3 weight", { exact: true })
      .locator('option[value="205"]'),
  ).toHaveCount(1);
  await page
    .getByRole("button", { name: "Swap Bench Press", exact: true })
    .click();
  dialog = page.getByRole("dialog");
  await dialog
    .getByRole("button", {
      name: "Pin Incline Dumbbell Press as an alternative",
      exact: true,
    })
    .click();
  await expect(dialog.locator(".picker-item").first()).toContainText(
    "Incline Dumbbell Press",
  );
  await dialog
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await expect
    .poll(
      async () =>
        (await remote(page)).settings.exercisePreferences?.bench.alternatives,
    )
    .toEqual(["incline-db"]);
  await page.reload();
  await visitSection(page, "Workout");
  await page
    .getByRole("button", { name: "Swap Bench Press", exact: true })
    .click();
  dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("button", {
      name: "Unpin Incline Dumbbell Press as an alternative",
      exact: true,
    }),
  ).toHaveAttribute("aria-pressed", "true");
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await fits(page);
  }
  await dialog
    .locator(".picker-item")
    .filter({ hasText: "Incline Dumbbell Press" })
    .click();
  await expect
    .poll(async () =>
      (await remote(page)).draft?.exercises.map(
        (exercise) => exercise.exerciseId,
      ),
    )
    .toEqual(["bench", "incline-db"]);
  const saved = (await remote(page)).draft!;
  expect(saved.exercises[0].sets).toHaveLength(1);
  expect(saved.exercises[0].sets[0].reps).toBe(8);
  expect(saved.exercises[0].sets[0].weight).toBeCloseTo(61.23496995);
  expect(
    saved.exercises[1].sets.every((row) => row.reps === 0 && !row.done),
  ).toBe(true);
});
for (const hasWaist of [true, false])
  test(`weekly check-in ${hasWaist ? "with waist measurements" : "for weight-only tracking"} stays compact`, async ({
    page,
  }) => {
    await seed(page, false, hasWaist);
    const review = page.locator(".weekly-checkin");
    await review.locator(":scope > summary").click();
    await expect(review).toContainText(
      "Weight trending down; estimated strength up.",
    );
    await expect(review.getByText("11,000", { exact: true })).toBeVisible();
    await review.locator(".weekly-checkin-evidence > summary").click();
    await expect(review).toContainText("Bench Press");
    await expect(review).toContainText("Same portion of the previous week");
    if (hasWaist)
      await expect(
        review.getByText("Latest waist", { exact: true }),
      ).toBeVisible();
    else {
      await expect(review).not.toContainText(/waist/i);
      await expect(review.locator(".weekly-checkin-metrics > div")).toHaveCount(
        3,
      );
    }
    for (const theme of ["light", "dark"])
      for (const width of [320, 390, 768, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await page.evaluate(
          (value) => (document.documentElement.dataset.theme = value),
          theme,
        );
        await review.scrollIntoViewIfNeeded();
        await fits(page);
        const results = await new AxeBuilder({ page })
          .include(".weekly-checkin")
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze();
        expect(results.violations).toEqual([]);
        if (width === 390) {
          await mkdir("artifacts/logging-context", { recursive: true });
          await page.screenshot({
            path: `artifacts/logging-context/${process.env.MOBILE_ENGINE ?? "chromium"}-${theme}-weekly-${hasWaist ? "waist" : "weight-only"}.png`,
          });
        }
      }
    await review
      .getByRole("button", { name: "Previous check-in week" })
      .click();
    await expect(review).toContainText("Oct 19 – Oct 25");
    await expect(
      review.getByRole("button", { name: "Next check-in week" }),
    ).toBeEnabled();
  });
