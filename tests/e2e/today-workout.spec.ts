import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import type { Workout } from "../../src/lib/model";
import { makeDraft } from "../../src/lib/training";
import { normalizeUnits } from "../../src/lib/units";
import { planningFor } from "../../src/lib/planning";

test.use({
  browserName: process.env.MOBILE_ENGINE === "webkit" ? "webkit" : "chromium",
});
const headers = { origin: "http://127.0.0.1:3109" };
function session(date: Date, weight = 60): Workout {
  return {
    id: randomUUID(),
    name: "Upper body",
    routineId: "upper-a",
    notes: "",
    startedAt: new Date(date.getTime() - 1800000).toISOString(),
    completedAt: date.toISOString(),
    duration: 1800,
    exercises: [
      {
        exerciseId: "bench",
        notes: "",
        sets: Array.from({ length: 3 }, () => ({
          id: randomUUID(),
          weight,
          reps: 8,
          done: true,
          kind: "normal",
          rpe: null,
        })),
      },
    ],
  };
}

test("today's completed session replaces the next-session card and returns to the plan when corrected", async ({
  page,
}) => {
  await page.request.post("/api/auth/signup", {
    headers,
    data: {
      name: "Today Athlete",
      email: `today-${randomUUID()}@replog.test`,
      password: "Today-workout-test-2026",
    },
  });
  const remote = await (await page.request.get("/api/state")).json();
  const now = new Date(Date.now() - 1000),
    past = new Date(now);
  past.setDate(past.getDate() - 2);
  const state = normalizeUnits(remote.state);
  state.planning = planningFor(state, now);
  state.settings.reportUnit = "kg";
  state.workouts = [session(past)];
  expect(
    (
      await page.request.put("/api/state", {
        headers,
        data: { state, version: remote.version },
      })
    ).ok(),
  ).toBe(true);
  await page.goto("/");
  await expect(
    page.getByRole("region", { name: "Next session", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".sync-status")).toContainText(
    "Synced",
  );
  const saved = await (await page.request.get("/api/state")).json();
  const completed = session(now, 65);
  state.workouts.push(completed);
  expect(
    (
      await page.request.put("/api/state", {
        headers,
        data: { state, version: saved.version },
      })
    ).ok(),
  ).toBe(true);
  await page.reload();
  const summary = page.getByRole("region", {
    name: "Today's workout summary",
    exact: true,
  });
  await expect(summary).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Next session", exact: true }),
  ).toHaveCount(0);
  await expect(summary).toContainText("3 working sets");
  await expect(summary).toContainText("1,560 kg lifted");
  await expect(summary).toContainText("30 min total");
  await expect(summary).toContainText(
    "60 kg × 8 → 65 kg × 8 vs. last session.",
  );
  await mkdir("artifacts/today-workout", { recursive: true });
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const title = await summary.locator("h2").boundingBox();
    const check = await summary.locator(".session-card-icon").boundingBox();
    const label = await summary.locator(".session-card-label").boundingBox();
    const metrics = await summary
      .locator(".today-workout-metrics")
      .boundingBox();
    expect(check!.x + check!.width).toBeLessThan(title!.x);
    expect(
      Math.abs(check!.y + check!.height / 2 - title!.y - title!.height / 2),
    ).toBeLessThan(2);
    expect(Math.abs(metrics!.x - label!.x)).toBeLessThan(2);
    expect(Math.abs(metrics!.x - check!.x)).toBeLessThan(2);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    for (const theme of ["light", "dark"]) {
      await page.evaluate((theme) => {
        document.documentElement.dataset.theme = theme;
      }, theme);
      await page.screenshot({
        path: `artifacts/today-workout/${process.env.MOBILE_ENGINE ?? "chromium"}-${width}-${theme}-summary.png`,
      });
      if (width === 390) {
        const axe = await new AxeBuilder({ page })
          .include(".completed-session-card")
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
          .analyze();
        expect(axe.violations).toEqual([]);
      }
    }
  }
  await summary
    .getByRole("button", { name: "View workout", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText("Upper body");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  const after = await (await page.request.get("/api/state")).json();
  expect(after.state).toEqual(state);
  completed.startedAt = state.workouts[0].startedAt;
  completed.completedAt = state.workouts[0].completedAt;
  expect(
    (
      await page.request.put("/api/state", {
        headers,
        data: { state, version: after.version },
      })
    ).ok(),
  ).toBe(true);
  await page.reload();
  await expect(summary).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "Next session", exact: true }),
  ).toBeVisible();
});

test("multiple completed sessions remain primary while a separate live draft can be resumed", async ({
  page,
}) => {
  await page.request.post("/api/auth/signup", {
    headers,
    data: {
      name: "Two Session Athlete",
      email: `two-${randomUUID()}@replog.test`,
      password: "Today-workout-test-2026",
    },
  });
  const remote = await (await page.request.get("/api/state")).json(),
    state = remote.state;
  const now = new Date(Date.now() - 1000);
  const today = session(now),
    cardio = session(now);
  cardio.name = "Evening cardio";
  cardio.exercises = [
    {
      exerciseId: "treadmill",
      tracking: "cardio",
      notes: "",
      sets: [
        {
          id: randomUUID(),
          weight: 0,
          reps: 0,
          done: true,
          kind: "normal",
          rpe: null,
          duration: 1200,
          distance: 3,
        },
      ],
    },
  ];
  state.workouts = [today, cardio, session(now)];
  state.workouts[2].sample = true;
  state.draft = makeDraft(state, state.routines[0].id);
  expect(
    (
      await page.request.put("/api/state", {
        headers,
        data: { state, version: remote.version },
      })
    ).ok(),
  ).toBe(true);
  await page.goto("/");
  const summary = page.getByRole("region", {
    name: "Today's workout summary",
    exact: true,
  });
  await expect(summary).toContainText("2 workouts completed today");
  await expect(summary).toContainText("20 min cardio");
  await expect(summary).toContainText("2 exercises");
  await expect(
    page.getByRole("region", { name: "Workout in progress", exact: true }),
  ).toHaveCount(0);
  await summary
    .getByRole("button", { name: "Resume workout in progress", exact: true })
    .click();
  await expect(page.locator(".workout-sticky-header")).toBeVisible();
  expect(
    (await (await page.request.get("/api/state")).json()).state.draft.id,
  ).toBe(state.draft.id);
});
