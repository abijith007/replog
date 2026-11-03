import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { initialState } from "../../src/lib/exercises";
import { makeDraft } from "../../src/lib/training";
import { normalizeUnits } from "../../src/lib/units";

test.use({
  browserName: process.env.MOBILE_ENGINE === "webkit" ? "webkit" : "chromium",
  hasTouch: true,
  reducedMotion: "reduce",
});
async function seed(page: Page, legacy = false, weights?: number[]) {
  const origin = `http://${process.env.E2E_HOST ?? "127.0.0.1"}:3109`;
  await page.request.post("/api/auth/signup", {
    headers: { origin },
    data: {
      name: "Phone Athlete",
      email: `phone-${randomUUID()}@replog.test`,
      password: "Phone-workout-test-2026",
    },
  });
  const remote = await (await page.request.get("/api/state")).json();
  const state = normalizeUnits(initialState());
  state.settings.autoLogSets = false; // Old preferences cannot require checkmarks.
  state.settings.restAlerts = {
    sound: true,
    vibration: true,
    notification: true,
  };
  state.routines[0].exercises = state.routines[0].exercises.slice(0, 1);
  state.draft = makeDraft(state, state.routines[0].id);
  state.draft.exercises[0].sets.forEach((row) => {
    row.weight = 50;
    row.reps = 8;
  });
  if (weights) {
    const yesterday = new Date(Date.now() - 86400000).toISOString();
    state.workouts = [
      {
        ...state.draft,
        id: randomUUID(),
        startedAt: yesterday,
        completedAt: yesterday,
        duration: 1800,
        exercises: [
          {
            ...state.draft.exercises[0],
            sets: weights.map((weight, index) => ({
              ...state.draft!.exercises[0].sets[0],
              id: `history-${index}`,
              weight,
              reps: 8,
              done: true,
            })),
          },
        ],
      },
    ];
    state.draft.exercises[0].sets.forEach((row) => {
      row.weight = weights[Math.floor(weights.length / 2)];
    });
  }
  state.draft.restEndsAt = Date.now() + 10000;
  if (legacy)
    state.draft.exercises[0].sets[0] = {
      ...state.draft.exercises[0].sets[0],
      weight: 50,
      reps: 8,
      entered: undefined,
      done: false,
    };
  expect(
    (
      await page.request.put("/api/state", {
        headers: { origin },
        data: { state, version: remote.version },
      })
    ).ok(),
  ).toBe(true);
  await page.goto("/");
  await page.locator(".resume-banner").click();
}
async function remote(page: Page) {
  return (await (await page.request.get("/api/state")).json()).state;
}
async function choose(page: Page, set: number, weight = "50", reps = "8") {
  await page
    .getByLabel(`Choose Bench Press set ${set} reps`, { exact: true })
    .selectOption(reps);
  await page
    .getByLabel(`Choose Bench Press set ${set} weight`, { exact: true })
    .selectOption(weight);
}
for (const width of [320, 390, 768, 1440]) {
  test(`phone logging works at ${width}px without checkmarks or timers`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await seed(page);
    const header = page.locator(".workout-sticky-header");
    await expect(header).toHaveText("Workout in progress");
    await expect(header.locator("input, button")).toHaveCount(0);
    expect((await header.boundingBox())!.height).toBeLessThanOrEqual(34);
    const finish = page.getByRole("button", { name: /^Finish/ });
    await expect(finish).toHaveCount(1);
    await expect(finish).toHaveAccessibleName("Finish workout");
    await expect(finish).toBeInViewport();
    expect((await finish.boundingBox())!.width).toBeLessThanOrEqual(105);
    expect((await finish.boundingBox())!.height).toBe(44);
    const banner = page.getByRole("region", {
      name: "Workout completion",
      exact: true,
    });
    expect((await banner.boundingBox())!.height).toBeLessThanOrEqual(64);
    if (width <= 760) {
      const navigation = page.getByRole("navigation", {
        name: "Mobile navigation",
        exact: true,
      });
      const bannerBox = (await banner.boundingBox())!;
      expect(bannerBox.y + bannerBox.height).toBeLessThan(
        (await navigation.boundingBox())!.y,
      );
    }
    await expect(page.locator(".workout-page")).not.toContainText("RPE");
    await expect(page.getByLabel(/RPE/)).toHaveCount(0);
    await expect(
      page.locator(".rest-timer, .gym-rest-line, .set-check"),
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: /Complete .* set/ }),
    ).toHaveCount(0);
    for (let n = 1; n <= 3; n++) await choose(page, n);
    const accordion = page.getByRole("button", {
      name: "Bench Press",
      exact: true,
    });
    await expect(accordion).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("#exercise-body-bench")).toBeHidden();
    await accordion.tap();
    await expect(accordion).toHaveAttribute("aria-expanded", "true");
    await expect(
      page.getByLabel("Choose Bench Press set 1 weight", { exact: true }),
    ).toHaveValue("50");
    await expect(page.locator(".workout-save-status")).toHaveText("Synced");
    expect(
      (await remote(page)).draft.exercises[0].sets.every(
        (row: any) => row.done,
      ),
    ).toBe(true);
    expect((await remote(page)).draft.restEndsAt).toBe(0);
    await expect(page.locator(".add-exercise-top")).toBeInViewport();
    if (width <= 760) {
      const tops = await page
        .locator(".workout-toolbar-actions > button:visible")
        .evaluateAll((buttons) =>
          buttons.map((button) => button.getBoundingClientRect().top),
        );
      expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(2);
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    await mkdir("artifacts/phone-workout", { recursive: true });
    await page.screenshot({
      path: `artifacts/phone-workout/${process.env.MOBILE_ENGINE ?? "chromium"}-${width}.png`,
    });
    await page
      .locator(".workout-finish-banner")
      .getByRole("button", { name: "Finish workout", exact: true })
      .tap();
    await expect(page.getByRole("dialog")).toContainText("Workout saved");
    await expect(page.locator(".sync-status")).toContainText("Synced");
    const after = await remote(page);
    expect(after.draft).toBeNull();
    expect(after.workouts).toHaveLength(1);
    expect(after.workouts[0].exercises[0].sets).toHaveLength(3);
  });
}

