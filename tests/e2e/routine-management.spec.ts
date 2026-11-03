import { visitSection } from "./app-navigation";
import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { initialState } from "../../src/lib/exercises";
import { makeDraft } from "../../src/lib/training";
import { createManualDraft } from "../../src/lib/manual-workouts";

test.use({
  browserName: process.env.MOBILE_ENGINE === "webkit" ? "webkit" : "chromium",
});
const origin = "http://127.0.0.1:3109";
const saved = (page: Page) =>
  expect(page.locator(".sync-status")).toContainText("Synced");
const remote = async (page: Page) =>
  (await (await page.request.get("/api/state")).json()).state;
const routines = (page: Page) => visitSection(page, "Routines");

test("routine cards expose edit and secondary delete and the editor saves lineup changes without altering logs or drafts", async ({
  page,
}) => {
  test.setTimeout(120000);
  await page.request.post("/api/auth/signup", {
    headers: { origin },
    data: {
      name: "Routine Athlete",
      email: `routines-${randomUUID()}@replog.test`,
      password: "Routine-management-test-2026",
    },
  });
  const current = await (await page.request.get("/api/state")).json();
  const state = initialState();
  state.routines = [
    {
      ...state.routines[0],
      name: "Push",
      days: [2],
      exercises: state.routines[0].exercises.slice(0, 2),
    },
  ];
  state.draft = makeDraft(state, state.routines[0].id);
  state.manualDraft = createManualDraft(state);
  const yesterday = new Date(Date.now() - 86400000).toISOString();
  state.workouts = [
    {
      ...state.draft,
      id: randomUUID(),
      startedAt: yesterday,
      completedAt: yesterday,
      duration: 1800,
      exercises: state.draft.exercises.map((e) => ({
        ...e,
        sets: e.sets.map((s) => ({ ...s, weight: 50, reps: 8, done: true })),
      })),
    },
  ];
  expect(
    (
      await page.request.put("/api/state", {
        headers: { origin },
        data: { state, version: current.version },
      })
    ).ok(),
  ).toBe(true);
  await page.goto("/");
  await saved(page);
  const before = await remote(page);
  await routines(page);
  const card = page.locator(".routine-card").first();
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(card.locator(".routine-options")).not.toHaveAttribute(
      "open",
      "",
    );
    const boxes = [];
    for (const name of ["Start routine", "Edit Push"]) {
      const button = card.getByRole("button", { name, exact: true });
      await expect(button).toBeVisible();
      const box = (await button.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      boxes.push(box);
    }
    expect(
      Math.max(...boxes.map((b) => b.y)) - Math.min(...boxes.map((b) => b.y)),
    ).toBeLessThan(2);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await card.screenshot({
      path: `artifacts/routines/${process.env.MOBILE_ENGINE ?? "chromium"}-${width}-card.png`,
    });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await card.getByRole("button", { name: "Edit Push", exact: true }).click();
  let dialog = page.getByRole("dialog");
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const theme of ["light", "dark"]) {
      await page.evaluate(
        (value) => (document.documentElement.dataset.theme = value),
        theme,
      );
      expect(
        await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true);
      const box = (await dialog.boundingBox())!;
      const save = (await dialog
        .getByRole("button", { name: "Save routine", exact: true })
        .boundingBox())!;
      expect(save.height).toBeGreaterThanOrEqual(44);
      expect(save.y + save.height).toBeLessThanOrEqual(900);
      expect(save.y + save.height).toBeLessThanOrEqual(box.y + box.height);
      const days = dialog.getByRole("group", {
        name: "Training days",
        exact: true,
      });
      await expect(days.getByRole("button")).toHaveText([
        "Mon",
        "Tue",
        "Wed",
        "Thu",
        "Fri",
        "Sat",
        "Sun",
      ]);
      for (const day of await days.getByRole("button").all()) {
        expect((await day.boundingBox())!.width).toBeGreaterThanOrEqual(44);
        expect((await day.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      }
      expect(
        (
          await new AxeBuilder({ page })
            .include(".routine-editor-modal")
            .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
            .analyze()
        ).violations,
      ).toEqual([]);
      await dialog.screenshot({
        path: `artifacts/routines/${process.env.MOBILE_ENGINE ?? "chromium"}-${width}-${theme}-compact-editor.png`,
      });
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const first = dialog.locator(".routine-edit-item").first();
  expect(
    (await dialog
      .getByRole("button", { name: "Add exercise", exact: true })
      .boundingBox())!.y,
  ).toBeLessThan((await first.boundingBox())!.y);
  await first.getByLabel("Sets", { exact: true }).fill("4");
  await first.getByLabel("Min reps", { exact: true }).fill("8");
  await first.getByLabel("Max reps", { exact: true }).fill("12");
  await dialog
    .getByRole("button", { name: "Add exercise", exact: true })
    .click();
  await page
    .getByLabel("Search exercises", { exact: true })
    .fill("Seated Calf Raise");
  await page
    .locator(".picker-item")
    .filter({ hasText: "Seated Calf Raise" })
    .click();
  dialog = page.getByRole("dialog");
  await expect(dialog.locator(".routine-edit-item")).toHaveCount(3);
  await dialog
    .locator(".routine-edit-item")
    .last()
    .getByRole("button", { name: "Move exercise up", exact: true })
    .click();
  await expect(dialog.locator(".routine-edit-item").nth(1)).toContainText(
    "Seated Calf Raise",
  );
  await dialog
    .locator(".routine-edit-item")
    .last()
    .getByRole("button", { name: "Remove exercise", exact: true })
    .click();
  await dialog
    .getByRole("button", { name: "Swap Bench Press in routine", exact: true })
    .click();
  await page
    .getByLabel("Search exercises", { exact: true })
    .fill("Incline Dumbbell Press");
  await page
    .locator(".picker-item")
    .filter({ hasText: "Incline Dumbbell Press" })
    .click();
  await expect(page.locator(".routine-edit-item").first()).toContainText(
    "Incline Dumbbell Press",
  );
  await page.getByRole("dialog").screenshot({
    path: `artifacts/routines/${process.env.MOBILE_ENGINE ?? "chromium"}-editor.png`,
  });
  await page.getByRole("button", { name: "Save routine", exact: true }).click();
  await saved(page);
  const edited = await remote(page);
  expect(
    edited.routines[0].exercises.map(
      (e: { exerciseId: string }) => e.exerciseId,
    ),
  ).toEqual(["incline-db", "seated-calf"]);
  expect(edited.routines[0].exercises[0]).toMatchObject({
    sets: 4,
    repMin: 8,
    repMax: 12,
  });
  expect(edited.draft).toEqual(before.draft);
  expect(edited.manualDraft).toEqual(before.manualDraft);
  expect(edited.workouts).toEqual(before.workouts);
  await page.reload();
  await routines(page);
  await card.getByRole("button", { name: "Edit Push", exact: true }).click();
  await expect(page.locator(".routine-edit-item")).toHaveCount(2);
  await expect(
    page
      .locator(".routine-edit-item")
      .first()
      .getByLabel("Sets", { exact: true }),
  ).toHaveValue("4");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  if ((await card.locator(".routine-options").getAttribute("open")) === null)
    await card.locator("summary").click();
  await card.getByRole("button", { name: "Delete Push", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "Your completed workouts will remain in History",
  );
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  expect((await remote(page)).routines).toHaveLength(1);
  if ((await card.locator(".routine-options").getAttribute("open")) === null)
    await card.locator("summary").click();
  await card.getByRole("button", { name: "Delete Push", exact: true }).click();
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await saved(page);
  const deleted = await remote(page);
  expect(deleted.routines).toHaveLength(0);
  expect(deleted.workouts).toEqual(before.workouts);
  expect(deleted.draft).toEqual(before.draft);
  expect(deleted.manualDraft).toEqual(before.manualDraft);
  await page
    .getByRole("button", { name: "Create routine", exact: true })
    .first()
    .click();
  dialog = page.getByRole("dialog");
  await expect(dialog.locator(".routine-empty-lineup")).toBeVisible();
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const theme of ["light", "dark"]) {
      await page.evaluate(
        (value) => (document.documentElement.dataset.theme = value),
        theme,
      );
      expect(
        await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true);
      expect((await dialog.boundingBox())!.height).toBeLessThan(
        width > 600 ? 570 : 750,
      );
      await dialog.screenshot({
        path: `artifacts/routines/${process.env.MOBILE_ENGINE ?? "chromium"}-${width}-${theme}-empty-editor.png`,
      });
    }
  }
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  expect((await remote(page)).routines).toHaveLength(0);
});
