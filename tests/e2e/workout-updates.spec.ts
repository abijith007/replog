import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import { visitSection } from "./app-navigation";
import { makeDraft } from "../../src/lib/training";
import { createManualDraft } from "../../src/lib/manual-workouts";
test.use({
  browserName: process.env.MOBILE_ENGINE === "webkit" ? "webkit" : "chromium",
});
const headers = { origin: "http://127.0.0.1:3109" };
async function seed(page: Page, modify?: (state: any) => void) {
  await page.request.post("/api/auth/signup", {
    headers,
    data: {
      name: "Workout Athlete",
      email: `updates-${randomUUID()}@replog.test`,
      password: "Workout-updates-test-2026",
    },
  });
  const remote = await (await page.request.get("/api/state")).json();
  if (modify) {
    modify(remote.state);
    expect(
      (
        await page.request.put("/api/state", {
          headers,
          data: { state: remote.state, version: remote.version },
        })
      ).ok(),
    ).toBe(true);
  }
  await page.goto("/");
  await expect(page.locator(".sync-status")).toContainText(
    "Synced",
  );
  return (await (await page.request.get("/api/state")).json()).state;
}
const remote = async (page: Page) =>
  (await (await page.request.get("/api/state")).json()).state;
async function clean(page: Page) {
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
}