test("exercise search avoids keyboard autofocus, selects reliably and stays available at the top", async ({
  page,
}) => {
  await seed(page);
  for (let i = 0; i < 2; i++) {
    await page.locator(".add-exercise-top").tap();
    const dialog = page.getByRole("dialog");
    const search = dialog.getByLabel("Search exercises", { exact: true });
    await expect(search).not.toBeFocused();
    await search.fill(i === 0 ? "Seated Calf Raise" : "Dumbbell Wrist Curl");
    expect(
      await search.evaluate((el) =>
        Number.parseFloat(getComputedStyle(el).fontSize),
      ),
    ).toBeGreaterThanOrEqual(16);
    expect(await page.evaluate(() => visualViewport?.scale ?? 1)).toBe(1);
    await dialog.locator(".picker-item").first().tap();
    await dialog
      .getByRole("button", { name: "Add 1 exercise", exact: true })
      .tap();
    await expect(dialog).toHaveCount(0);
  }
  await expect(page.locator(".workout-save-status")).toHaveText("Synced");
  expect((await remote(page)).draft.exercises).toHaveLength(3);
});

test("typing the final field can finish immediately and partially filled rows remain unlogged", async ({
  page,
}) => {
  await seed(page);
  await page
    .getByLabel("Choose Bench Press set 1 weight", { exact: true })
    .selectOption("custom");
  const weight = page.getByLabel("Bench Press set 1 weight", { exact: true });
  await weight.fill("22.5");
  await weight.blur();
  await page
    .getByLabel("Choose Bench Press set 1 reps", { exact: true })
    .selectOption("custom");
  await page.getByLabel("Bench Press set 1 reps", { exact: true }).fill("9");
  await expect(page.locator(".set-row.complete")).toHaveCount(1);
  await page
    .locator(".workout-finish-banner")
    .getByRole("button", { name: "Finish workout", exact: true })
    .tap();
  await expect(page.getByRole("dialog")).toContainText("Workout saved");
  await expect(page.locator(".sync-status")).toContainText("Synced");
  const saved = await remote(page);
  expect(saved.workouts[0].exercises[0].sets).toHaveLength(1);
  expect(saved.workouts[0].exercises[0].sets[0]).toMatchObject({
    weight: 22.5,
    reps: 9,
    done: true,
  });
});

test("existing fully filled drafts can finish without old checkmarks", async ({
  page,
}) => {
  await seed(page, true);
  await page
    .locator(".workout-finish-banner")
    .getByRole("button", { name: "Finish workout", exact: true })
    .tap();
  await expect(page.getByRole("dialog")).toContainText("Workout saved");
});

