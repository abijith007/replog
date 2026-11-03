import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { initialState } from "../../src/lib/exercises";
import { makeDraft } from "../../src/lib/training";
import { createManualDraft } from "../../src/lib/manual-workouts";
async function seed(page: Page, origin: string) {
  expect(
    (
      await page.request.post("/api/auth/signup", {
        headers: { origin },
        data: {
          name: "Breadcrumb Athlete",
          email: `crumb-${randomUUID()}@replog.test`,
          password: "Breadcrumb-test-password-2026",
        },
      })
    ).ok(),
  ).toBe(true);
  const remote = await (await page.request.get("/api/state")).json();
  const state = initialState();
  state.draft = makeDraft(state, state.routines[0].id);
  state.draft.notes = "Keep live draft";
  state.manualDraft = createManualDraft(state, {
    routineId: state.routines[0].id,
  });
  state.manualDraft.notes = "Keep manual draft";
  const startedAt = new Date(Date.now() - 3600000).toISOString();
  state.workouts = [
    {
      ...state.draft,
      id: "saved-breadcrumb",
      name: "Saved Push",
      startedAt,
      completedAt: startedAt,
      duration: 60,
      exercises: [
        {
          ...state.draft.exercises[0],
          sets: [
            {
              ...state.draft.exercises[0].sets[0],
              done: true,
              weight: 60,
              reps: 8,
            },
          ],
        },
      ],
    },
  ];
  expect(
    (
      await page.request.put("/api/state", {
        headers: { origin },
        data: { state, version: remote.version },
      })
    ).ok(),
  ).toBe(true);
  await page.goto("/");
  await expect(page.locator(".sync-status")).toContainText(
    "Synced",
  );
  return (await (await page.request.get("/api/state")).json()).state;
}

test("breadcrumb ancestors navigate with mouse and keyboard while preserving workout drafts", async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const before = await seed(page, new URL(baseURL!).origin);
  const crumb = page.getByRole("navigation", {
    name: "Breadcrumb",
    exact: true,
  });
  await page
    .locator("#main-navigation")
    .getByRole("button", { name: "History", exact: true })
    .click();
  await expect(crumb.locator('[aria-current="page"]')).toHaveText("History");
  await crumb
    .getByRole("button", { name: "Your workspace", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Today.", exact: true }),
  ).toBeVisible();
  await page.locator(".manual-entry-banner").click();
  await expect(crumb.locator('[aria-current="page"]')).toHaveText(
    "Log completed workout",
  );
  await crumb.getByRole("button", { name: "History", exact: true }).click();
  await expect(crumb.locator('[aria-current="page"]')).toHaveText("History");
  await page.locator(".history-item .workout-feed-open").first().click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Edit workout", exact: true })
    .click();
  await expect(crumb.locator('[aria-current="page"]')).toHaveText(
    "Edit workout",
  );
  await crumb.getByRole("button", { name: "History", exact: true }).click();
  const home = crumb.getByRole("button", {
    name: "Your workspace",
    exact: true,
  });
  await home.focus();
  await page.keyboard.press("Enter");
  await expect(crumb.locator('[aria-current="page"]')).toHaveText("Home");
  expect(
    (
      await new AxeBuilder({ page })
        .include(".topbar")
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
  await expect(page.locator(".sync-status")).toContainText(
    "Synced",
  );
  const after = (await (await page.request.get("/api/state")).json()).state;
  expect(after.draft).toEqual(before.draft);
  expect(after.manualDraft).toEqual(before.manualDraft);
  expect(after.workouts).toEqual(before.workouts);
  expect(after.historyEdit.workoutId).toBe("saved-breadcrumb");
});

test("phone wordmark returns to overview without discarding a manual workout", async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const before = await seed(page, new URL(baseURL!).origin);
  await page.locator(".manual-entry-banner").click();
  await expect(page.getByLabel("Workout name", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "RepLog overview", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Today.", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  const after = (await (await page.request.get("/api/state")).json()).state;
  expect(after.manualDraft).toEqual(before.manualDraft);
});
