import { workoutControl } from "./app-navigation";
import { historyAction } from "./history-action";
import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { initialState } from "../../src/lib/exercises";
import { makeDraft } from "../../src/lib/training";
import { normalizeUnits } from "../../src/lib/units";
import { HISTORY_TEMPLATE } from "../../src/lib/history-import";
import type { AppState } from "../../src/lib/model";
const origin = "http://127.0.0.1:3109";
test.use({
  browserName: process.env.MOBILE_ENGINE === "webkit" ? "webkit" : "chromium",
});
async function saved(page: Page) {
  await expect(page.locator(".sync-status")).toContainText("Synced");
}
async function remote(page: Page) {
  return (await (await page.request.get("/api/state")).json()) as {
    state: AppState;
    version: number;
  };
}
async function seed(page: Page, draft = false) {
  expect(
    (
      await page.request.post("/api/auth/signup", {
        headers: { origin },
        data: {
          name: "Training Athlete",
          email: `training-${randomUUID()}@test.local`,
          password: "Testing-training-2026",
        },
      })
    ).ok(),
  ).toBe(true);
  const base = await remote(page),
    s = normalizeUnits(initialState());
  s.routines = s.routines.slice(0, 1);
  s.routines[0].name = "Push";
  s.routines[0].exercises = s.routines[0].exercises.slice(0, 2);
  const d = makeDraft(s, s.routines[0].id);
  s.workouts = [
    {
      ...d,
      id: randomUUID(),
      startedAt: "2026-01-02T18:00:00.000Z",
      completedAt: "2026-01-02T19:00:00.000Z",
      duration: 3600,
      exercises: d.exercises.map((e) => ({
        ...e,
        sets: e.sets.map((row) => ({
          ...row,
          done: true,
          weight: 60,
          reps: 8,
        })),
      })),
    },
  ];
  if (draft) s.draft = makeDraft(s, s.routines[0].id);
  expect(
    (
      await page.request.put("/api/state", {
        headers: { origin },
        data: { state: s, version: base.version },
      })
    ).ok(),
  ).toBe(true);
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Open settings", exact: true }),
  ).toBeVisible();
  await saved(page);
  return s;
}
async function navigate(page: Page, name: string) {
  await expect(
    page.getByRole("button", { name: "Open settings", exact: true }),
  ).toBeVisible();
  if (
    await page
      .getByRole("button", { name: "Open navigation", exact: true })
      .isVisible()
  )
    await page
      .getByRole("button", { name: "Open navigation", exact: true })
      .click();
  await page
    .locator(".sidebar nav")
    .getByRole("button", { name, exact: true })
    .click();
}
async function quality(page: Page, label: string) {
  await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    ),
  ).toBe(false);
  const dialogs = await page.locator("dialog[open]").evaluateAll((nodes) =>
    nodes.map((node) => {
      const r = node.getBoundingClientRect();
      return (
        r.left >= -1 &&
        r.right <= innerWidth + 1 &&
        r.top >= -1 &&
        r.bottom <= innerHeight + 1
      );
    }),
  );
  expect(dialogs.every(Boolean)).toBe(true);
  expect(
    await page
      .locator("dialog[open] .modal-body")
      .evaluateAll((nodes) =>
        nodes.every((n) => n.scrollWidth <= n.clientWidth + 1),
      ),
  ).toBe(true);
  const audit = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(
    audit.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((n) => n.target),
    })),
  ).toEqual([]);
  await mkdir("artifacts/training-upgrades", { recursive: true });
  await page.screenshot({
    path: `artifacts/training-upgrades/${label}.png`,
    fullPage: false,
  });
}