test("reps stay blank until entered and completed fields survive reload", async ({
  page,
}) => {
  await seed(page);
  const weight = page.getByLabel("Choose Bench Press set 1 weight", {
    exact: true,
  });
  await expect(page.locator(".set-row.complete")).toHaveCount(0);
  await weight.selectOption("50");
  await expect(page.locator(".set-row.complete")).toHaveCount(0);
  await expect(
    page.getByLabel("Bench Press set 1 reps", { exact: true }),
  ).toHaveValue("");
  await expect(
    page.getByLabel("Bench Press set 1 reps", { exact: true }),
  ).toHaveAttribute("placeholder", "Reps");
  await page
    .getByLabel("Choose Bench Press set 1 reps", { exact: true })
    .selectOption("8");
  await expect(page.locator(".set-row.complete")).toHaveCount(1);
  await weight.selectOption("");
  await expect(page.locator(".set-row.complete")).toHaveCount(0);
  await weight.selectOption("50");
  await expect(page.locator(".workout-save-status")).toHaveText("Synced");
  await page.reload();
  await page.locator(".resume-banner").click();
  await expect(page.locator(".set-row.complete")).toHaveCount(1);
  for (const set of [2, 3]) await choose(page, set);
  await expect(
    page.getByRole("button", { name: "Bench Press", exact: true }),
  ).toHaveAttribute("aria-expanded", "false");
  await page
    .locator(".workout-finish-banner")
    .getByRole("button", { name: "Finish workout", exact: true })
    .tap();
  await expect(page.getByRole("dialog")).toContainText("Workout saved");
  await expect(page.locator(".sync-status")).toContainText("Synced");
  expect((await remote(page)).workouts[0].exercises[0].sets).toHaveLength(3);
});

for (const unit of ["kg", "lb"] as const)
  test(`weight choices follow the latest edited set in ${unit} without prefilling reps`, async ({
    page,
  }) => {
    await seed(page, false, [60, 65, 70]);
    await page
      .getByLabel("Workout weight unit", { exact: true })
      .selectOption(unit);
    const first = page.getByLabel("Bench Press set 1 weight", { exact: true });
    await first.fill(unit === "lb" ? "135" : "60");
    await first.blur();
    const second = page.getByLabel("Choose Bench Press set 2 weight", {
      exact: true,
    });
    const third = page.getByLabel("Choose Bench Press set 3 weight", {
      exact: true,
    });
    for (const picker of [second, third]) {
      await expect(picker.locator("optgroup")).toHaveAttribute(
        "label",
        "Based on your latest weight",
      );
      const choices = await picker
        .locator("optgroup option")
        .evaluateAll((options) =>
          options.map((option) => Number((option as HTMLOptionElement).value)),
        );
      expect(choices[0]).toBe(unit === "lb" ? 120 : 45);
      expect(choices.at(-1)).toBe(unit === "lb" ? 185 : 85);
      expect(choices.length).toBeLessThan(20);
      await expect(picker).toHaveValue("");
    }
    await second.selectOption(unit === "lb" ? "155" : "80");
    let latestChoices = await third
      .locator("optgroup option")
      .evaluateAll((options) =>
        options.map((o) => Number((o as HTMLOptionElement).value)),
      );
    expect(latestChoices[0]).toBe(unit === "lb" ? 140 : 65);
    expect(latestChoices.at(-1)).toBe(unit === "lb" ? 205 : 105);
    await first.fill(unit === "lb" ? "145" : "70");
    await first.blur();
    await expect(
      third.locator(`option[value="${unit === "lb" ? 195 : 95}"]`),
    ).toHaveCount(1);
    await expect(second).toHaveValue(unit === "lb" ? "155" : "80");
    latestChoices = await third
      .locator("optgroup option")
      .evaluateAll((options) =>
        options.map((o) => Number((o as HTMLOptionElement).value)),
      );
    expect(latestChoices[0]).toBe(unit === "lb" ? 130 : 55);
    await first.fill("");
    await first.blur();
    latestChoices = await third
      .locator("optgroup option")
      .evaluateAll((options) =>
        options.map((o) => Number((o as HTMLOptionElement).value)),
      );
    expect(latestChoices[0]).toBe(unit === "lb" ? 140 : 65);
    await expect(
      page.getByLabel("Bench Press set 2 reps", { exact: true }),
    ).toHaveValue("");
    await expect(page.locator(".set-row.complete")).toHaveCount(0);
    await third.selectOption("range");
    await expect(third.locator('option[value="1000"]')).toHaveCount(1);
    await third.selectOption("custom");
    const custom = page.getByLabel("Bench Press set 3 weight", { exact: true });
    await custom.fill("1003.75");
    await custom.blur();
    await expect(third).toHaveValue("1003.75");
    await expect(
      page.getByLabel("Bench Press set 3 reps", { exact: true }),
    ).toHaveValue("");
  });

