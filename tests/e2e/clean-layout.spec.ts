import { visitSection } from "./app-navigation";
import { historyAction } from "./history-action";
import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { initialState } from "../../src/lib/exercises";
import { demoState, makeDraft } from "../../src/lib/training";

test("summary disclosures and paginated lists retain every result without changing training", async ({
  page,
  baseURL,
}) => {
  const origin = new URL(baseURL!).origin;
  await page.request.post("/api/auth/signup", {
    headers: { origin },
    data: {
      name: "Clean Layout Athlete",
      email: `clean-${randomUUID()}@replog.test`,
      password: "Clean-layout-test-2026",
    },
  });
  const remote = await (await page.request.get("/api/state")).json();
  const state = demoState(initialState());
  state.workouts[0].name = "Archive workout A";
  state.customExercises.push({
    id: "clean-finisher",
    name: "Zzz Custom Finisher",
    muscle: "Chest",
    equipment: "Cable",
    instructions: "",
    custom: true,
  });
  state.draft = makeDraft(state, state.routines[0].id);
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
  const before = (await (await page.request.get("/api/state")).json()).state;
  await expect(page.locator(".resume-banner")).toHaveCount(1);
  await mkdir("artifacts/clean-layout", { recursive: true });
  const heights: Record<string, number> = {};
  async function capture(name: string) {
    heights[name] = await page.evaluate(
      () => document.documentElement.scrollHeight,
    );
    await page.screenshot({
      path: `artifacts/clean-layout/390-${name}.png`,
      fullPage: true,
    });
  }
  await capture("overview");
  const summary = page.locator(".overview-summary");
  await expect(summary).not.toHaveAttribute("open", "");
  await summary.locator(":scope > summary").click();
  await expect(
    page.getByRole("heading", { name: "Weekly training volume", exact: true }),
  ).toBeVisible();
  heights.expandedOverview = await page.evaluate(
    () => document.documentElement.scrollHeight,
  );
  expect(heights.expandedOverview).toBeGreaterThan(heights.overview);
  await summary.locator(":scope > summary").click();
  await expect(
    page.getByRole("heading", { name: "Weekly training volume", exact: true }),
  ).not.toBeVisible();
  await page.locator(".steps-trend > summary").click();
  await expect(page.locator(".steps-bars")).toBeVisible();
  await page.locator(".steps-trend > summary").click();
  await visitSection(page, "Routines");
  await capture("routines");
  const card = page.locator(".routine-card").first();
  await expect(card.locator(".routine-preview")).not.toBeVisible();
  await card.locator(".routine-options > summary").click();
  await expect(card.locator(".routine-preview")).toBeVisible();
  await expect(card.getByRole("button", { name: /^Share / })).toBeVisible();
  await page
    .getByRole("button", { name: "Open navigation", exact: true })
    .click();
  await page
    .locator("#main-navigation")
    .getByRole("button", { name: "Exercises", exact: true })
    .click();
  await capture("exercises");
  await expect(page.locator(".library-exercise")).toHaveCount(6);
  const first = await page
    .locator(".library-exercise h3")
    .first()
    .textContent();
  const pages = page.getByRole("navigation", {
    name: "Exercise pages",
    exact: true,
  });
  await pages.getByRole("button", { name: "Next", exact: true }).click();
  await expect(pages).toContainText("7–12 of");
  expect(
    await page.locator(".library-exercise h3").first().textContent(),
  ).not.toBe(first);
  await page
    .getByLabel("Search movements", { exact: true })
    .fill("Zzz Custom Finisher");
  await expect(page.locator(".library-exercise")).toHaveCount(1);
  await expect(page.locator(".library-exercise")).toContainText(
    "Zzz Custom Finisher",
  );
  await page.getByLabel("Search movements", { exact: true }).fill("");
  await expect(pages).toContainText("1–6 of");
  await visitSection(page, "History");
  await capture("history");
  await historyAction(page, "All months");
  await expect(page.locator(".history-item")).toHaveCount(5);
  const history = page.getByRole("navigation", {
    name: "Workout history pages",
    exact: true,
  });
  await history.getByRole("button", { name: "Next", exact: true }).click();
  await expect(history).toContainText("6–10 of");
  await page
    .getByLabel("Search workout history", { exact: true })
    .fill("Archive workout A");
  await expect(page.locator(".history-item")).toHaveCount(1);
  await expect(page.locator(".history-item")).toContainText(
    "Archive workout A",
  );
  await page.getByLabel("Search workout history", { exact: true }).fill("");
  await expect(history).toContainText("1–5 of");
  const after = (await (await page.request.get("/api/state")).json()).state;
  expect(after).toEqual(before);
  await writeFile(
    "artifacts/clean-layout/heights.json",
    JSON.stringify(heights, null, 2),
  );
});
