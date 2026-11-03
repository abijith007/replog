import { visitSection } from "./app-navigation";
import { historyAction } from "./history-action";
import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { localDate, makeDraft } from "../../src/lib/training";
import { datePlus } from "../../src/lib/programs";
const origin = "http://127.0.0.1:3109";
test.use({
  browserName: process.env.MOBILE_ENGINE === "webkit" ? "webkit" : "chromium",
  hasTouch: true,
});
async function seed(page: Page) {
  await page.request.post("/api/auth/signup", {
    headers: { origin },
    data: {
      name: "Step Athlete",
      email: `steps-${randomUUID()}@replog.test`,
      password: "Steps-browser-test-2026",
    },
  });
  await page.goto("/");
  await expect(page.locator(".sync-status")).toContainText("Synced");
  return (await (await page.request.get("/api/state")).json()).state;
}
async function saved(page: Page) {
  await expect(page.locator(".sync-status")).toContainText("Synced");
}
async function open(page: Page) {
  await page
    .locator(".daily-steps-card")
    .getByRole("button", { name: /^(Log|Edit) steps$/ })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.locator("summary", { hasText: /^Daily goal$/ }).click();
  await dialog.locator("summary", { hasText: /^Step history$/ }).click();
  return dialog;
}

test("step history uses compact numbered pagination with direct jumps and clear boundaries", async ({
  page,
}) => {
  await seed(page);
  const remote = await (await page.request.get("/api/state")).json();
  const today = localDate();
  const state = {
    ...remote.state,
    dailySteps: Array.from({ length: 24 }, (_, i) => ({
      date: datePlus(today, -i),
      steps: 17000 + i,
    })),
  };
  expect(
    (
      await page.request.put("/api/state", {
        headers: { origin },
        data: { state, version: remote.version },
      })
    ).ok(),
  ).toBe(true);
  await page.reload();
  const dialog = await open(page);
  const pages = dialog.getByRole("navigation", { name: "Step history pages" });
  await mkdir("artifacts/history-pagination", { recursive: true });
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(
      pages.getByRole("button", { name: "Page 1", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await expect(
      pages.getByRole("button", { name: "Previous", exact: true }),
    ).toBeDisabled();
    await expect(
      pages.locator(".pagination-numbers button:visible"),
    ).toHaveCount(width <= 760 ? 3 : 5);
    await pages.getByRole("button", { name: "Page 3", exact: true }).click();
    await expect(pages.getByRole("status")).toHaveText("11–15 of 24");
    await expect(
      dialog.getByRole("button", {
        name: `Edit steps for ${datePlus(today, -10)}`,
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      pages.getByRole("button", { name: "Page 3", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await pages.getByRole("button", { name: "Next", exact: true }).click();
    await pages.getByRole("button", { name: "Page 5", exact: true }).click();
    await expect(pages.getByRole("status")).toHaveText("21–24 of 24");
    await expect(dialog.locator(".steps-history-row")).toHaveCount(4);
    await expect(
      pages.getByRole("button", { name: "Next", exact: true }),
    ).toBeDisabled();
    const sizes = await pages.locator("button:visible").evaluateAll((buttons) =>
      buttons.map((button) => {
        const box = button.getBoundingClientRect();
        return { width: box.width, height: box.height };
      }),
    );
    expect(sizes.every((box) => box.width >= 44 && box.height >= 44)).toBe(
      true,
    );
    expect(
      await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    await pages.screenshot({
      path: `artifacts/history-pagination/${process.env.MOBILE_ENGINE ?? "chromium"}-${width}.png`,
    });
    while (
      await pages
        .getByRole("button", { name: "Previous", exact: true })
        .isEnabled()
    ) {
      await pages
        .getByRole("button", { name: "Previous", exact: true })
        .click();
    }
  }
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
  expect((await (await page.request.get("/api/state")).json()).state).toEqual(
    state,
  );
});

test("History defaults to this month and opens step history for date-specific corrections", async ({
  page,
}) => {
  await seed(page);
  const snapshot = await (await page.request.get("/api/state")).json();
  const today = localDate(),
    month = today.slice(0, 7);
  const previous = new Date();
  previous.setDate(1);
  previous.setMonth(previous.getMonth() - 1);
  const priorDate = previous.toISOString();
  const draft = makeDraft(snapshot.state, snapshot.state.routines[0].id);
  const workout = (id: string, name: string, date: string) => ({
    ...draft,
    id,
    name,
    startedAt: date,
    completedAt: date,
    duration: 60,
    exercises: draft.exercises.slice(0, 1).map((e) => ({
      ...e,
      sets: e.sets
        .slice(0, 1)
        .map((s) => ({ ...s, weight: 50, reps: 8, done: true })),
    })),
  });
  const state = {
    ...snapshot.state,
    workouts: [
      workout(
        "current-month",
        "Current month workout",
        new Date().toISOString(),
      ),
      workout("prior-month", "Previous month workout", priorDate),
    ],
    dailySteps: Array.from({ length: 8 }, (_, i) => ({
      date: datePlus(today, -i),
      steps: 10000 + i,
    })),
  };
  expect(
    (
      await page.request.put("/api/state", {
        headers: { origin },
        data: { state, version: snapshot.version },
      })
    ).ok(),
  ).toBe(true);
  await page.reload();
  await visitSection(page, "History");
  const monthFilter = page.getByLabel("Filter workouts by month", {
    exact: true,
  });
  await expect(monthFilter).toHaveValue(month);
  await expect(page.locator(".history-item")).toHaveCount(1);
  await expect(page.locator(".history-item")).toContainText(
    "Current month workout",
  );
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(
      page.getByRole("button", { name: "Step history", exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    if (width <= 760) {
      await expect(
        page.getByRole("heading", { name: "History", exact: true }),
      ).toBeVisible();
      const header = (await page.locator(".history-intro").boundingBox())!;
      expect(header.height).toBeLessThanOrEqual(48);
      expect(
        (await page.locator(".history-item").first().boundingBox())!.y,
      ).toBeLessThanOrEqual(260);
      await page
        .getByRole("button", { name: "More history actions", exact: true })
        .click();
      await expect(
        page.getByRole("dialog", { name: "History actions" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Import history", exact: true }),
      ).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
    }
    await page.screenshot({
      path: `artifacts/daily-steps/${process.env.MOBILE_ENGINE ?? "chromium"}-${width}-compact-history.png`,
    });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Step history", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator(".steps-history")).toBeInViewport();
  await expect(dialog.locator(".steps-history-row")).toHaveCount(5);
  const editedDate = datePlus(today, -2);
  await dialog
    .getByRole("button", { name: `Edit steps for ${editedDate}`, exact: true })
    .click();
  await expect(dialog.getByLabel("Date", { exact: true })).toHaveValue(
    editedDate,
  );
  await expect(dialog.getByLabel("Date", { exact: true })).toBeInViewport();
  await expect(dialog.getByLabel("Total steps", { exact: true })).toHaveValue(
    "10,002",
  );
  await dialog.getByLabel("Total steps", { exact: true }).fill("12345");
  await dialog
    .getByRole("button", { name: "Update steps", exact: true })
    .click();
  await expect(dialog.locator(".steps-save-notice")).toContainText("12,345");
  await dialog.screenshot({
    path: `artifacts/daily-steps/${process.env.MOBILE_ENGINE ?? "chromium"}-history-edit.png`,
  });
  await dialog
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await saved(page);
  await expect(monthFilter).toHaveValue(month);
  await historyAction(page, "All months");
  await expect(monthFilter).toHaveValue("");
  await expect(page.locator(".history-item")).toHaveCount(2);
  await monthFilter.fill(localDate(previous).slice(0, 7));
  await expect(page.locator(".history-item")).toHaveCount(1);
  await expect(page.locator(".history-item")).toContainText(
    "Previous month workout",
  );
  const after = (await (await page.request.get("/api/state")).json()).state;
  expect(after.workouts).toEqual(state.workouts);
  expect(after.dailySteps).toHaveLength(8);
  expect(
    after.dailySteps.find((row: { date: string }) => row.date === editedDate)
      .steps,
  ).toBe(12345);
});

test("daily totals support corrections, backdating, zero, goals, deletion and backups", async ({
  page,
}) => {
  const before = await seed(page),
    today = localDate(),
    yesterday = datePlus(today, -1);
  const shortcut = page.getByRole("button", { name: /^Log today's steps/ });
  await expect(shortcut).toBeInViewport();
  await shortcut.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Date", { exact: true })).toHaveValue(today);
  const total = dialog.getByLabel("Total steps", { exact: true });
  await total.pressSequentially("12649");
  await expect(total).toHaveValue("12,649");
  await total.evaluate((element: HTMLInputElement) =>
    element.setSelectionRange(2, 2),
  );
  await total.press("0");
  await expect(total).toHaveValue("120,649");
  await total.press("Backspace");
  await expect(total).toHaveValue("12,649");
  await total.fill("200,001");
  await expect
    .poll(() =>
      total.evaluate((element: HTMLInputElement) => element.checkValidity()),
    )
    .toBe(false);
  await total.fill("");
  await expect
    .poll(() =>
      total.evaluate((element: HTMLInputElement) => element.checkValidity()),
    )
    .toBe(false);
  await total.fill("9,100");
  await expect(total).toHaveValue("9,100");
  await dialog.getByRole("button", { name: "Save steps", exact: true }).click();
  await expect(dialog.getByRole("status")).toContainText("9,100");
  await dialog.getByLabel("Total steps", { exact: true }).fill("9500");
  await dialog
    .getByRole("button", { name: "Update steps", exact: true })
    .click();
  await dialog.getByLabel("Date", { exact: true }).fill(yesterday);
  await expect(dialog.getByLabel("Total steps", { exact: true })).toHaveValue(
    "",
  );
  await dialog.getByLabel("Total steps", { exact: true }).fill("0");
  await dialog.getByRole("button", { name: "Save steps", exact: true }).click();
  await dialog.locator("summary", { hasText: /^Daily goal$/ }).click();
  await dialog.getByLabel("Daily step goal", { exact: true }).fill("10000");
  await expect(
    dialog.getByLabel("Daily step goal", { exact: true }),
  ).toHaveValue("10,000");
  await dialog.getByRole("button", { name: "Save goal", exact: true }).click();
  await dialog
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await saved(page);
  const editToday = page.getByRole("button", { name: /^Edit today's steps/ });
  await expect(editToday).toContainText("9,500");
  await editToday.click();
  await expect(dialog.getByLabel("Date", { exact: true })).toHaveValue(today);
  await expect(dialog.getByLabel("Total steps", { exact: true })).toHaveValue(
    "9,500",
  );
  await dialog
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  const card = page.locator(".daily-steps-card");
  await expect(card.locator(".steps-summary-values")).toContainText("4,750");
  await expect(card.locator(".steps-summary-values")).toContainText(
    "2 days logged",
  );
  await expect(card).toContainText("500 to goal");
  await page.reload();
  await expect(card).toContainText("9,500");
  const after = (await (await page.request.get("/api/state")).json()).state;
  expect(after.dailySteps).toEqual([
    { date: yesterday, steps: 0 },
    { date: today, steps: 9500 },
  ]);
  expect(after.workouts).toEqual(before.workouts);
  expect(after.routines).toEqual(before.routines);
  expect(after.settings.dailyStepGoal).toBe(10000);
  await page
    .getByRole("button", { name: "Open settings", exact: true })
    .click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const file = await download;
  const stream = await file.createReadStream();
  const chunks = [];
  for await (const chunk of stream!) chunks.push(chunk);
  expect(Buffer.concat(chunks).toString()).toContain('"dailySteps"');
  await visitSection(page, "Progress");
  const history = await open(page);
  await history
    .getByRole("button", { name: `Edit steps for ${yesterday}`, exact: true })
    .click();
  await expect(history.getByLabel("Total steps", { exact: true })).toHaveValue(
    "0",
  );
  await history
    .getByRole("button", { name: `Delete steps for ${yesterday}`, exact: true })
    .click();
  await history
    .getByRole("button", { name: "Delete day", exact: true })
    .click();
  await history
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await card
    .getByRole("button", { name: "View insights", exact: true })
    .click();
  const insights = page.getByRole("dialog");
  await insights.getByLabel("Step insight period").selectOption("last7");
  await expect(insights).toContainText("1 of 7 days logged");
  await expect(insights.locator(".step-trend-metrics")).toContainText("9,500");
  await saved(page);
});

test("steps save offline and sync after reconnecting without creating a workout", async ({
  page,
  context,
}) => {
  await seed(page);
  await page
    .getByRole("button", { name: "Open settings", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "Ready for offline workouts",
      exact: true,
    }),
  ).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller))
    .toBe(true);
  await visitSection(page, "Progress");
  const webkit = process.env.MOBILE_ENGINE === "webkit";
  await context.setOffline(true);
  let dialog = await open(page);
  await dialog.getByLabel("Total steps", { exact: true }).fill("7654");
  await dialog.getByRole("button", { name: "Save steps", exact: true }).click();
  await dialog
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await expect(page.locator(".sync-status")).toContainText("Saved on device");
  // WebKit can fail inside its offline navigation simulator before the worker runs.
  // Real stopped/hanging-server cold launches are covered in server-outage.spec.ts.
  if (!webkit) await page.reload();
  await expect(page.locator(".daily-steps-card")).toContainText("7,654");
  await context.setOffline(false);
  await saved(page);
  const state = (await (await page.request.get("/api/state")).json()).state;
  expect(state.dailySteps).toEqual([{ date: localDate(), steps: 7654 }]);
  expect(state.workouts).toHaveLength(0);
});

test("step card and editor fit small phones, tablet and desktop", async ({
  page,
}) => {
  await seed(page);
  const dialog = await open(page);
  await dialog.getByLabel("Total steps", { exact: true }).fill("200000");
  await dialog.getByRole("button", { name: "Save steps", exact: true }).click();
  await dialog
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await mkdir("artifacts/daily-steps", { recursive: true });
  for (const width of [320, 390, 430, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => scrollTo(0, 0));
    const shortcut = page.getByRole("button", { name: /^Edit today's steps/ });
    await expect(shortcut).toBeInViewport();
    const box = (await shortcut.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeLessThanOrEqual(48);
    expect(
      await shortcut.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    if (width === 390 || width === 1440)
      await page.screenshot({
        path: `artifacts/daily-steps/${process.env.MOBILE_ENGINE ?? "chromium"}-${width}-home-shortcut.png`,
      });
    const card = page.locator(".daily-steps-card");
    await card.scrollIntoViewIfNeeded();
    expect(await card.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(
      (
        await new AxeBuilder({ page })
          .include(".daily-steps-card")
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    expect((await card.boundingBox())!.height).toBeLessThanOrEqual(240);
    await card.screenshot({ path: `artifacts/daily-steps/${width}-card.png` });
    const edit = await open(page);
    for (const theme of ["light", "dark"]) {
      await page.evaluate(
        (value) => (document.documentElement.dataset.theme = value),
        theme,
      );
      const row = edit.locator(".steps-entry-row");
      const date = row.locator(".steps-date-control");
      const total = edit.getByLabel("Total steps", { exact: true });
      const save = edit.getByRole("button", {
        name: "Update steps",
        exact: true,
      });
      const boxes = await Promise.all([
        date.boundingBox(),
        total.boundingBox(),
        save.boundingBox(),
      ]);
      const [a, b, c] = boxes.map((box) => box!);
      expect(a.width).toBeGreaterThan(80);
      expect(a.x + a.width).toBeLessThanOrEqual(b.x - 4);
      expect(b.x + b.width).toBeLessThanOrEqual(c.x - 4);
      expect(Math.abs(a.y - b.y)).toBeLessThanOrEqual(1);
      expect(Math.abs(b.y - c.y)).toBeLessThanOrEqual(1);
      for (const box of boxes) expect(box!.height).toBe(44);
      await edit.getByLabel("Date", { exact: true }).focus();
      expect(
        await date.evaluate((el) => getComputedStyle(el).outlineStyle),
      ).not.toBe("none");
      expect(await row.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
        true,
      );
      const goal = edit.locator(".steps-goal-form");
      const [goalInput, goalSave] = await Promise.all([
        goal.locator("input").boundingBox(),
        goal
          .getByRole("button", { name: "Save goal", exact: true })
          .boundingBox(),
      ]);
      expect(Math.abs(goalInput!.y - goalSave!.y)).toBeLessThanOrEqual(1);
      await edit.screenshot({
        path: `artifacts/daily-steps/${process.env.MOBILE_ENGINE ?? "chromium"}-${width}-${theme}-aligned.png`,
      });
    }
    expect(await edit.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
    expect(
      (
        await new AxeBuilder({ page })
          .include("dialog[open]")
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    await page.screenshot({
      path: `artifacts/daily-steps/${width}-editor.png`,
    });
    await edit
      .getByRole("button", { name: "Close dialog", exact: true })
      .click();
  }
});

test("step trends compare periods, inspect exact days and keep history to five rows", async ({
  page,
}) => {
  await seed(page);
  const remote = await (await page.request.get("/api/state")).json();
  const today = localDate();
  const state = {
    ...remote.state,
    dailySteps: Array.from({ length: 14 }, (_, i) => ({
      date: datePlus(today, -i),
      steps: i < 7 ? 10000 : 5000,
    })).reverse(),
  };
  expect(
    (
      await page.request.put("/api/state", {
        headers: { origin },
        data: { state, version: remote.version },
      })
    ).ok(),
  ).toBe(true);
  await page.reload();
  const dialog = await open(page);
  await expect(dialog.locator(".steps-history-row")).toHaveCount(5);
  await expect(
    dialog.getByRole("button", {
      name: `Edit steps for ${today}`,
      exact: true,
    }),
  ).toBeVisible();
  const pages = dialog.getByRole("navigation", { name: "Step history pages" });
  await pages.getByRole("button", { name: "Next", exact: true }).click();
  await expect(dialog.locator(".steps-history-row")).toHaveCount(5);
  await expect(
    dialog.getByRole("button", {
      name: `Edit steps for ${datePlus(today, -5)}`,
      exact: true,
    }),
  ).toBeVisible();
  await pages.getByRole("button", { name: "Next", exact: true }).click();
  await expect(dialog.locator(".steps-history-row")).toHaveCount(4);
  await expect(
    pages.getByRole("button", { name: "Next", exact: true }),
  ).toBeDisabled();
  await dialog.getByLabel("Total steps", { exact: true }).fill("12345");
  const logTab = dialog.getByRole("tab", { name: "Log & history" });
  await logTab.focus();
  await logTab.press("ArrowRight");
  await expect(
    dialog.getByRole("tab", { name: "Trends & insights" }),
  ).toBeFocused();
  const trends = dialog.getByRole("region", {
    name: "Step trends",
    exact: true,
  });
  await trends.getByLabel("Step insight period").selectOption("last7");
  await expect(trends).toContainText("7 of 7 days logged");
  await expect(trends).toContainText("Daily average up 5,000 steps (100.0%)");
  await expect(trends).toContainText("7-day goal streak");
  await expect(trends.locator(".step-trend-metrics")).toContainText("70,000");
  await trends.getByRole("button", { name: "Previous step day" }).click();
  await expect(trends.locator("output")).toContainText("10,000 steps");
  await expect(trends.getByRole("slider")).toHaveCount(0);
  const bars = trends.locator(".step-chart-bar");
  await expect(bars.nth(5)).toHaveAttribute("aria-pressed", "true");
  await bars.nth(2).tap();
  await expect(bars.nth(2)).toHaveAttribute("aria-pressed", "true");
  await expect(trends.locator("output")).toContainText("10,000 steps");
  await expect(trends.locator("output")).toContainText(
    new Date(datePlus(today, -4) + "T12:00:00").toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    }),
  );
  await trends.getByLabel("Step insight period").selectOption("last30");
  await expect(trends).toContainText("14 of 30 days logged");
  await expect(trends).toContainText("105,000");
  await expect(trends).toContainText("7,500");
  await expect(trends).toContainText("Build your comparison");
  await trends.getByLabel("Step insight period").selectOption("last90");
  await expect(trends).toContainText("14 of 90 days logged");
  await bars.last().focus();
  await bars.last().press("Home");
  await expect(bars.first()).toBeFocused();
  await expect(bars.first()).toHaveAttribute("aria-pressed", "true");
  await expect(trends.locator("output")).toContainText("Not logged");
  await bars.first().press("End");
  await expect(bars.last()).toBeFocused();
  await expect(trends.locator("output")).toContainText("10,000 steps");
  await mkdir("artifacts/step-trends", { recursive: true });
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await dialog.evaluate(
        (element) => element.scrollWidth <= element.clientWidth,
      ),
    ).toBe(true);
    await bars.nth(86).tap();
    await expect(bars.nth(86)).toHaveAttribute("aria-pressed", "true");
    expect((await bars.nth(86).boundingBox())!.width).toBeGreaterThanOrEqual(
      44,
    );
    await expect(trends.locator("output")).toContainText("10,000 steps");
    expect(
      (
        await new AxeBuilder({ page })
          .include("dialog[open]")
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    await page.screenshot({
      path: `artifacts/step-trends/${width}-trends.png`,
    });
  }
  await logTab.click();
  await expect(dialog.getByLabel("Total steps", { exact: true })).toHaveValue(
    "12,345",
  );
  await expect(dialog.locator(".steps-history-row")).toHaveCount(4);
  await dialog
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await saved(page);
  const after = (await (await page.request.get("/api/state")).json()).state;
  expect(after).toEqual(state);
});