test("weight picker learns this exercise's range and supports expanded and custom loads", async ({
  page,
}) => {
  await seed(page, false, [60, 65, 70]);
  const picker = page.getByLabel("Choose Bench Press set 1 weight", {
    exact: true,
  });
  await expect(picker.locator("optgroup")).toHaveAttribute(
    "label",
    "Your recent range & nearby",
  );
  expect(await picker.locator("option").count()).toBeLessThan(23);
  for (const value of ["60", "65", "70"])
    await expect(picker.locator(`option[value="${value}"]`)).toHaveCount(1);
  await expect(picker.locator('option[value="1000"]')).toHaveCount(0);
  await picker.selectOption("range");
  await expect(picker.locator('option[value="1000"]')).toHaveCount(1);
  await expect(page.locator(".set-row.complete")).toHaveCount(0);
  await picker.selectOption("1000");
  await expect(page.locator(".set-row.complete")).toHaveCount(0);
  await page
    .getByLabel("Choose Bench Press set 1 reps", { exact: true })
    .selectOption("8");
  await expect(page.locator(".set-row.complete")).toHaveCount(1);
  await picker.selectOption("range");
  expect(await picker.locator("option").count()).toBeLessThan(23);
  await expect(picker).toHaveValue("1000");
  await picker.selectOption("custom");
  const input = page.getByLabel("Bench Press set 1 weight", { exact: true });
  await expect(input).toBeFocused();
  await input.fill("1003.75");
  await input.blur();
  await expect(picker).toHaveValue("1003.75");
  await expect(page.locator(".workout-save-status")).toHaveText("Synced");
  expect((await remote(page)).draft.exercises[0].sets[0]).toMatchObject({
    weight: 1003.75,
    reps: 8,
    done: true,
  });
  await page.screenshot({
    path: `artifacts/phone-workout/${process.env.MOBILE_ENGINE ?? "chromium"}-personalized-picker.png`,
  });
});

