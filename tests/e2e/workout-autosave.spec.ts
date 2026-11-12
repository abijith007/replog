import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { initialState } from "../../src/lib/exercises";
import { makeDraft } from "../../src/lib/training";
import { normalizeUnits } from "../../src/lib/units";
import type { AppState } from "../../src/lib/model";

test.use({
  browserName: process.env.MOBILE_ENGINE === "webkit" ? "webkit" : "chromium",
  // Intercept requests directly for the lost-response test in both engines.
  // Service-worker offline recovery is exercised in enhancements.spec.ts.
  serviceWorkers: "block",
});

async function remote(page: Page): Promise<AppState> {
  return (await (await page.request.get("/api/state")).json()).state;
}

async function seed(page: Page, empty = false) {
  const origin = `http://${process.env.E2E_HOST ?? "127.0.0.1"}:3109`;
  const signup = await page.request.post("/api/auth/signup", {
    headers: { origin },
    data: {
      name: "Autosave Athlete",
      email: `autosave-${randomUUID()}@replog.test`,
      password: "Autosave-workout-test-2026",
    },
  });
  expect(signup.ok()).toBe(true);
  const current = await (await page.request.get("/api/state")).json();
  const state = normalizeUnits(initialState());
  state.routines[0].name = "Push";
  state.routines[0].exercises = empty
    ? []
    : state.routines[0].exercises.slice(0, 1);
  state.draft = makeDraft(state, state.routines[0].id);
  expect(
    (
      await page.request.put("/api/state", {
        headers: { origin },
        data: { state, version: current.version },
      })
    ).ok(),
  ).toBe(true);
  await page.goto("/");
  await expect(page.locator(".sync-status")).toContainText("Synced");
  return state;
}

test("exercise additions and focused input changes autosave and resume without finishing", async ({
  page,
}) => {
  const before = await seed(page, true);
  await page.locator(".resume-banner").click();
  await page.locator(".session-suggestions > .suggestions-toggle").click();
  await page
    .getByRole("button", { name: "Add suggested Bench Press", exact: true })
    .click();
  await expect(page.locator(".workout-save-status")).toHaveText("Saved");
  expect((await remote(page)).draft?.exercises).toHaveLength(1);
  await page
    .getByLabel("Bench Press set 1 weight", { exact: true })
    .fill("42.5");
  const reps = page.getByLabel("Bench Press set 1 reps", { exact: true });
  await reps.fill("9");
  await expect(reps).toBeFocused();
  await expect(page.locator(".workout-save-status")).toHaveText("Saved");
  const saved = await remote(page);
  expect(saved.draft?.exercises[0].sets[0]).toMatchObject({
    weight: 42.5,
    reps: 9,
  });
  expect(saved.workouts).toEqual(before.workouts);
  expect(saved.routines).toEqual(before.routines);
  await page.reload();
  await page.locator(".resume-banner").click();
  await expect(
    page.getByLabel("Bench Press set 1 weight", { exact: true }),
  ).toHaveValue("42.5");
  await expect(
    page.getByLabel("Bench Press set 1 reps", { exact: true }),
  ).toHaveValue("9");
  await page
    .getByRole("button", { name: "Remove Bench Press", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Remove exercise and sets", exact: true })
    .click();
  await expect(page.locator(".workout-save-status")).toHaveText("Saved");
  expect((await remote(page)).draft?.exercises).toHaveLength(0);
});

test("an accepted save with a lost response resumes without a false conflict", async ({
  page,
}) => {
  await seed(page);
  await page.locator(".resume-banner").click();
  await page.route("**/api/state", async (route) => {
    if (route.request().method() !== "PUT") return route.continue();
    await route.fetch();
    await route.abort("failed");
  });
  await page
    .getByLabel("Bench Press set 1 weight", { exact: true })
    .fill("67.5");
  await expect(page.locator(".workout-save-status")).toContainText(
    "Saved on device",
  );
  await page.unroute("**/api/state");
  await page.reload();
  await expect(page.locator(".sync-status")).toContainText("Synced");
  await expect(
    page.getByRole("dialog", { name: "Choose which changes to keep" }),
  ).toHaveCount(0);
  await page.locator(".resume-banner").click();
  await expect(
    page.getByLabel("Bench Press set 1 weight", { exact: true }),
  ).toHaveValue("67.5");
});

for (const event of ["visibilitychange", "pagehide"] as const) {
  test(`${event} saves before the typing debounce fires`, async ({ page }) => {
    await seed(page);
    await page.locator(".resume-banner").click();
    await page.clock.install();
    await page.clock.pauseAt(new Date());
    await page
      .getByLabel("Bench Press set 1 weight", { exact: true })
      .fill("88.5");
    const sent = page.waitForRequest(
      (request) =>
        request.method() === "PUT" && request.url().endsWith("/api/state"),
    );
    await page.evaluate((event) => {
      if (event === "visibilitychange") {
        Object.defineProperty(document, "visibilityState", {
          value: "hidden",
          configurable: true,
        });
        document.dispatchEvent(new Event(event));
      } else window.dispatchEvent(new Event(event));
    }, event);
    expect(
      (await sent).postDataJSON().state.draft.exercises[0].sets[0].weight,
    ).toBe(88.5);
    await expect
      .poll(async () => (await remote(page)).draft?.exercises[0].sets[0].weight)
      .toBe(88.5);
  });
}

test("completed-workout entry autosaves a draft while keeping the live workout", async ({
  page,
}) => {
  const before = await seed(page);
  await page
    .getByRole("button", { name: /^Log (?:completed )?workout$/ })
    .click();
  await page
    .getByLabel("Routine for completed workout", { exact: true })
    .selectOption(before.routines[0].id);
  await page.getByLabel("Bench Press set 1 weight", { exact: true }).fill("50");
  await page.getByLabel("Bench Press set 1 reps", { exact: true }).fill("12");
  await expect(page.locator(".workout-save-status")).toHaveText("Saved");
  const saved = await remote(page);
  expect(saved.manualDraft?.exercises[0].sets[0]).toMatchObject({
    weight: 50,
    reps: 12,
  });
  expect(saved.draft).toEqual(before.draft);
  expect(saved.workouts).toEqual(before.workouts);
  await page.reload();
  await page
    .getByRole("button", { name: /^Continue (?:workout )?entry$/ })
    .click();
  await expect(
    page.getByLabel("Bench Press set 1 reps", { exact: true }),
  ).toHaveValue("12");
});
