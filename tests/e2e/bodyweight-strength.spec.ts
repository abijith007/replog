import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { initialState } from "../../src/lib/exercises";
import { localDate } from "../../src/lib/training";
import { addDays } from "../../src/lib/planning";
import type { Workout } from "../../src/lib/model";
import { visitSection } from "./app-navigation";
test.use({
  browserName: process.env.MOBILE_ENGINE === "webkit" ? "webkit" : "chromium",
  reducedMotion: "reduce",
  hasTouch: true,
});
const headers = { origin: process.env.E2E_ORIGIN ?? "http://127.0.0.1:3109" };
async function seed(page: Page, empty = false) {
  expect(
    (
      await page.request.post("/api/auth/signup", {
        headers,
        data: {
          name: "Weight Athlete",
          email: `weight-${randomUUID()}@replog.test`,
          password: "Weight-trends-test-2026",
        },
      })
    ).ok(),
  ).toBe(true);
  const remote = await (await page.request.get("/api/state")).json(),
    state = initialState(),
    today = localDate();
  state.settings.bodyweightUnit = "kg";
  state.settings.reportUnit = "kg";
  if (!empty) {
    state.measurements = [
      [-21, 80],
      [-5, 79],
      [-1, 78],
    ].map(([day, weight]) => ({
      id: randomUUID(),
      date: addDays(today, day),
      weight,
      note: "",
    }));
    state.workouts = [
      [-25, 60],
      [-22, 60],
      [-19, 60],
      [-10, 65],
      [-5, 67.5],
      [-1, 70],
    ].map(([day, weight]): Workout => ({
      id: randomUUID(),
      name: "Weighted training",
      routineId: state.routines[0].id,
      startedAt: new Date(addDays(today, day) + "T12:00:00").toISOString(),
      completedAt: new Date(addDays(today, day) + "T13:00:00").toISOString(),
      duration: 3600,
      notes: "",
      exercises: [
        {
          exerciseId: "bench",
          notes: "",
          sets: [
            {
              id: randomUUID(),
              weight,
              reps: 6,
              done: true,
              kind: "normal",
              rpe: null,
            },
          ],
        },
        {
          exerciseId: "row",
          notes: "",
          sets: [
            {
              id: randomUUID(),
              weight: 40,
              reps: 8,
              done: true,
              kind: "normal",
              rpe: null,
            },
          ],
        },
        {
          exerciseId: "squat",
          notes: "",
          sets: [
            {
              id: randomUUID(),
              weight: 100,
              reps: 6,
              done: true,
              kind: "normal",
              rpe: null,
            },
          ],
        },
      ],
    }));
  }
  expect(
    (
      await page.request.put("/api/state", {
        headers,
        data: { state, version: remote.version },
      })
    ).ok(),
  ).toBe(true);
  await page.goto("/");
  await visitSection(page, "Progress");
  return state;
}
async function saved(page: Page) {
  await expect(page.locator(".sync-status")).toHaveClass(/(?:^| )saved(?: |$)/);
}

