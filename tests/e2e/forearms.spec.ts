import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { initialState } from "../../src/lib/exercises";
import { makeDraft } from "../../src/lib/training";

test.use({
  browserName: process.env.MOBILE_ENGINE === "webkit" ? "webkit" : "chromium",
});

test("forearms can be found, logged, saved and inspected on both muscle views", async ({
  page,
  baseURL,
}) => {
  const origin = new URL(baseURL!).origin;
  await page.request.post("/api/auth/signup", {
    headers: { origin },
    data: {
      name: "Forearm Athlete",
      email: `forearms-${randomUUID()}@replog.test`,
      password: "Forearms-browser-test-2026",
    },
  });
  const remote = await (await page.request.get("/api/state")).json();
  const state = initialState();
  state.settings.autoLogSets = true;
  state.draft = makeDraft(state, state.routines[0].id);
  state.draft.exercises = [];
  expect(
    (
      await page.request.put("/api/state", {
        headers: { origin },
        data: { state, version: remote.version },
      })
    ).ok(),
  ).toBe(true);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/");
  await page
    .getByRole("complementary")
    .getByRole("button", { name: "Exercises", exact: true })
    .click();
  await page
    .getByLabel("Primary muscle", { exact: true })
    .selectOption("Forearms");
  await expect(page.locator(".library-exercise")).toHaveCount(6);
  await page.getByLabel("Search movements", { exact: true }).fill("fore arm");
  await expect(page.locator(".library-exercise")).toHaveCount(6);
  await page.getByLabel("Equipment", { exact: true }).selectOption("Dumbbell");
  await expect(page.locator(".library-exercise")).toHaveCount(2);
  await page
    .getByRole("complementary")
    .getByRole("button", { name: "Overview", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Resume workout", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Choose an exercise", exact: true })
    .click();
  const picker = page.getByRole("dialog");
  await picker
    .getByLabel("Filter muscle", { exact: true })
    .selectOption("Forearms");
  await expect(picker.locator(".picker-list > button")).toHaveCount(6);
  await picker.getByLabel("Search exercises", { exact: true }).fill("wrist");
  await expect(picker.locator(".picker-list > button")).toHaveCount(5);
  await picker.getByRole("button", { name: /^Dumbbell Wrist Curl/ }).click();
  await page
    .getByLabel("Dumbbell Wrist Curl set 1 weight", { exact: true })
    .fill("12");
  await page
    .getByLabel("Dumbbell Wrist Curl set 1 weight", { exact: true })
    .blur();
  await page
    .getByLabel("Dumbbell Wrist Curl set 1 reps", { exact: true })
    .fill("15");
  await page
    .getByLabel("Dumbbell Wrist Curl set 1 reps", { exact: true })
    .blur();
  await expect(
    page.locator("#movement-db-wrist-curl .set-row").first(),
  ).toHaveClass(/complete/);
  await page
    .getByRole("button", { name: "Finish workout", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText("Workout saved");
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await expect(page.locator(".sync-status")).toContainText(
    "Synced",
  );
  await page.reload();
  await page.locator(".overview-summary > summary").click();
  const card = page.locator(".muscles-card");
  for (const view of ["Front", "Back"]) {
    const region = card
      .getByRole("group", { name: `${view} muscle map`, exact: true })
      .getByRole("button", {
        name: "Forearms, 1 working set this week",
        exact: true,
      });
    await region.focus();
    await region.press("Enter");
    await expect(
      card.getByLabel("Explore a muscle", { exact: true }),
    ).toHaveValue("Forearms");
    await expect(card.getByRole("status")).toContainText(
      "1 working set this week",
    );
  }
  await card.getByLabel("Explore a muscle", { exact: true }).focus();
  await mkdir("artifacts/muscle-map", { recursive: true });
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await card.scrollIntoViewIfNeeded();
    expect(
      await card.evaluate(
        (element) => element.scrollWidth <= element.clientWidth,
      ),
    ).toBe(true);
    expect(
      (
        await new AxeBuilder({ page })
          .include(".muscles-card")
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    await card.screenshot({
      path: `artifacts/muscle-map/${width}-forearms.png`,
    });
  }
  const after = (await (await page.request.get("/api/state")).json()).state;
  expect(after.routines).toEqual(state.routines);
  expect(after.workouts).toHaveLength(1);
  expect(after.workouts[0].exercises[0]).toMatchObject({
    exerciseId: "db-wrist-curl",
    sets: [{ weight: 12, reps: 15, done: true }],
  });
});