test("one compact finish action stays available in focus mode and dark mode, with the workout name in controls", async ({
  page,
}) => {
  await seed(page);
  const before = await remote(page);
  await page
    .getByRole("button", { name: "Workout controls", exact: true })
    .click();
  await expect(
    page.getByRole("dialog").getByLabel("Workout name", { exact: true }),
  ).toHaveValue(before.draft.name);
  await page
    .getByRole("dialog")
    .getByLabel("Workout name", { exact: true })
    .fill("Push evening");
  await expect(
    page.getByRole("button", { name: "Show all exercises", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await expect(page.locator(".focus-exercise-picker")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Finish/ })).toHaveCount(1);
  await page.getByRole("button", { name: /^Show Bench Press:/ }).click();
  await page.getByLabel("Bench Press set 1 weight", { exact: true }).blur();
  await page
    .getByRole("button", { name: "Finish workout", exact: true })
    .click();
  await expect(page.locator(".workout-page").getByRole("alert")).toContainText(
    "Enter weight and reps",
  );
  for (const i of [1, 2, 3]) await choose(page, i);
  await expect(page.locator(".workout-finish-banner")).toContainText(
    "All entries logged",
  );
  await page.evaluate(() => {
    document.documentElement.dataset.theme = "dark";
  });
  await expect(page.locator(".workout-sticky-header")).toHaveText(
    "Workout in progress",
  );
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
  await mkdir("artifacts/phone-workout", { recursive: true });
  await page.screenshot({
    path: `artifacts/phone-workout/${process.env.MOBILE_ENGINE ?? "chromium"}-compact-finish-dark.png`,
  });
  await page
    .getByRole("button", { name: "Finish workout", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText("Workout saved");
  await expect(page.locator(".sync-status")).toContainText("Synced");
  const after = await remote(page);
  expect(after.draft).toBeNull();
  expect(after.workouts[0].name).toBe("Push evening");
  expect(after.workouts[0].exercises[0].sets).toHaveLength(3);
});

for (const [width, height] of [
  [320, 568],
  [390, 844],
]) {
  test(`iPhone exercise search stays at native size and follows keyboard viewport movement at ${width}px`, async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({
      baseURL,
      viewport: { width, height },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 3,
      reducedMotion: "reduce",
    });
    const phone = await context.newPage();
    try {
      await seed(phone);
      const startingScroll = await phone.evaluate(() => scrollY);
      await phone.locator(".add-exercise-top").tap();
      const dialog = phone.getByRole("dialog");
      const search = dialog.getByRole("searchbox", {
        name: "Search exercises",
        exact: true,
      });
      await expect(search).not.toBeFocused();
      await search.tap();
      await expect(search).toBeFocused();
      expect(
        await search.evaluate((el) =>
          parseFloat(getComputedStyle(el).fontSize),
        ),
      ).toBeGreaterThanOrEqual(16);
      expect(await phone.evaluate(() => visualViewport!.scale)).toBe(1);
      const visibleHeight = Math.min(380, height - 220);
      // Desktop WebKit has no software keyboard: simulate only its viewport events.
      await phone.evaluate(
        ({ visibleHeight }) => {
          Object.defineProperty(visualViewport, "height", {
            configurable: true,
            value: visibleHeight,
          });
          Object.defineProperty(visualViewport, "offsetTop", {
            configurable: true,
            value: 42,
          });
          visualViewport!.dispatchEvent(new Event("resize"));
        },
        { visibleHeight },
      );
      await expect(phone.locator("html")).toHaveClass(/keyboard-open/);
      const withinKeyboardViewport = async (top: number) => {
        await expect
          .poll(async () => {
            const box = await dialog.boundingBox();
            return (
              !!box &&
              box.y >= top + 7 &&
              box.y + box.height <= top + visibleHeight
            );
          })
          .toBe(true);
        const searchBox = (await search.boundingBox())!;
        expect(searchBox.y).toBeGreaterThanOrEqual(top);
        expect(searchBox.y + searchBox.height).toBeLessThanOrEqual(
          top + visibleHeight,
        );
      };
      await withinKeyboardViewport(42);
      await search.fill("Seated Calf Raise");
      await phone.evaluate(() => {
        Object.defineProperty(visualViewport, "offsetTop", {
          configurable: true,
          value: 80,
        });
        visualViewport!.dispatchEvent(new Event("scroll"));
      });
      await withinKeyboardViewport(80);
      await dialog.locator(".picker-item").first().tap();
      await expect(dialog.locator(".picker-selection-tray")).toContainText(
        "1 selected",
      );
      await search.fill("Dumbbell Wrist Curl");
      await dialog.locator(".picker-item").first().tap();
      const add = dialog.getByRole("button", {
        name: "Add 2 exercises",
        exact: true,
      });
      await expect(add).toBeEnabled();
      const addBox = (await add.boundingBox())!;
      expect(addBox.y + addBox.height).toBeLessThanOrEqual(80 + visibleHeight);
      await expect(phone.locator("html")).toHaveClass(/keyboard-open/);
      expect(
        (
          await new AxeBuilder({ page: phone })
            .include(".exercise-picker-modal")
            .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
            .analyze()
        ).violations,
      ).toEqual([]);
      await mkdir("artifacts/phone-workout", { recursive: true });
      await phone.screenshot({
        path: `artifacts/phone-workout/${process.env.MOBILE_ENGINE ?? "chromium"}-${width}-keyboard-viewport-simulation.png`,
      });
      await add.tap();
      await expect(dialog).toHaveCount(0);
      await phone.evaluate(() => {
        delete (visualViewport as any).height;
        delete (visualViewport as any).offsetTop;
        visualViewport!.dispatchEvent(new Event("resize"));
      });
      await expect(phone.locator("html")).not.toHaveClass(/keyboard-open/);
      await expect(phone.locator(".workout-save-status")).toHaveText("Synced");
      expect((await remote(phone)).draft.exercises).toHaveLength(3);
      expect(
        Math.abs((await phone.evaluate(() => scrollY)) - startingScroll),
      ).toBeLessThan(2);
      // A wider landscape iPhone must keep the same focus-safe font size.
      await phone.setViewportSize({ width: height, height: width });
      await phone.locator(".add-exercise-top").tap();
      await search.tap();
      await search.fill("Squat");
      expect(
        await search.evaluate((el) =>
          parseFloat(getComputedStyle(el).fontSize),
        ),
      ).toBeGreaterThanOrEqual(16);
      expect(await phone.evaluate(() => visualViewport!.scale)).toBe(1);
      expect(
        await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true);
      await expect(dialog.locator(".picker-item").first()).toBeInViewport({
        ratio: 0.8,
      });
      const viewportSetting = await phone
        .locator('meta[name="viewport"]')
        .getAttribute("content");
      expect(viewportSetting).not.toMatch(
        /user-scalable=no|maximum-scale=1(?:,|$)/,
      );
      await phone.screenshot({
        path: `artifacts/phone-workout/${process.env.MOBILE_ENGINE ?? "chromium"}-${width}-search-landscape.png`,
      });
      await dialog
        .getByRole("button", { name: "Close dialog", exact: true })
        .tap();
    } finally {
      await context.close();
    }
  });
}