test("weight/strength comparison is visible, shares its period, and fits phone/desktop in both themes", async ({
  page,
}) => {
  await seed(page);
  const card = page.getByRole("region", {
    name: "Bodyweight and strength",
    exact: true,
  });
  await expect(
    card.locator(".body-strength-stats").first().locator("strong"),
  ).toHaveText(["78 kg", "78.5 kg"]);
  await expect(card.locator(".overall-strength-summary")).toContainText(
    "+5.6%",
  );
  await expect(
    card.locator(".body-strength-legend > .strength-average-series"),
  ).toContainText("3-date avg +4.2%");
  await expect(
    card.locator(".body-strength-chart .strength-average-series polyline"),
  ).toHaveCount(1);
  await expect(
    card.locator(".body-strength-chart .lift-series polyline"),
  ).toHaveCount(0);
  await expect(card.locator(".body-strength-observation")).toContainText(
    "Your overall strength is improving",
  );
  await expect(card.locator(".body-strength-chart")).toHaveAttribute(
    "aria-label",
    /Bodyweight -2.5%. Overall strength \+5.6%/,
  );
  await visitSection(page, "Home");
  await expect(page.locator(".home-strength-metric")).toContainText("+5.6%");
  await expect(page.locator(".home-strength-metric")).toContainText(
    "Overall strength",
  );
  await visitSection(page, "Progress");
  await expect(card.getByRole("combobox")).toHaveCount(0);
  await expect(
    card.locator(".strength-coverage-details > summary"),
  ).toContainText("Supported trend");
  const baseline = await card
    .locator(".overall-strength-summary")
    .textContent();
  await page
    .getByLabel("Training comparison period", { exact: true })
    .selectOption("7");
  await expect(card.locator(".overall-strength-summary")).toContainText(
    "+5.6%",
  );
  await page
    .getByLabel("Training comparison period", { exact: true })
    .selectOption("28");
  await expect(card.locator(".overall-strength-summary")).toHaveText(baseline!);
  await page
    .getByLabel("Training comparison period", { exact: true })
    .selectOption("28");
  await expect(card.locator(".overall-strength-summary")).toContainText(
    "3 tracked lifts",
  );
  const strengthDots = card.getByRole("button", {
    name: /^(Strength,|Weight and strength,).*Show details$/,
  });
  await expect(strengthDots).toHaveCount(6);
  const geometry = await card
    .locator(".body-strength-chart")
    .evaluate((svg) => {
      const zero = Number(
        svg.querySelector(".body-chart-baseline")!.getAttribute("y1"),
      );
      const low = Math.max(
        ...[...svg.querySelectorAll(".body-chart-grid")].map((line) =>
          Number(line.getAttribute("y1")),
        ),
      );
      const body = Number(
        [...svg.querySelectorAll(".body-series circle")]
          .at(-1)!
          .getAttribute("cy"),
      );
      const strength = Number(
        [...svg.querySelectorAll(".lift-series circle")]
          .at(-1)!
          .getAttribute("cy"),
      );
      return {
        bodyFraction: (body - zero) / (low - zero),
        strengthFraction: (zero - strength) / (low - zero),
      };
    });
  expect(geometry.bodyFraction).toBeCloseTo(0.25);
  expect(geometry.strengthFraction).toBeCloseTo(100 / 18 / 10);
  await strengthDots.last().tap();
  const details = card.locator(".body-point-details");
  await expect(
    details.getByRole("region", { name: "Lifts driving the strength trend" }),
  ).toContainText("Bench Press");
  await expect(details).toContainText("Chest");
  await expect(details).toContainText("Back");
  await expect(details).toContainText("67.5 kg → 70 kg");
  await expect(details).toContainText("405 kg·reps → 420 kg·reps");
  await expect(details).toContainText("+3.7%");
  await expect(details).toContainText(
    "Average of up to 3 training dates: +4.2%",
  );
  await card.getByRole("button", { name: "Close point details" }).click();
  await strengthDots.first().focus();
  await page.keyboard.press("Enter");
  await expect(details).toContainText("Starting point");
  await card.getByRole("button", { name: "Close point details" }).click();
  await card
    .getByRole("button", {
      name: /^(Bodyweight,|Weight and strength,).*Show details$/,
    })
    .last()
    .tap();
  await expect(details).toContainText("78 kg");
  await card.getByRole("button", { name: "Close point details" }).click();
  await strengthDots.last().tap();
  await card.getByRole("button", { name: "Close point details" }).click();
  const capacity = card.getByRole("region", {
    name: "Work capacity",
    exact: true,
  });
  await expect(capacity.locator(".weekly-work-comparison")).toContainText(
    "Baseline",
  );
  await expect(capacity.locator(".weekly-work-comparison")).toContainText(
    "1,340",
  );
  await expect(capacity).toContainText("Weekly volume · Sun–Sat");
  await capacity
    .getByRole("button", { name: /^Weekly volume,/ })
    .last()
    .tap();
  await expect(capacity).toContainText("67.5 kg → 70 kg");
  await capacity
    .getByRole("button", { name: "Close work capacity details" })
    .click();
  const win = capacity.locator(".work-win-toggle");
  await expect(win).toContainText("+2.5 kg top load");
  await win.tap();
  await expect(capacity.locator(".weekly-work-win")).toContainText(
    "67.5 kg → 70 kg",
  );
  await win.tap();
  await mkdir("artifacts/bodyweight-strength", { recursive: true });
  for (const width of [320, 390, 430, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const theme of ["light", "dark"]) {
      await page.evaluate((theme) => {
        document.documentElement.dataset.theme = theme;
      }, theme);
      await expect
        .poll(
          () =>
            page.evaluate(() => ({
              fits: document.documentElement.scrollWidth <= innerWidth,
              overflow:
                document.documentElement.scrollWidth <= innerWidth
                  ? []
                  : [...document.querySelectorAll(".main-content *")]
                      .filter(
                        (element) =>
                          element.getBoundingClientRect().right >
                          innerWidth + 1,
                      )
                      .slice(0, 12)
                      .map(
                        (element) =>
                          `${element.tagName}.${element.getAttribute("class")}: ${Math.round(element.getBoundingClientRect().right)}`,
                      ),
            })),
          {
            message: `No horizontal overflow at ${width}px in ${theme}`,
          },
        )
        .toMatchObject({ fits: true });
      const bounds = (await card.boundingBox())!;
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
      for (const select of await card.getByRole("combobox").all())
        expect(
          await select.evaluate((element) =>
            parseFloat(getComputedStyle(element).fontSize),
          ),
        ).toBeGreaterThanOrEqual(16);
      await card.screenshot({
        path: `artifacts/bodyweight-strength/${process.env.MOBILE_ENGINE ?? "chromium"}-${width}-${theme}.png`,
      });
      const axe = await new AxeBuilder({ page })
        .include(".body-strength-card")
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      expect(axe.violations).toEqual([]);
    }
  }
  await card.locator(".body-strength-method > summary").click();
  await expect(card.getByRole("table")).toContainText("105.6");
});

