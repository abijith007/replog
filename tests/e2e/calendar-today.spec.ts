import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
test.use({
  browserName: process.env.MOBILE_ENGINE === "webkit" ? "webkit" : "chromium",
});
async function visibleToday(page: Page) {
  await expect
    .poll(async () =>
      page
        .locator('.training-calendar [aria-current="date"]')
        .evaluate((day) => {
          const card = day.getBoundingClientRect();
          const strip = day.parentElement!.getBoundingClientRect();
          return card.left >= strip.left - 1 && card.right <= strip.right + 1;
        }),
    )
    .toBe(true);
}
test("calendar opens on today, preserves manual scrolling and returns to today after browsing weeks", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(new Date("2026-10-23T12:00:00-06:00"));
  const origin = `http://${process.env.E2E_HOST ?? "127.0.0.1"}:3109`;
  expect(
    (
      await page.request.post("/api/auth/signup", {
        headers: { origin },
        data: {
          email: `calendar-${randomUUID()}@replog.test`,
          name: "Calendar Athlete",
          password: "RepLog-test-password-2026",
        },
      })
    ).ok(),
  ).toBe(true);
  await page.goto("/");
  await expect(page.locator(".training-calendar")).toBeVisible();
  await visibleToday(page);
  await expect(page.locator(".week-day").first()).toHaveAttribute(
    "title",
    "Sunday, October 18, 2026",
  );
  await expect(page.locator(".week-day").last()).toHaveAttribute(
    "title",
    "Saturday, October 24, 2026",
  );
  expect(
    await page.locator(".week-grid").evaluate((grid) => grid.scrollLeft),
  ).toBeGreaterThan(0);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await page
    .locator(".week-grid")
    .evaluate((grid) => grid.scrollTo({ left: 0, behavior: "instant" }));
  await expect
    .poll(() => page.locator(".week-grid").evaluate((grid) => grid.scrollLeft))
    .toBe(0);
  await page
    .getByRole("button", { name: "Edit weekly plan", exact: true })
    .click();
  await expect(page.locator(".weekly-day-name strong")).toHaveText([
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ]);
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  expect(
    await page.locator(".week-grid").evaluate((grid) => grid.scrollLeft),
  ).toBe(0);
  await page
    .getByRole("button", { name: "Next training week", exact: true })
    .click();
  await expect(page.locator(".week-grid")).not.toContainText("TODAY");
  await expect
    .poll(() => page.locator(".week-grid").evaluate((grid) => grid.scrollLeft))
    .toBe(0);
  await page
    .locator(".calendar-controls")
    .getByRole("button", { name: "Today", exact: true })
    .click();
  await visibleToday(page);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await visibleToday(page);
  await page.setViewportSize({ width: 320, height: 844 });
  await visibleToday(page);
  await page.reload();
  await visibleToday(page);
});

test("Sunday begins the calendar and muscle week; History aligns dates under Sunday", async ({
  page,
}) => {
  const { initialState } = await import("../../src/lib/exercises");
  const { createWorkoutExercise } = await import("../../src/lib/training");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(new Date("2026-10-25T18:00:00Z"));
  const origin = `http://${process.env.E2E_HOST ?? "127.0.0.1"}:3109`;
  const signup = await page.request.post("/api/auth/signup", {
    headers: { origin },
    data: {
      email: `sunday-${randomUUID()}@replog.test`,
      name: "Sunday Athlete",
      password: "RepLog-test-password-2026",
    },
  });
  expect(signup.ok()).toBe(true);
  const remote = await (await page.request.get("/api/state")).json();
  const state = initialState();
  state.workouts = [24, 25, 26].map((day) => {
    const exercise = createWorkoutExercise(state, "bench");
    exercise.sets = [
      {
        id: randomUUID(),
        weight: 50,
        reps: 8,
        done: true,
        kind: "normal",
        rpe: null,
      },
    ];
    return {
      id: randomUUID(),
      name: "Upper",
      routineId: null,
      notes: "",
      startedAt: `2026-10-${day}T15:00:00Z`,
      completedAt: `2026-10-${day}T16:00:00Z`,
      duration: 3600,
      exercises: [exercise],
    };
  });
  expect(
    (
      await page.request.put("/api/state", {
        headers: { origin },
        data: { state, version: remote.version },
      })
    ).ok(),
  ).toBe(true);
  await page.goto("/");
  await expect(page.locator(".week-day").first()).toHaveAttribute(
    "title",
    "Sunday, October 25, 2026",
  );
  await expect(page.locator(".week-day").last()).toHaveAttribute(
    "title",
    "Saturday, October 31, 2026",
  );
  await visibleToday(page);
  await page.locator(".overview-summary > summary").click();
  const muscles = page.locator(".muscles-card");
  await expect(muscles).toContainText("Sun–Sat");
  await expect(
    muscles.getByRole("button", {
      name: "Chest, 1 working set this week",
      exact: true,
    }),
  ).toBeVisible();
  await expect(muscles.getByLabel("Explore a muscle")).toHaveCount(0);
  await page
    .locator(".bottom-nav")
    .getByRole("button", { name: "History", exact: true })
    .click();
  await page.locator(".history-calendar > summary").click();
  await expect(page.locator(".calendar-label")).toHaveText([
    "S",
    "M",
    "T",
    "W",
    "T",
    "F",
    "S",
  ]);
  // October 1, 2026 is Thursday, so four blank cells follow the seven headings.
  await expect(
    page.locator(".calendar-grid > span:not(.calendar-label)"),
  ).toHaveCount(4);
  await expect(page.locator(".calendar-grid > button").first()).toHaveText("1");
});
