import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { initialState } from "../../src/lib/exercises";
import { normalizeUnits } from "../../src/lib/units";
import { localDate } from "../../src/lib/training";
import { addDays } from "../../src/lib/planning";
import type { WorkoutExercise } from "../../src/lib/model";

test.use({
  browserName: process.env.MOBILE_ENGINE === "webkit" ? "webkit" : "chromium",
  hasTouch: true,
});
const origin = `http://${process.env.E2E_HOST ?? "127.0.0.1"}:3109`;
function entry(id: string, reps: number): WorkoutExercise {
  return {
    exerciseId: id,
    notes: "Session notes to review",
    sets: Array.from({ length: 3 }, () => ({
      id: randomUUID(),
      weight: 60,
      reps,
      rpe: 8,
      kind: "normal",
      done: true,
    })),
  };
}
async function seed(page: Page, mode = "history") {
  const response = await page.request.post("/api/auth/signup", {
    headers: { origin },
    data: {
      name: "Focus Athlete",
      email: `focus-${randomUUID()}@replog.test`,
      password: "RepLog-test-password-2026",
    },
  });
  expect(response.ok()).toBe(true);
  const remote = await (await page.request.get("/api/state")).json();
  const state = normalizeUnits(initialState());
  state.settings.unit = "lb";
  state.settings.reportUnit = "kg";
  const target = (exerciseId: string) => ({
    exerciseId,
    sets: 3,
    repMin: 8,
    repMax: 12,
    rest: 0,
    notes: "",
  });
  state.routines = [
    {
      ...state.routines[0],
      exercises: [target("bench"), target("row"), target("incline-db")],
    },
    {
      ...state.routines[0],
      id: "accessories",
      name: "Calves & forearms",
      exercises: [target("calf"), target("db-wrist-curl")],
    },
  ];
  if (mode === "history")
    state.workouts = [22, 15, 8, 1].map((ago, i) => {
      const date = addDays(localDate(), -ago);
      return {
        id: randomUUID(),
        name: "Upper Body A",
        routineId: "upper-a",
        startedAt: new Date(date + "T09:00:00").toISOString(),
        completedAt: new Date(date + "T10:00:00").toISOString(),
        duration: 3600,
        notes: "Session notes to review",
        exercises: [
          entry("bench", 10 - i),
          entry("row", 6 + i),
          ...(i === 3 ? [entry("incline-db", 12)] : []),
        ],
      };
    });
  if (mode === "steps") {
    state.settings.dailyStepGoal = 10000;
    state.dailySteps = Array.from({ length: 7 }, (_, i) => ({
      date: addDays(localDate(), -i),
      steps: 3000,
    }));
  }
  expect(
    (
      await page.request.put("/api/state", {
        headers: { origin },
        data: { state, version: remote.version },
      })
    ).ok(),
  ).toBe(true);
  await page.goto("/");
  await page
    .getByRole("button", { name: "Training insights", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Review plan & evidence", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Where to focus", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Your training insights" }),
  ).toBeVisible();
  return state;
}

test("focus links explain priorities, preserve the selected period and preview without changing saved training", async ({
  page,
}) => {
  const before = await seed(page);
  await expect(
    page.getByRole("button", { name: "Where to focus", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".focus-finding")).toHaveCount(3);
  await expect(page.locator(".focus-finding").first()).toContainText(
    "Review Bench Press before adding load",
  );
  await expect(page.locator(".focus-finding").first()).toContainText(
    "27 to 24 to 21",
  );
  await expect(page.locator(".focus-wins")).toContainText("+6 total reps");
  await page.getByRole("combobox", { name: "Focus period" }).selectOption("56");
  await page.locator(".focus-evidence > summary").first().click();
  await expect(page.locator(".focus-evidence").first()).toContainText(
    "3 comparable training days",
  );
  await expect(page.locator(".focus-finding").first()).toContainText("60 kg");
  await page.locator(".focus-log-links button").first().click();
  await expect(page.getByRole("dialog")).toContainText(
    "Session notes to review",
  );
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await expect(
    page.getByRole("combobox", { name: "Focus period" }),
  ).toHaveValue("56");
  await expect(
    page.getByRole("button", { name: "Where to focus", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.locator(".focus-breakdown > summary").click();
  await expect(page.locator(".focus-week-chart li")).toHaveCount(8);
  for (const muscle of ["Calves", "Forearms"]) {
    const row = page
      .locator(".focus-muscle-list li")
      .filter({ hasText: muscle });
    await expect(row).toContainText("In your plan");
    await expect(row.locator("strong")).toContainText("0");
  }
  await page
    .locator(".focus-finding")
    .first()
    .getByRole("button", { name: "Review next workout" })
    .click();
  await expect(
    page.getByRole("button", { name: "Next workout", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("combobox", { name: "Routine", exact: true }),
  ).toHaveValue("upper-a");
  await expect(
    page.getByRole("radio", { name: "My saved routine" }),
  ).toBeChecked();
  expect((await (await page.request.get("/api/state")).json()).state).toEqual(
    before,
  );
});

test("empty history offers a real first log and step priorities open the step breakdown", async ({
  page,
}) => {
  await seed(page, "empty");
  await expect(page.locator(".focus-empty")).toContainText(
    "Start with a real workout",
  );
  await expect(page.locator(".focus-finding")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Log a workout", exact: true })
    .click();
  await expect(page.locator(".manual-entry-mode")).toBeVisible();
  await page.context().clearCookies();
  await seed(page, "steps");
  await expect(page.locator(".focus-finding")).toContainText(
    "0 of 7 logged days",
  );
  await page
    .getByRole("button", { name: "Open step insights", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Daily steps", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("tab", { name: "Trends & insights", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
});

for (const width of [320, 390, 768, 1440]) {
  test(`focus is readable, accessible and contained at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await seed(page);
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    await mkdir("artifacts/focus-insights", { recursive: true });
    await page.screenshot({
      path: `artifacts/focus-insights/${process.env.MOBILE_ENGINE ?? "chromium"}-${width}.png`,
    });
    await page
      .getByRole("combobox", { name: "Focus period" })
      .selectOption("84");
    await page.locator(".focus-breakdown > summary").click();
    await expect(page.locator(".focus-week-chart li")).toHaveCount(12);
    expect(
      await page
        .locator(".focus-week-chart")
        .evaluate((chart) => chart.scrollWidth <= chart.clientWidth + 1),
    ).toBe(true);
    const bounds = await page.evaluate(() => {
      const dialog = document.querySelector("dialog[open]")!;
      const r = dialog.getBoundingClientRect();
      return {
        ...(dialog.scrollWidth > dialog.clientWidth + 1
          ? {
              outliers: [...dialog.querySelectorAll("*")]
                .filter((el) => {
                  const box = el.getBoundingClientRect();
                  return (
                    box.right > r.right &&
                    getComputedStyle(el).position !== "absolute"
                  );
                })
                .map((el) => ({
                  tag: el.tagName,
                  cls: el.className,
                  width: el.getBoundingClientRect().width,
                  right: el.getBoundingClientRect().right,
                  scroll: el.scrollWidth,
                  client: el.clientWidth,
                }))
                .slice(0, 20),
            }
          : {}),
        pageOverflow: document.documentElement.scrollWidth > innerWidth,
        dialogOverflow: dialog.scrollWidth > dialog.clientWidth + 1,
        clipped:
          r.left < 0 ||
          r.right > innerWidth ||
          r.top < 0 ||
          r.bottom > innerHeight,
      };
    });
    expect(bounds).toEqual({
      pageOverflow: false,
      dialogOverflow: false,
      clipped: false,
    });
    await page.locator(".focus-breakdown").scrollIntoViewIfNeeded();
    await page.screenshot({
      path: `artifacts/focus-insights/${process.env.MOBILE_ENGINE ?? "chromium"}-${width}-breakdown.png`,
    });
  });
}
