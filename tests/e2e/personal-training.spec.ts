import { visitSection } from "./app-navigation";
import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import sharp from "sharp";
import AxeBuilder from "@axe-core/playwright";
import { initialState } from "../../src/lib/exercises";
import { makeDraft } from "../../src/lib/training";
import { normalizeUnits } from "../../src/lib/units";
import { planningFor } from "../../src/lib/planning";
import { createManualDraft } from "../../src/lib/manual-workouts";
import type { Workout } from "../../src/lib/model";
test.use({
  browserName: process.env.MOBILE_ENGINE === "webkit" ? "webkit" : "chromium",
  hasTouch: true,
});
const headers = { origin: "http://127.0.0.1:3109" };
async function seed(page: Page, drafts = false) {
  const username = "athlete_" + randomUUID().slice(0, 8);
  const auth = await page.request.post("/api/auth/signup", {
    headers,
    data: {
      name: "Abijith Test",
      email: `${username}@replog.test`,
      username,
      password: "Personal-training-test-2026",
    },
  });
  const user = (await auth.json()).user;
  const photo = await sharp({
    create: { width: 512, height: 512, channels: 3, background: "#d98255" },
  })
    .jpeg()
    .toBuffer();
  expect(
    (
      await page.request.post("/api/avatar", {
        headers,
        data: { ownerId: user.id, image: photo.toString("base64") },
      })
    ).ok(),
  ).toBe(true);
  const remote = await (await page.request.get("/api/state")).json(),
    state = normalizeUnits(initialState());
  state.settings.unit = "kg";
  state.settings.reportUnit = "kg";
  state.planning = planningFor(state);
  function entry(
    days: number,
    weight: number,
    id = "bench",
    reps = 8,
  ): Workout {
    const date = new Date();
    date.setDate(date.getDate() - days);
    date.setHours(12, 0, 0, 0);
    return {
      id: randomUUID(),
      name: id === "pullup" ? "Bodyweight pull" : "Upper training",
      routineId: state.routines[0].id,
      startedAt: date.toISOString(),
      completedAt: new Date(date.getTime() + 1800000).toISOString(),
      duration: 1800,
      notes: "",
      exercises: [
        {
          exerciseId: id,
          notes: "",
          sets: [
            {
              id: randomUUID(),
              weight,
              reps,
              kind: "normal",
              done: true,
              rpe: null,
            },
          ],
        },
      ],
    };
  }
  state.workouts = [
    entry(1, 70),
    entry(8, 65),
    { ...entry(20, 0, "pullup", 12), durationRecorded: false, duration: 0 },
    entry(35, 60),
    entry(40, 40, "seated-calf"),
    { ...entry(1, 200), sample: true },
  ];
  if (drafts) {
    state.draft = makeDraft(state, state.routines[0].id);
    state.draft.name = "Today’s upper";
    state.draft.exercises = state.draft.exercises.slice(0, 1);
    state.manualDraft = createManualDraft(state);
    state.manualDraft.notes = "Keep my unfinished entry";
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
  await expect(page.locator(".sync-status")).toContainText("Synced");
  return { state, user };
}
async function tab(page: Page, name: "Home" | "Workout" | "Profile") {
  await page
    .getByRole("navigation", { name: "Mobile navigation", exact: true })
    .getByRole("button", { name, exact: true })
    .click();
}

test("shared period filters the activity, human map and linked radar", async ({
  page,
}) => {
  test.setTimeout(120000);
  const { state, user } = await seed(page);
  await tab(page, "Profile");
  await expect(page.locator(".profile-name")).toContainText(
    "@" + user.username,
  );
  await expect(page.locator(".profile-photo-button img")).toBeVisible();
  const analytics = page.getByRole("region", {
    name: "Training activity and comparisons",
    exact: true,
  });
  const map = page.getByRole("region", {
    name: "Muscle balance",
    exact: true,
  });
  await expect(analytics.locator(".training-totals dd")).toHaveText([
    "60 min recorded",
    "1,080 kg",
    "3",
    "28",
  ]);
  await expect(analytics.locator(".activity-metric-card")).toHaveCount(0);
  await expect(analytics.locator(".combined-activity-chart")).toHaveCount(1);
  await expect(
    analytics.locator(".combined-bar-group").first().locator("span"),
  ).toHaveCount(4);
  await expect(
    map.getByRole("group", { name: "Front muscle map", exact: true }),
  ).toBeVisible();
  await expect(
    map.getByRole("group", { name: "Back muscle map", exact: true }),
  ).toBeVisible();
  await map
    .getByRole("group", { name: "Working sets by muscle", exact: true })
    .getByRole("button", { name: /^Explore Calves / })
    .locator("rect")
    .click();
  await expect(map.locator(".muscle-map-readout")).toContainText(
    "0 working sets",
  );
  const radar = map.getByRole("group", {
    name: "Working sets by muscle",
    exact: true,
  });
  await expect(radar).toBeVisible();
  for (const [period, chest, calves] of [
    ["7", 1, 0],
    ["84", 3, 1],
    ["365", 3, 1],
    ["28", 2, 0],
  ] as const) {
    await analytics
      .getByLabel("Training comparison period")
      .selectOption(period);
    await expect(
      radar.getByRole("button", {
        name: new RegExp(`^Explore Chest ${chest} working sets,`),
      }),
    ).toBeVisible();
    await expect(
      map.getByRole("button", {
        name: `Calves, ${calves} working ${calves === 1 ? "set" : "sets"} this period`,
        exact: true,
      }),
    ).toBeVisible();
    await expect(map.locator(".muscle-map-readout")).toContainText(
      `${calves} working sets`,
    );
  }
  await expect(
    radar.getByRole("button", { name: /^Explore Calves / }),
  ).toHaveAttribute("aria-pressed", "true");
  await map
    .getByRole("button", {
      name: "Chest, 2 working sets this period",
      exact: true,
    })
    .locator("path")
    .first()
    .click();
  await expect(
    radar.getByRole("button", { name: /^Explore Chest / }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(map.locator(".muscle-log-details")).toContainText("Bench Press");
  await expect(map.locator(".muscle-log-sets")).toHaveCount(2);
  await expect(map.locator(".muscle-log-sets").first()).toContainText(
    "70 kg × 8",
  );
  await expect(map.locator(".muscle-log-sets").last()).toContainText(
    "65 kg × 8",
  );
  await expect(map.getByRole("combobox")).toHaveCount(0);
  const forearms = radar.getByRole("button", { name: /^Explore Forearms / });
  await forearms.focus();
  await forearms.press("Enter");
  await expect(
    map.locator('.muscle-map-region[aria-pressed="true"]'),
  ).toHaveCount(2);
  await expect(map.getByRole("combobox")).toHaveCount(0);
  await expect(map.locator(".muscle-map-readout")).toContainText("Forearms");
  // A real tap inside the web selects its nearest muscle axis and opens its log.
  await radar.scrollIntoViewIfNeeded();
  const tapPoint = await radar.evaluate((element) => {
    const point = new DOMPoint(210, 140).matrixTransform(
      (element as SVGSVGElement).getScreenCTM()!,
    );
    return { x: point.x, y: point.y };
  });
  await page.touchscreen.tap(tapPoint.x, tapPoint.y);
  await expect(
    radar.getByRole("button", { name: /^Explore Chest / }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(map.locator(".muscle-log-details")).toContainText("70 kg × 8");
  await mkdir("artifacts/muscle-tap", { recursive: true });
  await map.screenshot({
    path: `artifacts/muscle-tap/${process.env.MOBILE_ENGINE ?? "chromium"}-chest.png`,
  });

  await radar
    .getByRole("button", { name: /^Explore Calves / })
    .locator("rect")
    .click();
  await expect(
    map.getByRole("button", {
      name: "Calves, 0 working sets this period",
      exact: true,
    }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(map.locator(".muscle-map-readout")).toContainText("1 previous");
  await analytics.locator(".combined-activity-chart > button").last().click();
  await expect(analytics.locator(".activity-selection")).toContainText(
    "30 min",
  );
  await expect(analytics.locator(".activity-selection")).toContainText(
    "560 kg",
  );
  await expect(analytics.locator(".activity-selection dt")).toHaveText([
    "Duration",
    "Volume",
    "Sets",
    "Reps",
  ]);
  await analytics
    .getByRole("button", { name: "Clear chart selection", exact: true })
    .click();
  await expect(analytics.locator(".activity-selection")).toHaveCount(0);
  await mkdir("artifacts/phone-audit", { recursive: true });
  for (const width of [320, 390, 430, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const theme of ["light", "dark"]) {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.evaluate((value) => {
        document.documentElement.dataset.theme = value;
      }, theme);
      for (const section of [analytics, map]) {
        expect(
          await section.evaluate((el) => el.scrollWidth <= el.clientWidth),
        ).toBe(true);
        expect(
          (
            await new AxeBuilder({ page })
              .include(".combined-training, .weekly-muscle-card")
              .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
              .analyze()
          ).violations,
        ).toEqual([]);
      }
      const targets = await radar
        .locator(".linked-radar-target")
        .evaluateAll((nodes) =>
          nodes.map((n) => ({
            width: n.getBoundingClientRect().width,
            height: n.getBoundingClientRect().height,
          })),
        );
      for (const target of targets) {
        expect(target.width).toBeGreaterThanOrEqual(44);
        expect(target.height).toBeGreaterThanOrEqual(44);
      }
      const panels = await map
        .locator(".linked-muscle-panel")
        .evaluateAll((nodes) =>
          nodes.map((n) => ({
            width: n.getBoundingClientRect().width,
            height: n.getBoundingClientRect().height,
            y: n.getBoundingClientRect().y,
          })),
        );
      if ((await map.boundingBox())!.width > 640) {
        expect(Math.abs(panels[0].height - panels[1].height)).toBeLessThan(1);
        expect(Math.abs(panels[0].width - panels[1].width)).toBeLessThan(1);
        expect(panels[0].y).toBe(panels[1].y);
      }
      await analytics.screenshot({
        path: `artifacts/phone-audit/${process.env.MOBILE_ENGINE ?? "chromium"}-${width}-${theme}-combined-chart.png`,
      });
      await map.screenshot({
        path: `artifacts/phone-audit/${process.env.MOBILE_ENGINE ?? "chromium"}-${width}-${theme}-weekly-muscles.png`,
      });
    }
  }
  await page
    .locator("#main-navigation")
    .getByRole("button", { name: "Progress", exact: true })
    .click();
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    const bounds = await page
      .locator(".progress-page > .card")
      .evaluateAll((nodes) =>
        nodes.map((n) => ({
          left: n.getBoundingClientRect().left,
          right: n.getBoundingClientRect().right,
        })),
      );
    expect(bounds.length).toBeGreaterThanOrEqual(4);
    for (const box of bounds) {
      expect(Math.abs(box.left - bounds[0].left)).toBeLessThan(1);
      expect(Math.abs(box.right - bounds[0].right)).toBeLessThan(1);
    }
    expect(
      await page
        .locator(".progress-page")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
  }
  expect((await (await page.request.get("/api/state")).json()).state).toEqual(
    state,
  );
});

test("Home, Workout and Profile fit phones and desktop; compact cards expand and show real record badges", async ({
  page,
}) => {
  await seed(page);
  await mkdir("artifacts/personal-training", { recursive: true });
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const navigate = async (name: "Home" | "Workout" | "Profile") => {
      if (width <= 760) await tab(page, name);
      else
        await page
          .locator("#main-navigation")
          .getByRole("button", {
            name:
              name === "Home"
                ? "Overview"
                : name === "Workout"
                  ? "Routines"
                  : "Profile",
            exact: true,
          })
          .click();
    };
    for (const name of ["Home", "Workout", "Profile"] as const) {
      await navigate(name);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      if (width <= 760) {
        const nav = page.getByRole("navigation", {
          name: "Mobile navigation",
          exact: true,
        });
        await expect(nav.getByRole("button")).toHaveCount(5);
        for (const control of await nav.getByRole("button").all())
          expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(
            44,
          );
      }
      if (name !== "Workout") {
        const cards = page.locator(
          name === "Home"
            ? ".home-workout-feed .workout-feed-card"
            : ".profile-workout-list .workout-feed-card",
        );
        await expect(cards).not.toHaveCount(0);
        for (const entry of await cards.all()) {
          await expect(entry.locator(".avatar, img, .feed-owner")).toHaveCount(
            0,
          );
          await expect(entry.locator("time")).toBeVisible();
          expect((await entry.boundingBox())!.height).toBeLessThanOrEqual(
            width > 760 ? 140 : 180,
          );
          expect(
            (await entry.locator(".workout-feed-open").boundingBox())!.height,
          ).toBeGreaterThanOrEqual(44);
          expect(
            (await entry.locator("summary").boundingBox())!.height,
          ).toBeGreaterThanOrEqual(44);
        }
      }
      await page.screenshot({
        path: `artifacts/personal-training/${process.env.MOBILE_ENGINE ?? "chromium"}-${width}-${name.toLowerCase()}.png`,
      });
    }
  }
  await page.setViewportSize({ width: 390, height: 900 });
  await tab(page, "Profile");
  const card = page.locator(".profile-workout-list .workout-feed-card").first();
  await expect(card.locator(".feed-record")).toHaveText("1 record");
  await expect(card.locator(".feed-movements")).not.toHaveAttribute("open", "");
  await card.locator(".feed-movements > summary").click();
  await expect(card.locator(".feed-movements li")).toContainText("Bench Press");
  await card.getByRole("button", { name: /^View Upper training / }).click();
  await expect(page.getByRole("dialog")).toContainText("70 kg × 8");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await page.getByRole("button", { name: "View history", exact: true }).click();
  await expect(
    page.locator(".history-list .workout-feed-card .avatar"),
  ).toHaveCount(0);
  await expect(page.locator(".history-list time").first()).toBeVisible();
  await tab(page, "Profile");
  await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
  await card.screenshot({
    path: `artifacts/personal-training/${process.env.MOBILE_ENGINE ?? "chromium"}-compact-workout-dark.png`,
  });
  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(axe.violations).toEqual([]);
});

test("the workout hub and compact controls preserve independent drafts and complete automatically without timers", async ({
  page,
}) => {
  const { state } = await seed(page, true);
  await page
    .getByRole("button", { name: "Open navigation", exact: true })
    .click();
  await page
    .locator("#main-navigation")
    .getByRole("button", { name: "Routines", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Resume workout", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /^Continue (?:workout )?entry$/ }),
  ).toBeVisible();
  const routine = page.locator(".routine-card").first();
  await expect(routine.locator(".routine-lineup-preview")).toContainText(
    "Bench Press",
  );
  await expect(routine.getByRole("button", { name: /^Edit / })).toBeVisible();
  await expect(routine.getByRole("button", { name: /^Delete / })).toBeVisible();
  await page
    .getByRole("button", { name: "Routine tools", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText("Import routine");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Resume workout", exact: true })
    .click();
  await expect(
    page
      .locator(".workout-finish-banner")
      .getByRole("button", { name: "Finish workout", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Workout controls", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByLabel("Session notes", { exact: true })
    .fill("Edited in compact controls");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Save & close", exact: true })
    .click();
  await tab(page, "Profile");
  await tab(page, "Workout");
  const movement = page.locator("#movement-bench");
  await movement.locator(".exercise-cues > summary").click();
  await movement
    .getByRole("button", { name: "Review targets", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText(
    "Targets for Bench Press",
  );
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await movement.locator(".exercise-cues > summary").click();
  const firstRow = movement.locator(".set-row").first();
  const positions = await firstRow.evaluate((row) => {
    const rect = (selector: string) => {
      const box = row.querySelector(selector)!.getBoundingClientRect();
      return { x: box.x, y: box.y, bottom: box.bottom };
    };
    return {
      number: rect(".set-type-select"),
      weight: rect(".workout-number:nth-child(3)"),
      reps: rect(".workout-number:nth-child(4)"),
      previous: rect(".previous-set"),
    };
  });
  expect(Math.abs(positions.number.y - positions.weight.y)).toBeLessThan(2);
  expect(Math.abs(positions.weight.y - positions.reps.y)).toBeLessThan(2);
  expect(positions.previous.y).toBeGreaterThanOrEqual(positions.weight.bottom);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: `artifacts/personal-training/${process.env.MOBILE_ENGINE ?? "chromium"}-logging.png`,
  });
  await expect(movement.locator(".previous-set").first()).toContainText(
    "70 × 8",
  );
  for (let i = 1; i <= state.draft!.exercises[0].sets.length; i++) {
    const picker = movement.getByRole("combobox", {
      name: `Choose Bench Press set ${i} weight`,
      exact: true,
    });
    await picker.selectOption("range");
    await picker.selectOption("75");
    await movement
      .getByLabel(`Choose Bench Press set ${i} reps`, { exact: true })
      .selectOption("8");
  }
  await expect(page.locator(".rest-timer")).toHaveCount(0);
  await expect(page.getByRole("checkbox", { name: /complete/i })).toHaveCount(
    0,
  );
  await page
    .locator(".workout-finish-banner")
    .getByRole("button", { name: "Finish workout", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText("Workout saved");
  await expect(page.locator(".sync-status")).toContainText("Synced");
  const after = (await (await page.request.get("/api/state")).json()).state;
  expect(after.draft).toBeNull();
  expect(after.manualDraft).toEqual(state.manualDraft);
  expect(after.workouts).toHaveLength(state.workouts.length + 1);
  expect(after.workouts.at(-1).notes).toBe("Edited in compact controls");
});

test("an empty profile shows honest totals and neutral linked muscle diagrams", async ({
  page,
}) => {
  await page.request.post("/api/auth/signup", {
    headers,
    data: {
      name: "New Athlete",
      email: `empty-${randomUUID()}@replog.test`,
      password: "Personal-training-test-2026",
    },
  });
  await page.goto("/");
  await tab(page, "Profile");
  await expect(page.locator(".training-totals dd")).toHaveText([
    "0 min",
    "0 kg",
    "0",
    "0",
  ]);
  const map = page.getByRole("region", {
    name: "Muscle balance",
    exact: true,
  });
  await expect(map).toContainText("0 of 11 groups");
  await map
    .getByRole("group", { name: "Working sets by muscle", exact: true })
    .getByRole("button", { name: /^Explore Forearms / })
    .locator("rect")
    .click();
  await expect(map.locator(".muscle-map-readout")).toContainText(
    "0 working sets",
  );
  await expect(
    page.getByRole("button", { name: "Add your photo", exact: true }),
  ).toBeVisible();
});

test("five compact tabs open each destination directly and resume a saved workout", async ({
  page,
}) => {
  await seed(page, true);
  await mkdir("artifacts/mobile-navigation", { recursive: true });
  const navigation = page.getByRole("navigation", {
    name: "Mobile navigation",
    exact: true,
  });
  for (const width of [320, 390, 430, 667]) {
    await page.setViewportSize({ width, height: width === 667 ? 375 : 844 });
    for (const theme of ["light", "dark"]) {
      await page.evaluate((theme) => {
        document.documentElement.dataset.theme = theme;
      }, theme);
      for (const [name, destination] of [
        ["Home", "overview"],
        ["History", "history"],
        ["Workout", "workout"],
        ["Progress", "progress"],
        ["Profile", "profile"],
      ]) {
        await navigation.getByRole("button", { name, exact: true }).click();
        await expect(page.locator(`.page-${destination}`)).toBeVisible();
        await expect(navigation.locator('[aria-current="page"]')).toHaveCount(
          1,
        );
        await expect(
          navigation.getByRole("button", { name, exact: true }),
        ).toHaveAttribute("aria-current", "page");
        await expect(
          page.getByRole("button", { name: "Open navigation", exact: true }),
        ).toHaveAttribute("aria-expanded", "false");
        const boxes = await navigation
          .getByRole("button")
          .evaluateAll((buttons) =>
            buttons.map((button) => {
              const r = button.getBoundingClientRect();
              return {
                x: r.x,
                right: r.right,
                width: r.width,
                height: r.height,
              };
            }),
          );
        expect(boxes).toHaveLength(5);
        for (const [index, box] of boxes.entries()) {
          expect(box.width).toBeGreaterThanOrEqual(44);
          expect(box.height).toBeGreaterThanOrEqual(44);
          expect(box.x).toBeGreaterThanOrEqual(0);
          expect(box.right).toBeLessThanOrEqual(width);
          if (index)
            expect(box.x).toBeGreaterThanOrEqual(boxes[index - 1].right);
        }
        expect((await navigation.boundingBox())!.height).toBeLessThanOrEqual(
          64,
        );
        const navBox = (await navigation.boundingBox())!;
        expect(navBox.x).toBe(0);
        expect(navBox.width).toBe(width);
        expect(navBox.y + navBox.height).toBe(page.viewportSize()!.height);
        expect(
          await navigation.evaluate(
            (node) => getComputedStyle(node).borderBottomLeftRadius,
          ),
        ).toBe("0px");
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
      }
      await navigation.screenshot({
        path: `artifacts/mobile-navigation/${process.env.MOBILE_ENGINE ?? "chromium"}-${width}-${theme}.png`,
      });
      if (width === 390 && theme === "light") {
        await page.screenshot({
          path: `artifacts/mobile-navigation/${process.env.MOBILE_ENGINE ?? "chromium"}-390-full-page.png`,
        });
      }
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const workoutTab = navigation.getByRole("button", {
    name: "Workout",
    exact: true,
  });
  await expect(workoutTab).toHaveAccessibleDescription(
    "Resume your unfinished workout",
  );
  await workoutTab.click();
  await expect(page.locator(".workout-page")).toBeVisible();
  await expect(page.locator(".nav-draft-dot")).toBeVisible();
  await tab(page, "Profile");
  await page
    .getByRole("button", { name: "Open settings", exact: true })
    .click();
  await expect(
    navigation.getByRole("button", { name: "Profile", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  const stored = (await (await page.request.get("/api/state")).json()).state;
  expect(stored.draft).toBeTruthy();
  expect(stored.manualDraft.notes).toBe("Keep my unfinished entry");
  await tab(page, "Home");
  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(axe.violations).toEqual([]);
});

test("phone profile shortcuts precede charts and Progress uses one compact header", async ({
  page,
}) => {
  await seed(page);
  await mkdir("artifacts/compact-pages", { recursive: true });
  for (const width of [320, 390, 430, 667, 1440]) {
    await page.setViewportSize({ width, height: width === 667 ? 375 : 844 });
    for (const theme of ["light", "dark"]) {
      await page.evaluate((theme) => {
        document.documentElement.dataset.theme = theme;
      }, theme);
      await visitSection(page, "Profile");
      const shortcuts = page.locator(".profile-shortcuts");
      await expect(shortcuts.getByRole("button")).toHaveCount(
        width <= 760 ? 4 : 6,
      );
      const charts = page.locator(".profile-page .training-analytics").first();
      expect(
        (await shortcuts.boundingBox())!.y +
          (await shortcuts.boundingBox())!.height,
      ).toBeLessThanOrEqual((await charts.boundingBox())!.y);
      if (width <= 430)
        expect(
          (await shortcuts.boundingBox())!.y +
            (await shortcuts.boundingBox())!.height,
        ).toBeLessThan(700);
      for (const button of await shortcuts.getByRole("button").all())
        expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await page.screenshot({
        path: `artifacts/compact-pages/${process.env.MOBILE_ENGINE ?? "chromium"}-${width}-${theme}-profile.png`,
      });
      await visitSection(page, "Progress");
      const header = page.locator(".progress-intro");
      if (width <= 760) {
        expect((await header.boundingBox())!.height).toBeLessThanOrEqual(48);
        const title = await header.locator("h1").boundingBox();
        for (const button of await header.getByRole("button").all()) {
          const b = (await button.boundingBox())!;
          expect(b.height).toBeGreaterThanOrEqual(44);
          expect(b.x).toBeGreaterThanOrEqual(title!.x + title!.width);
          expect(b.y).toBeLessThan(title!.y + title!.height);
        }
      }
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.screenshot({
        path: `artifacts/compact-pages/${process.env.MOBILE_ENGINE ?? "chromium"}-${width}-${theme}-progress.png`,
      });
      const axe = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      expect(axe.violations).toEqual([]);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .getByRole("button", { name: "Measurements & photos", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText("Body progress");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await page.getByRole("button", { name: "Log weight", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("clearable search and empty filter recovery restore exercises and workout history", async ({
  page,
}) => {
  await seed(page);
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await visitSection(page, "Exercises");
    const search = page.getByRole("searchbox", {
      name: "Search movements",
      exact: true,
    });
    await search.fill("zzzz impossible exercise");
    await expect(page.locator(".library-exercise")).toHaveCount(0);
    const clear = page.getByRole("button", {
      name: "Clear search movements",
      exact: true,
    });
    expect((await clear.boundingBox())!.width).toBeGreaterThanOrEqual(44);
    await clear.click();
    await expect(search).toBeFocused();
    await expect(search).toHaveValue("");
    await expect(page.locator(".library-exercise").first()).toBeVisible();
    await search.fill("bench");
    await page
      .getByLabel("Primary muscle", { exact: true })
      .selectOption("Calves");
    await page.getByLabel("Equipment", { exact: true }).selectOption("Cable");
    await page
      .getByRole("button", { name: "Reset exercise filters", exact: true })
      .click();
    await expect(search).toHaveValue("");
    await expect(
      page.getByLabel("Primary muscle", { exact: true }),
    ).toHaveValue("All muscles");
    await expect(page.getByLabel("Equipment", { exact: true })).toHaveValue(
      "All equipment",
    );
    await expect(page.locator(".library-exercise").first()).toBeVisible();
    await visitSection(page, "History");
    const historySearch = page.getByRole("searchbox", {
      name: "Search workout history",
      exact: true,
    });
    await historySearch.fill("zzzz no workout");
    await page
      .getByRole("button", {
        name: "Clear search workout history",
        exact: true,
      })
      .click();
    await expect(historySearch).toBeFocused();
    await expect(page.locator(".history-item").first()).toBeVisible();
    await page
      .getByLabel("Filter workouts by month", { exact: true })
      .fill("2000-01");
    await historySearch.fill("zzzz no workout");
    await page
      .getByRole("button", { name: "Show all workouts", exact: true })
      .click();
    await expect(historySearch).toHaveValue("");
    await expect(
      page.getByLabel("Filter workouts by month", { exact: true }),
    ).toHaveValue("");
    await expect(page.locator(".history-item").first()).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
});