test("partial strength uses an explicit baseline and overlapping dots open both series", async ({
  page,
}) => {
  const state = await seed(page),
    today = localDate();
  state.workouts.forEach(
    (workout) =>
      (workout.exercises = workout.exercises.filter(
        (exercise) => exercise.exerciseId === "bench",
      )),
  );
  state.measurements = [
    [-50, 100],
    [-25, 80],
    [-5, 79],
    [-1, 78],
  ].map(([day, weight]) => ({
    id: randomUUID(),
    date: addDays(today, day),
    weight,
    note: "",
  }));
  const remote = await (await page.request.get("/api/state")).json();
  expect(
    (
      await page.request.put("/api/state", {
        headers,
        data: { state, version: remote.version },
      })
    ).ok(),
  ).toBe(true);
  await page.reload();
  await visitSection(page, "Progress");
  const card = page.getByRole("region", {
    name: "Bodyweight and strength",
    exact: true,
  });
  await expect(card.locator(".overall-strength-summary")).toContainText(
    "Strength estimate",
  );
  await visitSection(page, "Home");
  await expect(page.locator(".home-strength-metric")).toContainText(
    "Strength estimate",
  );
  await expect(page.locator(".home-strength-metric")).toContainText("+16.7%");
  await expect(page.locator(".home-strength-metric")).toContainText(
    "Limited coverage",
  );
  await visitSection(page, "Progress");
  await expect(
    card.locator(".strength-coverage-details > summary"),
  ).toContainText("Limited coverage");
  await expect(card.locator(".body-strength-chart")).toHaveAttribute(
    "aria-label",
    /Bodyweight -2.5%. Strength estimate/,
  );
  await expect(card.locator(".body-chart-reference")).toContainText("80 kg");
  await expect(card.locator(".body-chart-reference")).toContainText(
    "Early estimate",
  );
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await card
      .getByRole("button", { name: /^Weight and strength,/ })
      .first()
      .tap();
    const details = card.locator(".body-point-details");
    await expect(details).toContainText("80 kg");
    await expect(details).toContainText("Bench Press");
    await card.screenshot({
      path: `artifacts/bodyweight-strength/webkit-${width}-shared-baseline.png`,
    });
    await card.getByRole("button", { name: "Close point details" }).click();
  }
});