test("dark mode covers the workspace and dialogs, persists, and follows the system only when selected", async ({
  page,
}) => {
  await seed(page, (s) => {
    s.draft = makeDraft(s, s.routines[0].id);
    s.workouts = [
      {
        id: randomUUID(),
        name: "Yesterday's training",
        routineId: s.routines[0].id,
        startedAt: new Date(Date.now() - 90000000).toISOString(),
        completedAt: new Date(Date.now() - 86400000).toISOString(),
        duration: 3600,
        notes: "",
        exercises: s.draft.exercises.map((e: any) => ({
          ...e,
          sets: e.sets.map((r: any) => ({
            ...r,
            done: true,
            weight: 60,
            reps: 8,
          })),
        })),
      },
    ];
  });
  await page
    .getByRole("button", { name: "Open settings", exact: true })
    .click();
  const appearance = page.getByRole("group", {
    name: "Appearance",
    exact: true,
  });
  await appearance.getByRole("button", { name: "Dark", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator(".sync-status")).toContainText(
    "Synced",
  );
  expect((await remote(page)).settings.theme).toBe("dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await mkdir("artifacts/workout-updates", { recursive: true });
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const section of [
      "Overview",
      "Routines",
      "Profile",
      "History",
      "Progress",
      "Settings",
      "Exercises",
    ]) {
      await visitSection(page, section);
      if (section === "Profile") {
        await expect(
          page.getByRole("region", {
            name: "Muscles trained this week",
            exact: true,
          }),
        ).toBeVisible();
        await page
          .getByRole("button", { name: "Body map", exact: true })
          .click();
      }
      await clean(page);
      await page.screenshot({
        path: `artifacts/workout-updates/${process.env.MOBILE_ENGINE ?? "chromium"}-${width}-dark-${section}.png`,
      });
    }
  }
  await visitSection(page, "Routines");
  await page
    .getByRole("button", { name: "Resume workout", exact: true })
    .click();
  await page.locator(".add-exercise-top").click();
  await expect(
    page
      .getByRole("dialog")
      .getByRole("button", { name: "Add exercises", exact: true }),
  ).toBeInViewport();
  await page.getByRole("dialog").locator(".picker-item").first().click();
  await clean(page);
  await page.getByRole("dialog").screenshot({
    path: `artifacts/workout-updates/${process.env.MOBILE_ENGINE ?? "chromium"}-dark-picker.png`,
  });
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await clean(page);
  await page
    .getByRole("button", { name: "Open settings", exact: true })
    .click();
  await appearance.getByRole("button", { name: "System", exact: true }).click();
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await appearance.getByRole("button", { name: "Light", exact: true }).click();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("a second and third session can start today and exercise selection is staged, ordered and autosaved", async ({
  page,
}) => {
  const before = await seed(page, (s) => {
    const d = makeDraft(s, s.routines[0].id);
    s.workouts = [
      {
        ...d,
        id: randomUUID(),
        name: "Morning training",
        startedAt: new Date(Date.now() - 3600000).toISOString(),
        completedAt: new Date(Date.now() - 1800000).toISOString(),
        duration: 1800,
        exercises: [
          {
            ...d.exercises[0],
            sets: d.exercises[0].sets.map((r: any) => ({
              ...r,
              weight: 40,
              reps: 8,
              done: true,
            })),
          },
        ],
      },
    ];
    s.manualDraft = createManualDraft(s);
    s.manualDraft.notes = "Keep this entry";
  });
  await page
    .getByRole("button", { name: "Start another workout", exact: true })
    .click();
  await expect(page.locator(".workout-save-status")).toHaveText("Synced");
  await page
    .getByRole("button", { name: "Choose an exercise", exact: true })
    .click();
  let picker = page.getByRole("dialog");
  await expect(
    picker.getByRole("button", { name: "Add exercises", exact: true }),
  ).toBeInViewport();
  const search = picker.getByLabel("Search exercises", { exact: true });
  await search.fill("Bench Press");
  await picker
    .locator(".picker-item")
    .filter({ hasText: /^Bench Press/ })
    .first()
    .click();
  await search.fill("Barbell Row");
  await picker.locator(".picker-item").first().click();
  await expect(picker.getByRole("status")).toHaveText("2 selected");
  expect((await remote(page)).draft.exercises).toHaveLength(0);
  await picker
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await page.locator(".add-exercise-top").click();
  picker = page.getByRole("dialog");
  await expect(picker.getByRole("status")).toHaveText("0 selected");
  for (const name of ["Bench Press", "Barbell Row", "Outdoor Run"]) {
    await picker.getByLabel("Search exercises", { exact: true }).fill(name);
    await picker
      .locator(".picker-item")
      .filter({ hasText: name })
      .first()
      .click();
  }
  await picker
    .getByRole("button", { name: "Add 3 exercises", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".workout-save-status")).toHaveText("Synced");
  let state = await remote(page);
  expect(state.draft.exercises.map((e: any) => e.exerciseId)).toEqual([
    "bench",
    "row",
    "running",
  ]);
  expect(
    state.draft.exercises
      .flatMap((e: any) => e.sets)
      .every((r: any) => !r.done),
  ).toBe(true);
  expect(state.draft.plannedSessionId).toBeUndefined();
  await page.reload();
  await visitSection(page, "Routines");
  await page
    .getByRole("button", { name: "Resume workout", exact: true })
    .click();
  await page
    .getByLabel("Choose Bench Press set 1 weight", { exact: true })
    .selectOption("40");
  await page
    .getByLabel("Choose Bench Press set 1 reps", { exact: true })
    .selectOption("8");
  await page
    .locator(".workout-finish-banner")
    .getByRole("button", { name: "Finish workout", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText("Workout saved");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Start another workout", exact: true })
    .click();
  await expect(page.locator(".workout-page")).toBeVisible();
  await expect(page.locator(".workout-save-status")).toHaveText("Synced");
  state = await remote(page);
  expect(state.workouts).toHaveLength(2);
  expect(state.workouts[0]).toEqual(before.workouts[0]);
  expect(state.manualDraft).toEqual(before.manualDraft);
  expect(state.draft.exercises).toHaveLength(0);
});

test("manual logger keeps compact aligned set rows in light and dark at every size", async ({
  page,
}) => {
  await seed(page, (s) => {
    s.manualDraft = createManualDraft(s, { routineId: s.routines[0].id });
  });
  await visitSection(page, "Routines");
  await page
    .getByRole("button", { name: /^Continue (?:workout )?entry$/ })
    .click();
  for (const theme of ["light", "dark"])
    for (const width of [320, 390, 768, 1440]) {
      await page.evaluate(
        (t) => (document.documentElement.dataset.theme = t),
        theme,
      );
      await page.setViewportSize({ width, height: 900 });
      const card = page.locator(".workout-exercise").first();
      const boxes = await card
        .locator(".set-row")
        .first()
        .evaluate((row) =>
          [
            ".set-type-select",
            ".workout-number:nth-child(3)",
            ".workout-number:nth-child(4)",
          ].map((selector) => {
            const r = row.querySelector(selector)!.getBoundingClientRect();
            return { height: r.height, y: r.y };
          }),
        );
      expect(boxes.every((b) => b.height === 44)).toBe(true);
      expect(
        Math.max(...boxes.map((b) => b.y)) - Math.min(...boxes.map((b) => b.y)),
      ).toBeLessThan(2);
      expect((await card.boundingBox())!.height).toBeLessThan(500);
      await clean(page);
      await card.screenshot({
        path: `artifacts/workout-updates/${process.env.MOBILE_ENGINE ?? "chromium"}-${width}-${theme}-manual.png`,
      });
    }
});