test("saved variations keep the base routine and planned identity, including manual logging", async ({
  page,
}) => {
  const before = await seed(page);
  await navigate(page, "Routines");
  await page.locator(".routine-options > summary").first().click();
  await page
    .getByRole("button", { name: "Create a variation", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Create variation", exact: true })
    .click();
  await page.getByLabel("Variation name", { exact: true }).fill("Push B");
  await page
    .getByRole("button", { name: "Remove exercise", exact: true })
    .last()
    .click();
  await page.getByRole("button", { name: "Save routine", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "Push variations" }),
  ).toBeVisible();
  await saved(page);
  const next = (await remote(page)).state;
  expect(next.routines[0].exercises).toEqual(before.routines[0].exercises);
  expect(next.routines[0].variations?.[0].exercises).toHaveLength(1);
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await page
    .getByRole("button", { name: "Start routine", exact: true })
    .click();
  await page.getByRole("button", { name: /^Push B/ }).click();
  await page
    .getByRole("button", { name: "Start selected lineup", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Workout controls", exact: true })
    .click();
  await expect(page.getByLabel("Workout name", { exact: true })).toHaveValue(
    "Push B",
  );
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await expect(page.locator(".workout-exercise")).toHaveCount(1);
  await saved(page);
  const draft = (await remote(page)).state.draft!;
  expect(draft.routineId).toBe(before.routines[0].id);
  expect(draft.variationId).toBe(next.routines[0].variations![0].id);
  await workoutControl(page, "Save & close");
  await navigate(page, "History");
  await page
    .getByRole("button", { name: /^Log (?:completed )?workout$/ })
    .click();
  await page
    .getByRole("combobox", {
      name: "Routine for completed workout",
      exact: true,
    })
    .selectOption({ label: "Push · Push B" });
  await expect(page.getByLabel("Workout name", { exact: true })).toHaveValue(
    "Push B",
  );
  await page.getByLabel("Date finished", { exact: true }).fill("2026-01-05");
  await page
    .getByRole("button", { name: "Save workout", exact: true })
    .first()
    .click();
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await saved(page);
  expect((await remote(page)).state.workouts.at(-1)?.variationId).toBe(
    draft.variationId,
  );
});

test("reviewed targets are editable and never count as logged, and removals can be undone", async ({
  page,
}) => {
  await seed(page, true);
  await page.locator(".resume-banner").click();
  await page
    .locator(".workout-exercise")
    .first()
    .locator(".exercise-cues > summary")
    .click();
  await page
    .locator(".workout-exercise")
    .first()
    .getByRole("button", { name: "Review targets", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Targets for Bench Press" }),
  ).toBeVisible();
  await page.getByLabel("Suggested set 1 weight", { exact: true }).fill("65");
  await page.getByLabel("Suggested set 1 reps", { exact: true }).fill("7");
  await page
    .getByRole("button", { name: "Use these targets", exact: true })
    .click();
  await expect(
    page.getByLabel("Bench Press set 1 weight", { exact: true }),
  ).toHaveAttribute("placeholder", "65");
  await expect(
    page.locator("#movement-bench .set-row").first(),
  ).not.toHaveClass(/complete/);
  await page
    .getByRole("button", { name: "Remove Bench Press", exact: true })
    .click();
  await expect(page.locator("#movement-bench")).toHaveCount(0);
  await page.getByRole("button", { name: "Undo removal", exact: true }).click();
  await expect(
    page.getByLabel("Bench Press set 1 weight", { exact: true }),
  ).toHaveAttribute("placeholder", "65");
  await saved(page);
  expect((await remote(page)).state.draft?.exercises[0].sets[0]).toMatchObject({
    weight: 65,
    reps: 7,
    done: false,
  });
});

test("bar inventory and calculations persist without changing logged weights", async ({
  page,
}) => {
  await seed(page, true);
  await page.locator(".resume-banner").click();
  await page
    .locator(".workout-exercise")
    .first()
    .getByRole("button", { name: "Plates", exact: true })
    .click();
  await page.getByLabel("Plate calculator target", { exact: true }).fill("60");
  await page.getByLabel("Plate calculator target", { exact: true }).blur();
  await expect(page.locator(".plate-result")).toContainText(
    "1 × 20 kg per side",
  );
  await page
    .getByRole("button", { name: "Configure bar & plates", exact: true })
    .click();
  await page.getByLabel("Bar weight", { exact: true }).fill("15");
  await page
    .getByRole("button", { name: "Save bar & plate inventory", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Equipment saved", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await saved(page);
  const after = (await remote(page)).state;
  expect(after.settings.plateProfile?.bar).toBe(15);
  expect(after.draft?.exercises[0].sets[0].weight).toBe(62.5);
  await page.reload();
  await page.locator(".resume-banner").click();
  await page
    .locator(".workout-exercise")
    .first()
    .getByRole("button", { name: "Plates", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Configure bar & plates", exact: true })
    .click();
  await expect(page.getByLabel("Bar weight", { exact: true })).toHaveValue(
    "15",
  );
});

test("strength and consistency goals persist and use recorded evidence", async ({
  page,
}) => {
  await seed(page);
  await navigate(page, "Progress");
  await page.getByRole("button", { name: "Add goal", exact: true }).click();
  await page.getByLabel("Goal target reps", { exact: true }).fill("8");
  await page.getByRole("button", { name: "Save goal", exact: true }).click();
  await expect(page.locator(".training-goal-card")).toContainText(
    "Goal reached",
  );
  await page.getByRole("button", { name: "Add goal", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Goal type", exact: true })
    .selectOption("weekly");
  await page.getByLabel("Goal workouts per week", { exact: true }).fill("5");
  await page.getByRole("button", { name: "Save goal", exact: true }).click();
  await expect(page.locator(".training-goal-card")).toHaveCount(2);
  for (const width of [320, 390, 496, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    const cards = page.locator(".training-goal-card");
    for (const card of await cards.all()) {
      const head = (await card
        .locator(".training-goal-card-head")
        .boundingBox())!;
      const title = (await card.locator(".training-goal-title").boundingBox())!;
      const meter = (await card.getByRole("progressbar").boundingBox())!;
      const description = (await card.locator(":scope > p").boundingBox())!;
      const edit = (await card
        .getByRole("button", { name: /^Edit goal/ })
        .boundingBox())!;
      const remove = (await card
        .getByRole("button", { name: /^Remove goal/ })
        .boundingBox())!;
      expect(title.width, `title width at ${width}px`).toBeGreaterThan(100);
      expect(title.x + title.width).toBeLessThanOrEqual(edit.x);
      expect(edit.width).toBeGreaterThanOrEqual(44);
      expect(remove.width).toBeGreaterThanOrEqual(44);
      expect(meter.y).toBeGreaterThanOrEqual(head.y + head.height);
      expect(description.y).toBeGreaterThanOrEqual(meter.y + meter.height);
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await page.screenshot({
      path: `artifacts/training-upgrades/${process.env.MOBILE_ENGINE ?? "chromium"}-${width}-progress-goals.png`,
    });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await saved(page);
  await page.reload();
  await navigate(page, "Progress");
  await expect(page.locator(".training-goal-card")).toHaveCount(2);
  await page
    .locator(".training-goal-card")
    .last()
    .getByRole("button", { name: /^Remove goal/ })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Remove goal", exact: true })
    .click();
  await expect(page.locator(".training-goal-card")).toHaveCount(1);
});

test("CSV preview maps exercises, imports history, skips duplicates and retains an active draft", async ({
  page,
}) => {
  const before = await seed(page, true);
  await navigate(page, "History");
  await historyAction(page, "Import history");
  await page.getByLabel("Workout history CSV", { exact: true }).setInputFiles({
    name: "workouts.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(HISTORY_TEMPLATE),
  });
  await page
    .getByRole("button", { name: "Review import", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Import 1 workout", exact: true }),
  ).toBeEnabled();
  await expect(page.getByLabel("Map Bench Press", { exact: true })).toHaveValue(
    "bench",
  );
  await page
    .getByRole("button", { name: "Import 1 workout", exact: true })
    .click();
  await saved(page);
  let after = (await remote(page)).state;
  expect(after.workouts).toHaveLength(before.workouts.length + 1);
  expect(after.draft).toEqual(before.draft);
  expect(after.routines).toEqual(before.routines);
  await historyAction(page, "Import history");
  await page.getByLabel("Workout history CSV", { exact: true }).setInputFiles({
    name: "workouts.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(HISTORY_TEMPLATE),
  });
  await page
    .getByRole("button", { name: "Review import", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Import 0 workouts", exact: true }),
  ).toBeDisabled();
  await expect(page.locator(".import-summary > div").nth(1)).toContainText("1");
});

for (const width of [320, 390, 768, 1440])
  test(`all six training upgrades fit and remain accessible at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: width === 768 ? 1000 : 900 });
    await seed(page, true);
    await page.locator(".resume-banner").click();
    await workoutControl(page, "Focus mode");
    await expect(page.locator(".workout-exercise:visible")).toHaveCount(1);
    await quality(page, `${width}-focus`);
    await page.getByRole("button", { name: /^Show Bench Press:/ }).click();
    await page.getByLabel("Bench Press set 1 weight", { exact: true }).focus();
    await expect(
      page.getByLabel("Bench Press set 1 weight", { exact: true }),
    ).toBeFocused();
    await page.getByLabel("Bench Press set 1 weight", { exact: true }).blur();
    await quality(page, `${width}-active-set`);
    await page
      .locator(".workout-exercise:visible .exercise-cues > summary")
      .click();
    await page
      .locator(".workout-exercise:visible")
      .getByRole("button", { name: "Review targets", exact: true })
      .click();
    await quality(page, `${width}-targets`);
    await page
      .getByRole("button", { name: "Close dialog", exact: true })
      .click();
    await page
      .locator(".workout-exercise:visible")
      .getByRole("button", { name: "Plates", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Configure bar & plates", exact: true })
      .click();
    await quality(page, `${width}-plates`);
    await page
      .getByRole("button", { name: "Close dialog", exact: true })
      .click();
    await workoutControl(page, "Save & close");
    await navigate(page, "Progress");
    await quality(page, `${width}-goals`);
    await page.getByRole("button", { name: "Add goal", exact: true }).click();
    await quality(page, `${width}-goal-editor`);
    await page
      .getByRole("button", { name: "Close dialog", exact: true })
      .click();
    await navigate(page, "Routines");
    await page.locator(".routine-options > summary").first().click();
    await page
      .getByRole("button", { name: "Create a variation", exact: true })
      .click();
    await quality(page, `${width}-variations`);
    await page
      .getByRole("button", { name: "Close dialog", exact: true })
      .click();
    await navigate(page, "History");
    await historyAction(page, "Import history");
    await page
      .getByLabel("Workout history CSV", { exact: true })
      .setInputFiles({
        name: "workouts.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(HISTORY_TEMPLATE.replace("Bench Press", "V Squat")),
      });
    await page
      .getByRole("button", { name: "Review import", exact: true })
      .click();
    await quality(page, `${width}-import`);
    await page
      .getByLabel("Imported exercise 1 muscle", { exact: true })
      .selectOption("Quads");
    await expect(
      page.getByRole("button", { name: "Import 1 workout", exact: true }),
    ).toBeEnabled();
    await quality(page, `${width}-import-ready`);
  });
