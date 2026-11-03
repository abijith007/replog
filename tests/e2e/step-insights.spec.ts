import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { initialState } from "../../src/lib/exercises";
import { localDate } from "../../src/lib/training";
import { datePlus } from "../../src/lib/programs";

test.use({
  browserName: process.env.MOBILE_ENGINE === "webkit" ? "webkit" : "chromium",
});

test("View insights opens calendar periods, browses history and preserves every step entry", async ({
  page,
  baseURL,
}) => {
  const origin = new URL(baseURL!).origin;
  await page.request.post("/api/auth/signup", {
    headers: { origin },
    data: {
      name: "Step Insights Athlete",
      email: `step-insights-${randomUUID()}@replog.test`,
      password: "Step-insights-test-2026",
    },
  });
  const remote = await (await page.request.get("/api/state")).json();
  const state = initialState();
  const today = localDate(),
    date = new Date(today + "T12:00:00"),
    year = date.getFullYear();
  const previousMonth = new Date(year, date.getMonth() - 1, 1, 12);
  const values = new Map<string, number>([
    [`${year - 2}-01-01`, 0],
    [`${year - 2}-12-31`, 3000],
    ...Array.from(
      { length: 3 },
      (_, i) =>
        [
          localDate(
            new Date(
              previousMonth.getFullYear(),
              previousMonth.getMonth(),
              i + 1,
              12,
            ),
          ),
          5000,
        ] as const,
    ),
    ...Array.from(
      { length: 14 },
      (_, i) => [datePlus(today, -i), i < 7 ? 10000 : 5000] as const,
    ),
  ]);
  state.dailySteps = [...values]
    .map(([date, steps]) => ({ date, steps }))
    .sort((a, b) => a.date.localeCompare(b.date));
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
  await page
    .locator(".daily-steps-card")
    .getByRole("button", { name: "View insights", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("tab", { name: "Trends & insights" }),
  ).toHaveAttribute("aria-selected", "true");
  const period = dialog.getByLabel("Step insight period");
  await expect(period).toHaveValue("week");
  await expect(
    dialog.getByRole("button", { name: "Next step period", exact: true }),
  ).toBeDisabled();
  await period.selectOption("month");
  await expect(dialog.locator(".step-period-caption")).toContainText(
    date.toLocaleDateString("en-US", { month: "long", year: "numeric" }),
  );
  const lastDay = new Date(year, date.getMonth() + 1, 0).getDate();
  await expect(dialog).toContainText(
    date.getDate() < 3
      ? "Build your comparison"
      : date.getDate() === lastDay
        ? "Previous period:"
        : "Same portion of previous period",
  );
  await period.selectOption("quarter");
  await expect(
    dialog.getByRole("img", { name: /Weekly daily averages for Q/ }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("slider", { name: "Explore step week" }),
  ).toBeVisible();
  await period.selectOption("year");
  await expect(
    dialog.getByRole("img", {
      name: `Monthly daily averages for ${year}`,
      exact: true,
    }),
  ).toBeVisible();
  const months = dialog.getByRole("slider", {
    name: "Explore step month",
    exact: true,
  });
  await dialog
    .getByRole("button", { name: "Previous step period", exact: true })
    .click();
  await dialog
    .getByRole("button", { name: "Previous step period", exact: true })
    .click();
  await expect(dialog.locator(".step-period-caption")).toContainText(
    String(year - 2),
  );
  await months.focus();
  await months.press("Home");
  await expect(dialog.locator("output")).toContainText("0 steps/day");
  await dialog.getByRole("button", { name: "Next chart period" }).click();
  await expect(dialog.locator("output")).toContainText("Not logged");
  await months.focus();
  await months.press("End");
  await expect(months).toHaveAttribute("max", "11");
  await expect(dialog.locator("output")).toContainText("3,000 steps/day");
  await dialog
    .getByRole("button", { name: "Back to current", exact: true })
    .click();
  await expect(
    dialog.getByRole("button", { name: "Next step period", exact: true }),
  ).toBeDisabled();
  await mkdir("artifacts/step-insights", { recursive: true });
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await dialog.evaluate(
        (element) => element.scrollWidth <= element.clientWidth,
      ),
    ).toBe(true);
    expect(
      (
        await new AxeBuilder({ page })
          .include("dialog[open]")
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    await page.screenshot({
      path: `artifacts/step-insights/${width}-yearly.png`,
    });
  }
  await dialog
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await page
    .locator(".daily-steps-card")
    .getByRole("button", { name: "Edit steps", exact: true })
    .click();
  await expect(
    page.getByRole("dialog").getByRole("tab", { name: "Log & history" }),
  ).toHaveAttribute("aria-selected", "true");
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  const after = (await (await page.request.get("/api/state")).json()).state;
  expect(after).toEqual(before);
});