test("weigh-ins can be added, corrected, deleted and retained after reopening without changing workouts", async ({
  page,
}) => {
  const original = await seed(page);
  await page.getByRole("button", { name: "Log weight", exact: true }).click();
  const dialog = page.getByRole("dialog"),
    input = dialog.getByLabel("Bodyweight (kg)", { exact: true });
  await input.fill("77.5");
  await dialog
    .getByRole("button", { name: "Save weight", exact: true })
    .click();
  await expect(dialog.getByRole("status")).toContainText("Saved 77.5 kg");
  await saved(page);
  if (
    (await dialog.locator(".quick-entry-secondary").getAttribute("open")) ===
    null
  )
    await dialog.locator("summary", { hasText: /^Weigh-in history$/ }).click();
  const latest = dialog.locator(".bodyweight-history-row").first();
  await latest.getByRole("button", { name: /^Edit weigh-in/ }).click();
  await expect(input).toHaveValue("77.5");
  await input.fill("77.2");
  await dialog
    .getByRole("button", { name: "Update weight", exact: true })
    .click();
  await saved(page);
  expect(
    (await (await page.request.get("/api/state")).json()).state.measurements,
  ).toHaveLength(4);
  await dialog
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  const card = page.getByRole("region", {
    name: "Bodyweight and strength",
    exact: true,
  });
  await expect(
    card.locator(".body-strength-stats").first().locator("strong").first(),
  ).toHaveText("77.2 kg");
  // Today's lighter weigh-in must not be substituted for yesterday's lift bodyweight.
  await expect(card.locator(".overall-strength-summary")).toContainText(
    "+5.6%",
  );
  await page.reload();
  await visitSection(page, "Progress");
  await card
    .getByRole("button", { name: "Edit weight history", exact: true })
    .click();
  if (
    (await dialog.locator(".quick-entry-secondary").getAttribute("open")) ===
    null
  )
    await dialog.locator("summary", { hasText: /^Weigh-in history$/ }).click();
  await expect(dialog.locator(".bodyweight-history-row").first()).toContainText(
    "77.2 kg",
  );
  await dialog
    .locator(".bodyweight-history-row")
    .first()
    .getByRole("button", { name: /^Delete weigh-in/ })
    .click();
  await dialog.getByRole("button", { name: "Keep", exact: true }).click();
  await expect(dialog.locator(".bodyweight-history-row")).toHaveCount(4);
  await dialog
    .locator(".bodyweight-history-row")
    .first()
    .getByRole("button", { name: /^Delete weigh-in/ })
    .click();
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  await saved(page);
  const after = (await (await page.request.get("/api/state")).json()).state;
  expect(after.measurements).toEqual(original.measurements);
  expect(after.workouts).toEqual(original.workouts);
});

