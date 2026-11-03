import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { initialState } from "../../src/lib/exercises";
import { fillScreenshotRoutines } from "../../src/lib/routine-lineups";
import { createManualDraft } from "../../src/lib/manual-workouts";
import { visitSection } from "./app-navigation";
test.use({
  browserName: process.env.MOBILE_ENGINE === "webkit" ? "webkit" : "chromium",
});
const headers = { origin: "http://127.0.0.1:3109" };
test("distinct movement visuals and supplied routine targets work on phones; side planks log actual seconds", async ({
  page,
}) => {
  test.setTimeout(120000);
  await page.request.post("/api/auth/signup", {
    headers,
    data: {
      name: "Routine Import Athlete",
      email: `lineups-${randomUUID()}@replog.test`,
      password: "Routine-import-test-2026",
    },
  });
  const remote = await (await page.request.get("/api/state")).json();
  const s = initialState();
  s.routines = ["Push", "Pull", "Legs", "Upper", "Lower"].map((name, i) => ({
    ...structuredClone(s.routines[0]),
    id: `routine-${i}`,
    name,
    days: [i],
    exercises: [],
  }));
  const prepared = fillScreenshotRoutines(s);
  prepared.manualDraft = createManualDraft(prepared);
  prepared.manualDraft.notes = "Keep this entry";
  expect(
    (
      await page.request.put("/api/state", {
        headers,
        data: { state: prepared, version: remote.version },
      })
    ).ok(),
  ).toBe(true);
  await page.goto("/");
  await visitSection(page, "Exercises");
  const grid = page.locator(".exercise-grid");
  const kinds = await grid
    .locator("[data-exercise-visual]")
    .evaluateAll((nodes) =>
      nodes.map((n) => n.getAttribute("data-exercise-visual")),
    );
  expect(new Set(kinds).size).toBeGreaterThanOrEqual(5);
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const theme of ["light", "dark"]) {
      await page.evaluate(
        (value) => (document.documentElement.dataset.theme = value),
        theme,
      );
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      expect(
        (
          await new AxeBuilder({ page })
            .include(".exercise-grid")
            .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
            .analyze()
        ).violations,
      ).toEqual([]);
      await grid.screenshot({
        path: `artifacts/exercise-visuals/${process.env.MOBILE_ENGINE ?? "chromium"}-${width}-${theme}-library.png`,
      });
    }
  }
  await page.setViewportSize({ width: 390, height: 900 });
  await visitSection(page, "Routines");
  const lower = page
    .locator(".routine-card")
    .filter({ has: page.getByRole("heading", { name: "Lower", exact: true }) });
  await lower
    .getByRole("button", { name: "Start routine", exact: true })
    .click();
  const hold = page.locator("#movement-replog-side-plank");
  await expect(hold.locator(".timed-hold-table")).toBeVisible();
  await expect(hold).toContainText("20–40 seconds");
  await expect(hold.locator(".set-row")).toHaveCount(0);
  await expect(hold.getByLabel(/distance/)).toHaveCount(0);
  for (let i = 1; i <= 4; i++) {
    const input = hold.getByLabel(`Side Plank hold ${i} seconds`, {
      exact: true,
    });
    await expect(input).toHaveValue("");
    await input.fill(String(20 + i * 5));
  }
  await page
    .getByRole("button", { name: "Finish workout", exact: true })
    .click();
  await expect(page.locator(".sync-status")).toContainText(
    "Synced",
  );
  const after = (await (await page.request.get("/api/state")).json()).state;
  expect(after.workouts).toHaveLength(1);
  const saved = after.workouts[0].exercises.find(
    (e: { exerciseId: string }) => e.exerciseId === "replog-side-plank",
  );
  expect(saved.sets.map((row: { duration: number }) => row.duration)).toEqual([
    25, 30, 35, 40,
  ]);
  expect(
    saved.sets.every(
      (row: { done: boolean; weight: number; reps: number }) =>
        row.done && row.weight === 0 && row.reps === 1,
    ),
  ).toBe(true);
  expect(after.routines).toEqual(prepared.routines);
  expect(after.manualDraft).toEqual(prepared.manualDraft);
  await expect(page.getByRole("dialog")).toContainText("Workout saved");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await visitSection(page, "History");
  await page.locator(".history-item .workout-feed-open").first().click();
  await expect(page.getByRole("dialog")).toContainText("25 sec hold");
  await expect(page.getByRole("dialog")).toContainText("40 sec hold");
});
