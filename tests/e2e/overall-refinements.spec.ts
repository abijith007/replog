import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import { initialState } from "../../src/lib/exercises";
import { localDate } from "../../src/lib/training";
import { addDays } from "../../src/lib/planning";
import { normalizeUnits } from "../../src/lib/units";
import { visitSection } from "./app-navigation";
import type { AppState, Workout } from "../../src/lib/model";
test.use({
  browserName: process.env.MOBILE_ENGINE === "webkit" ? "webkit" : "chromium",
  hasTouch: true,
  reducedMotion: "reduce",
});
const origin = "http://127.0.0.1:3109";
async function remote(page: Page): Promise<AppState> {
  return (await (await page.request.get("/api/state")).json()).state;
}
async function seed(page: Page) {
  expect(
    (
      await page.request.post("/api/auth/signup", {
        headers: { origin },
        data: {
          name: "Overall Athlete",
          email: `overall-${randomUUID()}@replog.test`,
          password: "Overall-test-2026",
        },
      })
    ).ok(),
  ).toBe(true);
  const version = (await (await page.request.get("/api/state")).json()).version;
  const state = normalizeUnits(initialState());
  const today = localDate();
  state.settings.focusMode = false;
  state.settings.unit = "kg";
  state.settings.bodyweightUnit = "kg";
  state.settings.reportUnit = "kg";
  const ids = [
    "bench",
    "row",
    "incline-db",
    "db-shoulder",
    "hammer",
    "db-wrist-curl",
    "seated-calf",
  ];
  state.routines[0] = {
    ...state.routines[0],
    name: "Complete Plan",
    exercises: ids.map((exerciseId) => ({
      exerciseId,
      sets: 4,
      repMin: 8,
      repMax: 12,
      rest: 0,
      notes: "",
    })),
  };
  state.workouts = [
    [-21, 50, 100],
    [-7, 55, 110],
  ].map(([day, bench, row]): Workout => ({
    id: randomUUID(),
    routineId: state.routines[0].id,
    name: "Session",
    startedAt: new Date(addDays(today, day) + "T12:00:00").toISOString(),
    completedAt: new Date(addDays(today, day) + "T13:00:00").toISOString(),
    duration: 3600,
    notes: "",
    exercises: [
      ["bench", bench],
      ["row", row],
    ].map(([exerciseId, weight]) => ({
      exerciseId: String(exerciseId),
      notes: "",
      sets: [
        {
          id: randomUUID(),
          weight: Number(weight),
          reps: 6,
          done: true,
          kind: "normal",
          rpe: null,
        },
      ],
    })),
  }));
  state.measurements = [
    [-26, 80],
    [-24, 80],
    [-21, 80],
    [-12, 79],
    [-10, 79],
    [-7, 79],
  ].map(([day, weight]) => ({
    id: randomUUID(),
    date: addDays(today, day),
    weight,
    note: "",
  }));
  expect(
    (
      await page.request.put("/api/state", {
        headers: { origin },
        data: { state, version },
      })
    ).ok(),
  ).toBe(true);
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
test("full lineups, saved version restoration and short sessions preserve the complete routine", async ({
  page,
}) => {
  const original = await seed(page);
  await visitSection(page, "Routines");
  let card = page.locator(".routine-card").filter({
    has: page.getByRole("heading", { name: "Complete Plan", exact: true }),
  });
  await card.locator(".routine-lineup > summary").click();
  await expect(card.locator(".routine-preview > div")).toHaveCount(7);
  await expect(card.locator(".routine-preview")).toContainText(
    "Seated Calf Raise",
  );
  await card
    .getByRole("button", { name: "Edit Complete Plan", exact: true })
    .click();
  let dialog = page.getByRole("dialog");
  await dialog
    .getByRole("button", { name: "Remove exercise", exact: true })
    .last()
    .click();
  await dialog
    .getByRole("button", { name: "Save routine", exact: true })
    .click();
  await expect
    .poll(async () => (await remote(page)).routineRevisions?.length)
    .toBe(1);
  await card.locator(".routine-options > summary").click();
  await card
    .getByRole("button", { name: "Version history", exact: true })
    .click();
  dialog = page.getByRole("dialog");
  await dialog
    .locator(".routine-history-list > details > summary")
    .first()
    .click();
  await expect(dialog).toContainText("Seated Calf Raise");
  await dialog
    .getByRole("button", { name: "Restore this lineup", exact: true })
    .click();
  await expect
    .poll(async () => (await remote(page)).routines[0].exercises.length)
    .toBe(7);
  await page.reload();
  await visitSection(page, "Routines");
  card = page.locator(".routine-card").filter({
    has: page.getByRole("heading", { name: "Complete Plan", exact: true }),
  });
  await card.locator(".routine-options > summary").click();
  await card
    .getByRole("button", { name: "Short workout", exact: true })
    .click();
  dialog = page.getByRole("dialog");
  await expect(dialog).toHaveAccessibleName("Short workout");
  await dialog.getByRole("button", { name: "30 minutes", exact: true }).click();
  await fits(page);
  await dialog
    .getByRole("button", { name: "Use this session", exact: true })
    .click();
  await expect
    .poll(async () =>
      (await remote(page)).draft?.exercises.reduce(
        (sum, row) => sum + row.sets.length,
        0,
      ),
    )
    .toBeLessThan(28);
  const stored = await remote(page);
  expect(stored.routines[0].exercises).toEqual(original.routines[0].exercises);
  expect(stored.workouts).toEqual(original.workouts);
  expect(
    stored.draft?.exercises.slice(0, 2).map((row) => row.exerciseId),
  ).toEqual(["bench", "row"]);
  expect(
    stored.draft?.exercises
      .flatMap((row) => row.sets)
      .every((row) => row.reps === 0 && !row.done),
  ).toBe(true);
});
test("recent exercise choices rank first and dumbbell loads are explicitly per dumbbell", async ({
  page,
}) => {
  await seed(page);
  await visitSection(page, "Routines");
  await page
    .getByRole("button", { name: "Start empty workout", exact: true })
    .click();
  await page.getByRole("button", { name: "Add exercise", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator(".picker-item").nth(0)).toContainText(
    "Bench Press",
  );
  await expect(dialog.locator(".picker-item").nth(1)).toContainText(
    "Barbell Row",
  );
  await expect(dialog.locator(".picker-item").nth(1)).toContainText("Recent");
  await dialog.getByLabel("Search exercises", { exact: true }).fill("incline");
  await dialog
    .locator(".picker-item")
    .filter({ hasText: "Incline Dumbbell Press" })
    .click();
  await dialog
    .getByRole("button", { name: "Add 1 exercise", exact: true })
    .click();
  const card = page.locator("#movement-incline-db");
  await expect(card).toContainText("Weight per dumbbell");
  await expect(card.locator(".set-table-head")).toContainText("KG EACH");
  await expect(
    page.getByLabel("Choose Incline Dumbbell Press set 1 reps", {
      exact: true,
    }),
  ).toHaveValue("");
});
test("Progress has an obvious weight action and an overall strength graph with no exercise selector", async ({
  page,
}) => {
  const before = await seed(page);
  await visitSection(page, "Progress");
  const card = page.getByRole("region", {
    name: "Bodyweight and strength",
    exact: true,
  });
  await expect(
    card.getByRole("button", { name: "Log weight", exact: true }),
  ).toBeInViewport();
  await expect(card.getByRole("combobox")).toHaveCount(0);
  await expect(card.locator(".overall-strength-summary")).toContainText(
    "2 repeated lifts",
  );
  await expect(card.locator(".overall-strength-summary")).toContainText("+10%");
  await expect(card.locator(".body-strength-observation")).toContainText(
    "Getting stronger while getting lighter",
  );
  await expect(card.getByRole("img")).toHaveAttribute(
    "aria-label",
    /Overall strength \+10%/,
  );
  await page
    .getByLabel("Training comparison period", { exact: true })
    .selectOption("7");
  await expect(card.locator(".body-strength-observation")).toContainText(
    "Building your overall strength baseline",
  );
  await page
    .getByLabel("Training comparison period", { exact: true })
    .selectOption("84");
  for (const theme of ["light", "dark"])
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(
        (value) => (document.documentElement.dataset.theme = value),
        theme,
      );
      await card.scrollIntoViewIfNeeded();
      await fits(page);
      expect(
        (
          await new AxeBuilder({ page })
            .include(".body-strength-card")
            .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
            .analyze()
        ).violations,
      ).toEqual([]);
      if (width === 390) {
        await mkdir("artifacts/overall-refinements", { recursive: true });
        await card.screenshot({
          path: `artifacts/overall-refinements/${process.env.MOBILE_ENGINE ?? "chromium"}-${theme}-overall.png`,
        });
      }
    }
  await page.setViewportSize({ width: 390, height: 844 });
  await card.getByRole("button", { name: "Log weight", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByLabel("Bodyweight entry unit", { exact: true })
    .selectOption("lb");
  await dialog.getByLabel("Bodyweight (lbs)", { exact: true }).fill("172");
  await dialog
    .getByRole("button", { name: "Save measurement", exact: true })
    .click();
  await expect(dialog.getByRole("status")).toContainText("172");
  await expect
    .poll(async () => (await remote(page)).measurements.length)
    .toBe(before.measurements.length + 1);
  expect((await remote(page)).workouts).toEqual(before.workouts);
});