test("empty data stays honest and bodyweight history uses five entries per page with kg/lbs conversion", async ({
  page,
}) => {
  await seed(page, true);
  await expect(
    page
      .locator(".body-strength-card .body-strength-stats")
      .first()
      .locator("strong"),
  ).toHaveText(["—", "—"]);
  await page.getByRole("button", { name: "Log weight", exact: true }).click();
  const dialog = page.getByRole("dialog");
  for (let day = 0; day < 6; day++) {
    await dialog
      .getByLabel("Weigh-in date", { exact: true })
      .fill(addDays(localDate(), -day));
    await dialog
      .getByLabel("Bodyweight (kg)", { exact: true })
      .fill(String(80 - day));
    await dialog
      .getByRole("button", { name: "Save weight", exact: true })
      .click();
  }
  await saved(page);
  await expect(dialog.locator(".bodyweight-history-row")).toHaveCount(5);
  if (
    (await dialog.locator(".quick-entry-secondary").getAttribute("open")) ===
    null
  )
    await dialog.locator("summary", { hasText: /^Weigh-in history$/ }).click();
  await dialog
    .getByRole("navigation", { name: "Bodyweight history pages", exact: true })
    .getByRole("button", { name: "Next", exact: true })
    .click();
  await expect(dialog.locator(".bodyweight-history-row")).toHaveCount(1);
  await dialog
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await saved(page);
  const before = (await (await page.request.get("/api/state")).json()).state;
  await page.getByRole("button", { name: "Log weight", exact: true }).click();
  const units = dialog.getByLabel("Bodyweight entry unit", { exact: true });
  await units.selectOption("lb");
  await expect(
    dialog.getByLabel("Bodyweight (lbs)", { exact: true }),
  ).toHaveValue("");
  await dialog
    .getByLabel("Bodyweight (lbs)", { exact: true })
    .fill("176.369809744");
  await units.selectOption("kg");
  await expect(
    dialog.getByLabel("Bodyweight (kg)", { exact: true }),
  ).toHaveValue("80");
  await units.selectOption("lb");
  await expect(
    dialog.getByLabel("Bodyweight (lbs)", { exact: true }),
  ).toHaveValue("176.37");

  await dialog
    .getByRole("button", { name: "Save weight", exact: true })
    .click();
  await saved(page);
  expect(
    (await (await page.request.get("/api/state")).json()).state.measurements.at(
      -1,
    ).weight,
  ).toBeCloseTo(80);
  const after = (await (await page.request.get("/api/state")).json()).state;
  expect(after.settings.bodyweightUnit).toBe("lb");
  expect(after.settings.unit).toBe(before.settings.unit);
  expect(after.settings.reportUnit).toBe(before.settings.reportUnit);
  expect(after.measurements.slice(0, before.measurements.length)).toEqual(
    before.measurements,
  );
  await dialog
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await page.reload();
  await visitSection(page, "Progress");
  await page.getByRole("button", { name: "Log weight", exact: true }).click();
  await expect(units).toHaveValue("lb");
  if (
    (await dialog.locator(".quick-entry-secondary").getAttribute("open")) ===
    null
  )
    await dialog.locator("summary", { hasText: /^Weigh-in history$/ }).click();
  await dialog
    .locator(".bodyweight-history-row")
    .first()
    .getByRole("button", { name: /^Edit weigh-in/ })
    .click();
  await expect(
    dialog.getByLabel("Bodyweight (lbs)", { exact: true }),
  ).toHaveValue("176.37");
  await units.selectOption("kg");
  await expect(
    dialog.getByLabel("Bodyweight (kg)", { exact: true }),
  ).toHaveValue("80");
  await units.selectOption("lb");
  await dialog
    .getByRole("button", { name: "Update weight", exact: true })
    .click();
  await saved(page);
  const edited = (await (await page.request.get("/api/state")).json()).state;
  expect(edited.measurements).toHaveLength(after.measurements.length);
  expect(edited.measurements.at(-1).weight).toBeCloseTo(80, 8);
  await page.setViewportSize({ width: 320, height: 740 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  for (const field of await dialog.locator("input, textarea").all())
    expect(
      await field.evaluate((element) =>
        parseFloat(getComputedStyle(element).fontSize),
      ),
    ).toBeGreaterThanOrEqual(16);
  const axe = await new AxeBuilder({ page })
    .include(".bodyweight-manager")
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(axe.violations).toEqual([]);
  await dialog.screenshot({
    path: `/tmp/replog-bodyweight-pounds-${process.env.MOBILE_ENGINE ?? "chromium"}.png`,
  });
});

test("crowded chart taps select the nearest visible date and expose average coverage", async ({
  page,
}) => {
  const state = await seed(page);
  const today = localDate();
  state.measurements = [];
  state.workouts = Array.from({ length: 26 }, (_, i): Workout => {
    const date = addDays(today, i - 26);
    return {
      id: randomUUID(),
      routineId: null,
      name: "Dense chart",
      notes: "",
      duration: 1800,
      startedAt: new Date(date + "T10:00:00").toISOString(),
      completedAt: new Date(date + "T10:30:00").toISOString(),
      exercises: [
        {
          exerciseId: "bench",
          notes: "",
          sets: [
            {
              id: randomUUID(),
              weight: 50,
              reps: 6,
              done: true,
              kind: "normal",
              rpe: null,
            },
          ],
        },
      ],
    };
  });
  const remote = await (await page.request.get("/api/state")).json();
  expect(
    (
      await page.request.put("/api/state", {
        headers,
        data: { state, version: remote.version },
      })
    ).ok(),
  ).toBe(true);
  await page.reload();
  await visitSection(page, "Progress");
  const card = page.getByRole("region", {
    name: "Bodyweight and strength",
    exact: true,
  });
  const dateText = (day: string) =>
    new Date(day + "T12:00:00").toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await card.locator(".body-strength-chart").scrollIntoViewIfNeeded();
    const dot = card.locator(".lift-series circle").nth(10);
    const bounds = (await dot.boundingBox())!;
    await page.touchscreen.tap(
      bounds.x + bounds.width / 2,
      bounds.y + bounds.height / 2,
    );
    const details = card.locator(".body-point-details");
    await expect(details.getByRole("heading")).toContainText(
      dateText(addDays(today, -16)),
    );
    await expect(card.locator(".body-chart-selected-date")).toHaveCount(1);
    await details.locator(".body-average-coverage > summary").click();
    await expect(details.locator(".body-average-coverage")).toContainText(
      "Bench Press · 3/3 dates",
    );
    await details
      .getByRole("button", { name: "Previous recorded date" })
      .click();
    await expect(details.getByRole("heading")).toContainText(
      dateText(addDays(today, -17)),
    );
    await details.getByRole("button", { name: "Next recorded date" }).click();
    await expect(details.getByRole("heading")).toContainText(
      dateText(addDays(today, -16)),
    );
    await details.getByRole("button", { name: "Close point details" }).click();
    await card.locator(".body-chart-point").first().focus();
    await page.keyboard.press("Enter");
    await expect(details.getByRole("heading")).toContainText(
      dateText(addDays(today, -26)),
    );
    await expect(
      details.getByRole("button", { name: "Previous recorded date" }),
    ).toBeDisabled();
    await details.locator(".body-average-coverage > summary").click();
    await expect(details.locator(".body-average-coverage")).toContainText(
      "1/3 dates · early average",
    );
    await details.getByRole("button", { name: "Close point details" }).click();
  }
});
