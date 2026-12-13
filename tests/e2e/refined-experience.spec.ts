import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { mkdir } from "node:fs/promises";
import { initialState } from "../../src/lib/exercises";
import { makeDraft, localDate } from "../../src/lib/training";
import { addDays } from "../../src/lib/planning";
import { normalizeUnits } from "../../src/lib/units";
import {
  visitSection,
  chooseWorkoutExercise,
  workoutExerciseAction,
} from "./app-navigation";
import type { AppState } from "../../src/lib/model";

test.use({
  browserName: process.env.MOBILE_ENGINE === "webkit" ? "webkit" : "chromium",
  hasTouch: true,
  reducedMotion: "reduce",
});
const origin = process.env.E2E_ORIGIN ?? "http://127.0.0.1:3109";
async function seed(page: Page, live = false, history = false) {
  expect(
    (
      await page.request.post("/api/auth/signup", {
        headers: { origin },
        data: {
          name: "Refinement Athlete",
          email: `refined-${randomUUID()}@replog.test`,
          password: "Refinements-test-2026",
        },
      })
    ).ok(),
  ).toBeTruthy();
  const remote = await (await page.request.get("/api/state")).json();
  const state = normalizeUnits(initialState());
  const routine = state.routines[0];
  routine.exercises = ["bench", "row", "lat-pulldown"].map((exerciseId) => ({
    exerciseId,
    sets: 3,
    repMin: 6,
    repMax: 10,
    rest: 0,
    notes: "",
  }));
  // Use library IDs from this account instead of assuming a pulldown alias.
  routine.exercises[2].exerciseId = state.routines[1].exercises[0].exerciseId;
  if (live) state.draft = makeDraft(state, routine.id);
  if (history) {
    state.dailySteps = Array.from({ length: 7 }, (_, i) => ({
      date: addDays(localDate(), i - 7),
      steps: 8000 + i * 250,
    }));
    state.workouts = [-20, -3, -1].map((days, i) => {
      const draft = makeDraft(state, routine.id);
      const date = addDays(localDate(), days);
      return {
        ...draft,
        id: randomUUID(),
        startedAt: new Date(date + "T10:00:00").toISOString(),
        completedAt: new Date(date + "T11:00:00").toISOString(),
        duration: 3600,
        exercises: draft.exercises.map((exercise) => ({
          ...exercise,
          sets: exercise.sets.map((set) => ({
            ...set,
            weight: 50 + i * 2.5,
            reps: 8,
            done: true,
            entered: { weight: true, reps: true },
          })),
        })),
      };
    });
    state.measurements = [-20, -1].map((days, i) => ({
      id: randomUUID(),
      date: addDays(localDate(), days),
      weight: 80 - i,
      note: "",
    }));
  }
  expect(
    (
      await page.request.put("/api/state", {
        headers: { origin },
        data: { state, version: remote.version },
      })
    ).ok(),
  ).toBeTruthy();
  await page.goto("/");
  await expect(page.locator(".sync-status")).toContainText("Synced");
  return state;
}
async function remote(page: Page): Promise<AppState> {
  return (await (await page.request.get("/api/state")).json()).state;
}
async function fits(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBeTruthy();
}
async function screenshot(page: Page, name: string) {
  await mkdir("artifacts/refined-experience", { recursive: true });
  await page.screenshot({
    path: `artifacts/refined-experience/${process.env.MOBILE_ENGINE ?? "chromium"}-${name}.png`,
    fullPage: false,
  });
}

test("Home metric tiles provide compact editable steps and pounds", async ({
  page,
}) => {
  await seed(page);
  for (const width of [320, 390, 430, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await fits(page);
    await expect(page.getByRole("heading", { name: "Today." })).toBeVisible();
    await expect(page.locator(".home-history-shortcut")).toHaveCount(0);
    if (width <= 760)
      expect(
        (await page.locator(".page-overview .intro-row").first().boundingBox())!
          .height,
      ).toBeLessThanOrEqual(64);
    const quick = page.getByRole("button", { name: /Log today's steps/ });
    expect((await quick.boundingBox())!.height).toBeLessThanOrEqual(130);
    await quick.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Date", { exact: true })).toHaveValue(
      localDate(),
    );
    await expect(dialog.locator(".steps-goal-form")).not.toBeVisible();
    await expect(dialog.locator(".steps-history")).not.toBeVisible();
    const date = await dialog.locator(".steps-date-control").boundingBox();
    const steps = await dialog
      .getByLabel("Total steps", { exact: true })
      .boundingBox();
    expect(date!.x + date!.width).toBeLessThanOrEqual(steps!.x);
    await expect(
      dialog.getByRole("button", { name: "Save steps" }),
    ).toBeInViewport();
    await screenshot(page, `${width}-steps`);
    await dialog.getByRole("button", { name: "Close" }).click();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: /Log today's steps/ }).click();
  let dialog = page.getByRole("dialog");
  await dialog.getByLabel("Total steps", { exact: true }).fill("12649");
  await expect(dialog.getByLabel("Total steps", { exact: true })).toHaveValue(
    "12,649",
  );
  await dialog.getByRole("button", { name: "Save steps", exact: true }).click();
  await dialog.locator("summary", { hasText: /^Step history$/ }).click();
  await dialog
    .getByRole("button", { name: `Edit steps for ${localDate()}`, exact: true })
    .click();
  await dialog.getByLabel("Total steps", { exact: true }).fill("13000");
  await dialog
    .getByRole("button", { name: "Update steps", exact: true })
    .click();
  await expect
    .poll(
      async () =>
        (await remote(page)).dailySteps?.find((row) => row.date === localDate())
          ?.steps,
    )
    .toBe(13000);
  await dialog.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Log weight", exact: true }).click();
  dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("region", { name: "Bodyweight history" }),
  ).not.toBeVisible();
  await dialog.getByLabel("Bodyweight entry unit").selectOption("lb");
  await dialog.getByLabel("Bodyweight (lbs)", { exact: true }).fill("176");
  await screenshot(page, "bodyweight-quick-entry");
  await dialog.getByRole("button", { name: "Save weight" }).click();
  await expect
    .poll(async () => (await remote(page)).measurements.length)
    .toBe(1);
  await dialog.locator("summary", { hasText: /^Weigh-in history$/ }).click();
  await expect(dialog.locator(".bodyweight-history-row")).toContainText(
    "176 lbs",
  );
  await fits(page);
});

test("visual Home stays concise and its muscle map and week strip open actual logs", async ({
  page,
}) => {
  const state = await seed(page, false, true);
  const current = await (await page.request.get("/api/state")).json();
  const latest = state.workouts.at(-1)!;
  latest.startedAt = new Date().toISOString();
  latest.completedAt = new Date().toISOString();
  await page.request.put("/api/state", {
    headers: { origin },
    data: { state, version: current.version },
  });
  await page.reload();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const theme of ["light", "dark"]) {
    await page.evaluate((theme) => {
      localStorage.setItem("replog-theme", theme);
      document.documentElement.dataset.theme = theme;
    }, theme);
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      await fits(page);
      await expect(page.locator(".home-metric")).toHaveCount(3);
      await expect(page.locator(".home-recent-list > button")).toHaveCount(2);
      await expect(page.locator(".home-section-collapsed:visible")).toHaveCount(
        0,
      );
      const calendar = page.locator(".training-calendar-compact");
      await expect(calendar.locator(".week-day")).toHaveCount(7);
      await expect(calendar.locator(".week-day").first()).toContainText("Sun");
      await expect(calendar.locator(".week-day").last()).toContainText("Sat");
      if (width <= 390) {
        expect((await calendar.boundingBox())!.height).toBeLessThan(200);
        expect(
          (await page.locator(".home-dashboard").boundingBox())!.height,
        ).toBeLessThan(1150);
      }
      const body = page.getByRole("button", {
        name: /^Muscles trained this week:/,
      });
      await body.click();
      await expect(
        page.getByRole("dialog", { name: "Muscles trained this week" }),
      ).toBeVisible();
      await page
        .getByRole("dialog")
        .getByRole("button", { name: /^Chest,/ })
        .first()
        .locator("path")
        .first()
        .click();
      const dialog = page.getByRole("dialog");
      await expect(
        dialog.getByRole("heading", { name: "Chest this week" }),
      ).toBeVisible();
      await expect(dialog.locator(".muscle-log-list")).toContainText(
        "Bench Press",
      );
      await expect(dialog.locator(".muscle-log-sets").first()).toContainText(
        "8",
      );
      await dialog.getByRole("button", { name: "Close dialog" }).click();
      await page.evaluate(() => scrollTo(0, 0));
      await screenshot(page, `${width}-${theme}-visual-home`);
      if (width === 390 || width === 1440)
        await page.screenshot({
          path: `artifacts/refined-experience/${process.env.MOBILE_ENGINE ?? "chromium"}-${width}-${theme}-visual-home-full.png`,
          fullPage: true,
        });
    }
  }
  await page.locator('.training-calendar-compact [aria-current="date"]').click();
  await expect(page.getByRole("dialog")).toContainText(latest.name);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Close dialog" })
    .click();
  await page.locator(".home-recent-list > button").first().click();
  await expect(page.getByRole("dialog")).toContainText(latest.name);
  expect(errors).toEqual([]);
});

test("compact workout navigation, date-grouped history and Settings preserve entered values", async ({
  page,
}) => {
  const state = await seed(page, true, true);
  const versioned = await (await page.request.get("/api/state")).json();
  const evening = structuredClone(state.workouts.at(-1)!);
  evening.id = randomUUID();
  evening.name = "Evening session";
  evening.startedAt = new Date(
    addDays(localDate(), -1) + "T18:00:00",
  ).toISOString();
  evening.completedAt = new Date(
    addDays(localDate(), -1) + "T18:30:00",
  ).toISOString();
  evening.exercises.forEach((exercise) =>
    exercise.sets.forEach((row) => (row.id = randomUUID())),
  );
  state.workouts.push(evening);
  expect(
    (
      await page.request.put("/api/state", {
        headers: { origin },
        data: { state, version: versioned.version },
      })
    ).ok(),
  ).toBeTruthy();
  await page.reload();
  await page.locator(".resume-banner").click();
  const suggestionTray = page.locator(".session-suggestions");
  const suggestionsToggle = suggestionTray.getByRole("button", {
    name: /^Exercise suggestions/,
  });
  await expect(suggestionsToggle).toHaveAttribute("aria-expanded", "false");
  await expect(suggestionTray.locator(".suggestion-list")).toHaveCount(0);
  await suggestionsToggle.click();
  await expect(suggestionTray.locator(".suggestion-list")).toBeVisible();
  await suggestionTray
    .getByRole("button", { name: /^Add suggested/ })
    .first()
    .click();
  await expect(suggestionsToggle).toHaveAttribute("aria-expanded", "false");
  await expect(suggestionTray.locator(".suggestion-list")).toHaveCount(0);
  await expect
    .poll(async () => (await remote(page)).draft?.exercises.length)
    .toBe(state.draft!.exercises.length + 1);
  await suggestionsToggle.click();
  await visitSection(page, "Home");
  await page.locator(".resume-banner").click();
  await expect(suggestionsToggle).toHaveAttribute("aria-expanded", "false");
  await expect(suggestionTray.locator(".suggestion-list")).toHaveCount(0);
  await mkdir("artifacts/refined-experience", { recursive: true });
  await suggestionTray.screenshot({
    path: "artifacts/refined-experience/closed-exercise-suggestions.png",
  });
  await page.evaluate(() => scrollTo(0, 0));
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await fits(page);
    const first = (await page
      .getByLabel("Choose Bench Press set 1 reps", { exact: true })
      .boundingBox())!;
    const finish = (await page
      .locator(".workout-finish-banner")
      .boundingBox())!;
    expect(first.y + first.height).toBeLessThan(finish.y);
    await expect(
      page.getByRole("button", { name: "Previous exercise", exact: true }),
    ).toBeDisabled();
  }
  await page
    .getByLabel("Choose Bench Press set 1 reps", { exact: true })
    .selectOption("8");
  await page
    .getByLabel("Choose Bench Press set 1 weight", { exact: true })
    .selectOption("range");
  await page
    .getByLabel("Choose Bench Press set 1 weight", { exact: true })
    .selectOption("50");
  await page
    .getByRole("button", { name: "Next exercise", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: /^Choose exercise:/ }),
  ).toContainText("Barbell Row");
  await page
    .getByRole("button", { name: "Previous exercise", exact: true })
    .click();
  await expect(
    page.getByLabel("Choose Bench Press set 1 weight", { exact: true }),
  ).toHaveValue("50");
  await page
    .getByRole("button", { name: "More for Bench Press", exact: true })
    .click();
  await page
    .getByRole("dialog", { name: "Bench Press options", exact: true })
    .getByRole("button", { name: "Notes & cues", exact: true })
    .click();
  await page
    .getByLabel("Bench Press form cues", { exact: true })
    .fill("Pause at the bottom");
  await expect
    .poll(async () => (await remote(page)).draft?.exercises[0].notes)
    .toBe("Pause at the bottom");
  await page
    .getByRole("dialog", { name: "Bench Press notes", exact: true })
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await page.evaluate(() => scrollTo(0, 0));
  await screenshot(page, "compact-live-workout");
  await visitSection(page, "History");
  const group = page.locator(".history-day-group").first();
  await expect(group.locator(".history-session-row")).toHaveCount(2);
  await expect(group.locator(".history-day-heading")).toContainText(
    "2 sessions",
  );
  await group.getByRole("button", { name: /^View Evening session/ }).click();
  await expect(page.getByRole("dialog")).toContainText("Evening session");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await screenshot(page, "grouped-history");
  await visitSection(page, "Settings");
  await expect(page.locator(".settings-section")).toHaveCount(5);
  await expect(page.locator(".settings-section[open]")).toHaveCount(0);
  await page.locator("#settings-units > summary").click();
  await page
    .getByRole("group", { name: "Default workout unit", exact: true })
    .getByRole("button", { name: "lbs", exact: true })
    .click();
  await expect.poll(async () => (await remote(page)).settings.unit).toBe("lb");
  await page.locator("#settings-units > summary").click();
  await expect(page.locator("#settings-units > summary")).toContainText(
    "Workouts lbs",
  );
  await page.locator("#settings-training-settings > summary").click();
  await page.getByLabel("Weekly workout goal", { exact: true }).fill("5");
  await page.locator("#settings-appearance > summary").click();
  await expect(
    page.getByLabel("Weekly workout goal", { exact: true }),
  ).toHaveValue("5");
  await page
    .getByRole("button", { name: "Save training preferences", exact: true })
    .click();
  await expect
    .poll(async () => (await remote(page)).settings.weeklyGoal)
    .toBe(5);
  await page.locator("#settings-training-settings > summary").click();
  await page.locator("#settings-appearance > summary").click();
  await screenshot(page, "compact-settings");
  await visitSection(page, "Home");
  await visitSection(page, "Settings");
  await expect(
    page.locator("#settings-training-settings > summary"),
  ).toContainText("5 workouts/week");
  const saved = await remote(page);
  expect(saved.workouts).toEqual(state.workouts);
  expect(saved.draft?.exercises[0].sets[0]).toMatchObject({
    weight: 50,
    reps: 8,
    done: true,
  });
  await fits(page);
});

test("phone focus, blank reps and Undo preserve subsequent edits", async ({
  page,
}) => {
  const state = await seed(page, true);
  await page.locator(".resume-banner").click();
  const cards = page.locator(".workout-exercise:visible");
  await expect(cards).toHaveCount(1);
  await expect(
    page.getByRole("button", { name: /^Choose exercise:/ }),
  ).toBeVisible();
  await expect(
    page.getByLabel("Choose Bench Press set 1 reps", { exact: true }),
  ).toHaveValue("");
  await page.getByLabel("Remove Bench Press set 2", { exact: true }).click();
  await page
    .getByLabel("Choose Bench Press set 1 reps", { exact: true })
    .selectOption("8");
  await page
    .getByLabel("Choose Bench Press set 1 weight", { exact: true })
    .selectOption("range");
  await page
    .getByLabel("Choose Bench Press set 1 weight", { exact: true })
    .selectOption("50");
  await page.getByRole("button", { name: "Undo removal", exact: true }).click();
  await expect(
    page.getByLabel("Choose Bench Press set 1 weight", { exact: true }),
  ).toHaveValue("50");
  await expect(
    page.getByLabel("Remove Bench Press set 3", { exact: true }),
  ).toBeVisible();
  await expect
    .poll(async () => (await remote(page)).draft?.exercises[0].sets.length)
    .toBe(3);
  await chooseWorkoutExercise(page, "Barbell Row");
  await expect(cards).toHaveCount(1);
  await page
    .getByLabel("Choose Barbell Row set 1 reps", { exact: true })
    .selectOption("9");
  // Remove the first exercise, then edit the remaining one before undoing removal.
  await chooseWorkoutExercise(page, "Bench Press");
  await workoutExerciseAction(page, "Bench Press", "Remove");
  await page.getByRole("button", { name: "Remove exercise and sets" }).click();
  await chooseWorkoutExercise(page, "Barbell Row");
  await page
    .getByLabel("Choose Barbell Row set 1 reps", { exact: true })
    .selectOption("10");
  await page.getByRole("button", { name: "Undo removal", exact: true }).click();
  await expect
    .poll(
      async () =>
        (await remote(page)).draft?.exercises.find(
          (e) => e.exerciseId === "row",
        )?.sets[0].reps,
    )
    .toBe(10);
  await expect
    .poll(async () => (await remote(page)).draft?.exercises.length)
    .toBe(state.draft!.exercises.length);
  await expect(
    page.getByRole("button", { name: "Finish workout", exact: true }),
  ).toHaveCount(1);
  await fits(page);
  await screenshot(page, "focused-logger");
  await chooseWorkoutExercise(page, "Bench Press");
  for (const index of [2, 3]) {
    await page
      .getByLabel(`Choose Bench Press set ${index} reps`, { exact: true })
      .selectOption("8");
    await page
      .getByLabel(`Choose Bench Press set ${index} weight`, { exact: true })
      .selectOption("50");
  }
  await expect(page.locator("#exercise-body-bench")).toBeHidden();
});

test("routine editing has compact targets, accessible reorder and secondary options", async ({
  page,
}) => {
  const state = await seed(page);
  await visitSection(page, "Routines");
  const card = page
    .locator(".routine-card")
    .filter({
      has: page.getByRole("heading", {
        name: state.routines[0].name,
        exact: true,
      }),
    })
    .first();
  await expect(
    card.getByRole("button", {
      name: `Delete ${state.routines[0].name}`,
      exact: true,
    }),
  ).not.toBeVisible();
  await card
    .getByRole("button", {
      name: `Edit ${state.routines[0].name}`,
      exact: true,
    })
    .click();
  const dialog = page.getByRole("dialog");
  const rows = dialog.locator(".routine-edit-item");
  await expect(rows).toHaveCount(3);
  await page.setViewportSize({ width: 1440, height: 900 });
  await dialog
    .locator(".modal-body")
    .evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await rows.first().locator(".routine-drag-handle").dragTo(rows.last());
  await expect(rows.last()).toContainText("Bench Press");
  await rows.last().locator(".routine-drag-handle").dragTo(rows.first());
  await expect(rows.first()).toContainText("Bench Press");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    rows.first().getByLabel("Exercise notes", { exact: true }),
  ).not.toBeVisible();
  await expect(dialog.locator(".routine-target-fields:visible")).toHaveCount(0);
  await rows
    .first()
    .getByRole("button", { name: /^Edit targets for / })
    .click();
  await rows
    .first()
    .getByRole("button", { name: "Move exercise down", exact: true })
    .click();
  await rows
    .first()
    .getByRole("button", { name: /^Edit targets for / })
    .click();
  await expect(dialog.locator(".routine-target-fields:visible")).toHaveCount(1);
  await rows.first().getByText("Notes", { exact: true }).click();
  await rows
    .first()
    .getByLabel("Exercise notes", { exact: true })
    .fill("Keep chest supported");
  await rows.first().getByLabel("Sets", { exact: true }).fill("0");
  await rows
    .first()
    .getByRole("button", { name: /^Edit targets for / })
    .click();
  await dialog
    .getByRole("button", { name: "Save routine", exact: true })
    .click();
  await expect(rows.first().locator(".routine-target-fields")).toBeVisible();
  await expect(dialog.getByRole("alert")).toContainText("Review");
  await rows.first().getByLabel("Sets", { exact: true }).fill("2");
  await screenshot(page, "routine-editor");
  await dialog
    .getByRole("button", { name: "Save routine", exact: true })
    .click();
  await expect
    .poll(async () => (await remote(page)).routines[0].exercises[0].exerciseId)
    .toBe("row");
  await expect
    .poll(async () => (await remote(page)).routines[0].exercises[0].notes)
    .toBe("Keep chest supported");
  await card.locator(".routine-options > summary").click();
  await expect(
    card.getByRole("button", {
      name: `Delete ${state.routines[0].name}`,
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    card.getByRole("button", {
      name: `Share ${state.routines[0].name}`,
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.locator(".toast")).toHaveCSS("position", "static");
  await page.getByRole("button", { name: "Dismiss message" }).click();
  await fits(page);
});

test("Progress findings and both muscle charts share one range with weight and strength", async ({
  page,
}) => {
  await seed(page, false, true);
  await page
    .getByRole("button", { name: "Training insights", exact: true })
    .click();
  await expect(page.locator(".progress-page")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const focus = page.getByRole("region", {
    name: "Training insights",
    exact: true,
  });
  await expect(focus).toContainText("3 training days");
  await expect(page.getByLabel("Training comparison period")).toHaveCount(1);
  await expect(page.getByLabel("Bodyweight and strength period")).toHaveCount(
    0,
  );
  await page.getByLabel("Training comparison period").selectOption("7");
  await expect(focus).toContainText("2 training days");
  const muscles = page.getByRole("region", {
    name: "Muscle balance",
    exact: true,
  });
  const range = `${new Date(addDays(localDate(), -6) + "T12:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" })}`;
  await expect(muscles).toContainText(range);
  await expect(page.locator(".activity-comparison")).toContainText(
    "2 workouts",
  );
  await expect(page.locator(".overall-strength-summary")).toContainText(
    "Baseline",
  );
  await page.getByLabel("Training comparison period").selectOption("28");
  await expect(page.locator(".overall-strength-summary")).not.toContainText(
    "Baseline",
  );
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await fits(page);
    for (const theme of ["light", "dark"]) {
      await page.evaluate(
        (value) => (document.documentElement.dataset.theme = value),
        theme,
      );
      expect(
        (
          await new AxeBuilder({ page })
            .include(".progress-focus")
            .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
            .analyze()
        ).violations,
      ).toEqual([]);
      await screenshot(page, `${width}-${theme}-progress`);
    }
  }
  await page
    .getByRole("button", { name: "Review plan & evidence", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Your training insights" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Next workout", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
});

test("today's completed recap stays compact and can start another session", async ({
  page,
}) => {
  const state = await seed(page, false, true);
  const current = await (await page.request.get("/api/state")).json();
  state.workouts[2].startedAt = new Date(Date.now() - 1800000).toISOString();
  state.workouts[2].completedAt = new Date(Date.now() - 60000).toISOString();
  expect(
    (
      await page.request.put("/api/state", {
        headers: { origin },
        data: { state, version: current.version },
      })
    ).ok(),
  ).toBeTruthy();
  await page.reload();
  const card = page.getByRole("region", {
    name: "Today's workout summary",
    exact: true,
  });
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(card).toBeVisible();
    expect((await card.boundingBox())!.height).toBeLessThanOrEqual(290);
    await expect(
      card.getByRole("button", { name: "Start another workout", exact: true }),
    ).toBeHidden();
    const action = await card
      .getByRole("button", { name: "More workout actions" })
      .boundingBox();
    const view = await card
      .getByRole("button", { name: "View workout", exact: true })
      .boundingBox();
    expect(
      Math.abs(action!.y + action!.height / 2 - view!.y - view!.height / 2),
    ).toBeLessThanOrEqual(1);
    await expect(
      card.locator(".completed-session-heading .session-card-icon"),
    ).toBeVisible();
    await fits(page);
    await screenshot(page, `${width}-today-recap`);
  }
  await card.getByRole("button", { name: "More workout actions" }).click();
  await card
    .getByRole("button", { name: "Start another workout", exact: true })
    .click();
  await expect(page.locator(".workout-page")).toBeVisible();
  await expect.poll(async () => (await remote(page)).workouts.length).toBe(3);
});

test("quick entry remains inside the keyboard viewport with Save reachable", async ({
  page,
}) => {
  await seed(page);
  await page.getByRole("button", { name: /Log today's steps/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Total steps", { exact: true }).focus();
  await page.evaluate(() => {
    Object.defineProperty(visualViewport, "height", {
      configurable: true,
      value: 340,
    });
    Object.defineProperty(visualViewport, "offsetTop", {
      configurable: true,
      value: 42,
    });
    visualViewport!.dispatchEvent(new Event("resize"));
  });
  await expect(page.locator("html")).toHaveClass(/keyboard-open/);
  await expect
    .poll(async () => {
      const box = await dialog.boundingBox();
      return box && box.y >= 42 && box.y + box.height <= 382;
    })
    .toBeTruthy();
  const save = await dialog
    .getByRole("button", { name: "Save steps", exact: true })
    .boundingBox();
  expect(save!.y).toBeGreaterThanOrEqual(42);
  expect(save!.y + save!.height).toBeLessThanOrEqual(382);
  await screenshot(page, "steps-keyboard");
});

test("Home layout and tab filters remember choices without changing training data", async ({
  page,
}) => {
  await seed(page, false, true);
  const before = await remote(page);
  const sections = page.getByRole("region", { name: "Your Home sections" });
  await sections.getByRole("button", { name: "Customize Home" }).click();
  await sections
    .getByRole("checkbox", { name: "At a glance", exact: true })
    .uncheck();
  await sections
    .getByRole("button", { name: "Move Recent workouts up" })
    .click();
  await sections.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.locator('[data-home-section="metrics"]')).toBeHidden();
  const order = await page
    .locator("[data-home-section]")
    .evaluateAll((elements) =>
      elements.map((element) => element.getAttribute("data-home-section")),
    );
  await page.reload();
  await expect(page.locator('[data-home-section="metrics"]')).toBeHidden();
  expect(
    await page
      .locator("[data-home-section]")
      .evaluateAll((elements) =>
        elements.map((element) => element.getAttribute("data-home-section")),
      ),
  ).toEqual(order);
  await visitSection(page, "History");
  await page.getByLabel("Filter workouts by month").fill("");
  await page
    .getByLabel("Search workout history", { exact: true })
    .fill(before.routines[0].name);
  await visitSection(page, "Progress");
  await page.getByLabel("Training comparison period").selectOption("84");
  await page.evaluate(() => window.scrollTo(0, 450));
  const scroll = await page.evaluate(() => window.scrollY);
  await visitSection(page, "History");
  await expect(
    page.getByLabel("Search workout history", { exact: true }),
  ).toHaveValue(before.routines[0].name);
  await expect(page.getByLabel("Filter workouts by month")).toHaveValue("");
  await visitSection(page, "Progress");
  await expect(page.getByLabel("Training comparison period")).toHaveValue("84");
  await expect
    .poll(async () =>
      Math.abs((await page.evaluate(() => window.scrollY)) - scroll),
    )
    .toBeLessThanOrEqual(8);
  await page.locator(".exercise-progress-details > summary").click();
  await page
    .locator(".exercise-progress-details .chart-point-target")
    .first()
    .click();
  await expect(
    page.locator(".exercise-progress-details .chart-selection-panel").first(),
  ).toBeVisible();
  expect((await remote(page)).workouts).toEqual(before.workouts);
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await visitSection(page, width > 760 ? "Overview" : "Home");
    for (const theme of ["light", "dark"]) {
      await page.evaluate(
        (value) => (document.documentElement.dataset.theme = value),
        theme,
      );
      await fits(page);
      await screenshot(page, `${width}-${theme}-polished-home`);
    }
  }
  await page.setViewportSize({ width: 390, height: 900 });
  await sections.getByRole("button", { name: "Customize Home" }).click();
  await sections.getByRole("button", { name: "Reset layout" }).click();
  await sections.getByRole("button", { name: "Done", exact: true }).click();
  await page.locator(".home-metrics").scrollIntoViewIfNeeded();
  await screenshot(page, "390-dark-default-home");
});

test("Profile stays compact and filters survive navigation without reopening chart sheets", async ({
  page,
}) => {
  await seed(page, false, true);
  await visitSection(page, "Progress");
  await page.getByLabel("Training comparison period").selectOption("84");
  const radar = page.getByRole("group", {
    name: "Working sets by muscle",
    exact: true,
  });
  await radar.getByRole("button", { name: /^Explore Chest / }).click();
  await expect(page.locator("dialog.chart-inspector[open]")).toBeVisible();
  await page.keyboard.press("Escape");
  const activity = page.locator(".combined-activity-chart > button").last();
  const activityLabel = await activity.getAttribute("aria-label");
  await activity.click();
  await expect(page.locator("dialog.chart-inspector[open]")).toBeVisible();
  await page.keyboard.press("Escape");
  await visitSection(page, "Profile");
  await expect(page.locator(".profile-page .training-analytics")).toHaveCount(
    0,
  );
  await expect(page.locator(".profile-shortcuts > button")).toHaveCount(4);
  await screenshot(page, "profile-compact");
  await page
    .getByRole("button", { name: "Progress & goals", exact: true })
    .click();
  await expect(page.getByLabel("Training comparison period")).toHaveValue("84");
  await expect(
    radar.getByRole("button", { name: /^Explore Chest / }),
  ).toHaveAttribute("aria-pressed", "false");
  await expect(
    page
      .locator(".combined-activity-chart")
      .getByRole("button", { name: activityLabel!, exact: true }),
  ).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("dialog.chart-inspector[open]")).toHaveCount(0);
  await visitSection(page, "Profile");
  await page
    .getByRole("button", { name: "Steps & trends", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Step insight period").selectOption("last30");
  const day = dialog.locator(".step-chart-bar").nth(3);
  const dayLabel = await day.getAttribute("aria-label");
  await day.click();
  await expect(page.locator("dialog.chart-inspector[open]")).toBeVisible();
  await page.keyboard.press("Escape");
  await dialog
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Steps & trends", exact: true })
    .click();
  await expect(dialog.getByLabel("Step insight period")).toHaveValue("last30");
  await expect(
    dialog.getByRole("button", { name: dayLabel!, exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    dialog.getByRole("button", { name: dayLabel!, exact: true }),
  ).toBeInViewport();
  await fits(page);
});

test("larger text reflows and navigation clearance follows the phone safe area", async ({
  page,
}) => {
  await seed(page, false, true);
  await page.addStyleTag({
    content:
      "html { font-size: 200% !important; } .bottom-nav { padding-bottom: 38px !important; }",
  });
  await expect(page.locator("html")).toHaveCSS("font-size", "32px");
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate(
      (theme) => (document.documentElement.dataset.theme = theme),
      width === 390 ? "dark" : "light",
    );
    for (const section of ["Home", "Workout", "Profile"]) {
      await visitSection(page, section);
      await fits(page);
      expect(
        (await page.locator(".bottom-nav").boundingBox())!.height,
      ).toBeLessThan(190);
      expect(
        (await page.locator(".bottom-nav > button").first().boundingBox())!
          .width,
      ).toBeGreaterThan(width / 5 - 6);
      await screenshot(page, `${width}-large-text-${section.toLowerCase()}`);
    }
  }
  await expect
    .poll(() =>
      page.evaluate(() =>
        Math.abs(
          parseFloat(
            getComputedStyle(document.documentElement).getPropertyValue(
              "--bottom-nav-height",
            ),
          ) -
            document.querySelector(".bottom-nav")!.getBoundingClientRect()
              .height,
        ),
      ),
    )
    .toBeLessThan(1);
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  expect(
    await page.evaluate(
      () =>
        document.querySelector(".profile-workouts")!.getBoundingClientRect()
          .bottom <=
        document.querySelector(".bottom-nav")!.getBoundingClientRect().top,
    ),
  ).toBe(true);
  await visitSection(page, "Home");
  await page.getByRole("button", { name: "Log weight", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("button", { name: "Save weight", exact: true }),
  ).toBeInViewport();
  await fits(page);
  expect(
    (await dialog.getByLabel("Bodyweight entry unit").boundingBox())!.height,
  ).toBeGreaterThanOrEqual(60);
  await screenshot(page, "large-text-weight-dialog");
});

test("phone chart sheets preserve chart position, handle nested dialogs and restore focus", async ({
  page,
}) => {
  await seed(page, false, true);
  await page
    .getByRole("button", { name: "Log today's steps", exact: true })
    .click();
  const stepsDialog = page.getByRole("dialog", {
    name: "Daily steps",
    exact: true,
  });
  await stepsDialog
    .getByRole("tab", { name: "Trends & insights", exact: true })
    .click();
  const bar = stepsDialog.locator('svg [role="button"]').first();
  await bar.scrollIntoViewIfNeeded();
  const original = await page.evaluate(() => ({
    y: scrollY,
    height: document.documentElement.scrollHeight,
  }));
  await bar.click();
  const inspector = page.locator("dialog.chart-inspector[open]");
  await expect(inspector).toBeVisible();
  await expect(page.locator("dialog[open]")).toHaveCount(2);
  const rect = (await inspector.boundingBox())!;
  expect(rect.height).toBeLessThanOrEqual(844 * 0.67);
  expect(rect.y + rect.height).toBeLessThanOrEqual(845);
  await expect(inspector).toContainText("steps");
  await screenshot(page, "phone-step-inspector-open");
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  await expect(stepsDialog).toBeVisible();
  await expect(bar).toBeFocused();
  expect(
    await page.evaluate(() => document.documentElement.style.overflow),
  ).toBe("hidden");
  expect(await page.evaluate(() => scrollY)).toBe(original.y);
  await stepsDialog
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  expect(
    await page.evaluate(() => document.documentElement.style.overflow),
  ).not.toBe("hidden");
  await visitSection(page, "Progress");
  const target = page.locator(".body-chart-point").last();
  await target.scrollIntoViewIfNeeded();
  const chartScroll = await page.evaluate(() => ({
    y: scrollY,
    height: document.documentElement.scrollHeight,
  }));
  await target.click();
  await expect(inspector).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(
    chartScroll.height,
  );
  await expect(page.locator(".chart-inspector .modal-head")).toBeVisible();
  await screenshot(page, "phone-strength-inspector-open");
  await page.keyboard.press("Escape");
  await expect(inspector).toHaveCount(0);
  await expect(target).toBeFocused();
  expect(
    Math.abs((await page.evaluate(() => scrollY)) - chartScroll.y),
  ).toBeLessThanOrEqual(1);
  await screenshot(page, "phone-chart-inspector-closed");
  const muscle = page.getByRole("button", { name: /^Explore Chest / }).first();
  await muscle.scrollIntoViewIfNeeded();
  await muscle.click();
  await expect(inspector).toContainText("Chest");
  const close = (await inspector
    .getByRole("button", { name: "Clear muscle selection" })
    .boundingBox())!;
  const sheet = (await inspector.boundingBox())!;
  expect(sheet.x + sheet.width - close.x - close.width).toBeLessThanOrEqual(20);
  await screenshot(page, "phone-muscle-inspector-open");
  await page.keyboard.press("Escape");
  await expect(muscle).toBeFocused();
});

test("live focus chrome keeps one Add and Finish toolbar and preserves entered sets when leaving", async ({
  page,
}) => {
  await seed(page, true);
  await page.locator(".resume-banner").click();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const theme of ["light", "dark"]) {
      await page.evaluate(
        (theme) => (document.documentElement.dataset.theme = theme),
        theme,
      );
      await expect(page.locator(".bottom-nav")).toBeHidden();
      await expect(page.locator(".topbar")).toBeHidden();
      await expect(
        page.getByRole("button", {
          name: "Save and leave workout",
          exact: true,
        }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Add exercise", exact: true }),
      ).toHaveCount(1);
      await expect(
        page.getByRole("button", { name: "Finish workout", exact: true }),
      ).toHaveCount(1);
      expect(
        (await page.locator(".live-workout-header").boundingBox())!.height,
      ).toBeLessThan(60);
      expect(
        (await page.locator(".workout-finish-banner").boundingBox())!.height,
      ).toBeLessThan(82);
      await page.evaluate(() => scrollTo(0, 0));
      await fits(page);
      const headerBox = (await page
        .locator(".live-workout-header")
        .boundingBox())!;
      const unitBox = (await page
        .getByLabel("Workout weight unit", { exact: true })
        .boundingBox())!;
      expect(unitBox.y).toBeGreaterThanOrEqual(
        headerBox.y + headerBox.height - 1,
      );
      await screenshot(page, `${width}-${theme}-focus-chrome`);
    }
  }
  await page
    .getByLabel("Choose Bench Press set 1 reps", { exact: true })
    .selectOption("8");
  await page
    .getByLabel("Choose Bench Press set 1 weight", { exact: true })
    .selectOption("range");
  await page
    .getByLabel("Choose Bench Press set 1 weight", { exact: true })
    .selectOption("50");
  await expect
    .poll(async () => (await remote(page)).draft?.exercises[0].sets[0].done)
    .toBe(true);
  await expect(page.locator(".workout-save-status")).toContainText("Saved");
  await page.getByRole("button", { name: "Add exercise", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "Add exercises", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Save and leave workout", exact: true })
    .click();
  await expect(page.locator(".bottom-nav")).toBeVisible();
  await expect(page.locator(".topbar")).toBeVisible();
  await page.locator(".resume-banner").click();
  await expect(
    page.getByLabel("Choose Bench Press set 1 reps", { exact: true }),
  ).toHaveValue("8");
  await expect(
    page.getByLabel("Choose Bench Press set 1 weight", { exact: true }),
  ).toHaveValue("50");
  await page
    .getByRole("button", { name: "Finish workout", exact: true })
    .click();
  await expect(page.locator(".home-dashboard")).toBeVisible();
  await expect.poll(async () => (await remote(page)).workouts.length).toBe(1);
  expect(errors).toEqual([]);
});

test("shared visual system fits the main pages in both themes and phone desktop layouts", async ({
  page,
}) => {
  await seed(page, false, true);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const theme of ["light", "dark"]) {
      await page.evaluate(
        (theme) => (document.documentElement.dataset.theme = theme),
        theme,
      );
      for (const section of [
        "Home",
        "History",
        "Workout",
        "Progress",
        "Profile",
        "Settings",
      ]) {
        await visitSection(page, section);
        await fits(page);
        await expect(page.locator("main")).toBeVisible();
        if (section === "Home") {
          await expect(
            page.locator(".session-card .home-session-focus"),
          ).toBeVisible();
          await expect(page.locator(".home-insight-line")).toHaveCount(1);
          await expect(
            page.locator('[data-home-section="insight"]'),
          ).toHaveCount(0);
        }
        if (section === "Workout") {
          const launchers = page.locator(".workout-hub-start > button");
          const first = (await launchers.nth(0).boundingBox())!;
          const second = (await launchers.nth(1).boundingBox())!;
          expect(Math.abs(first.y - second.y)).toBeLessThan(2);
          if (width <= 760) {
            expect(first.height).toBeGreaterThanOrEqual(44);
            expect(second.height).toBeGreaterThanOrEqual(44);
          }
          await expect(page.locator(".routine-start.primary")).toHaveCount(0);
          await expect(page.locator(".workout-hub-start .primary")).toHaveCount(
            1,
          );
        }
        if (section === "Profile") {
          await expect(
            page.getByRole("button", { name: "Profile settings", exact: true }),
          ).toHaveCount(0);
          await expect(
            page.getByRole("button", { name: "Open settings", exact: true }),
          ).toBeVisible();
        }
        if (width === 390 && ["Home", "Workout", "Profile"].includes(section)) {
          const axe = await new AxeBuilder({ page })
            .include("main")
            .withRules(["color-contrast"])
            .analyze();
          expect(axe.violations).toEqual([]);
        }
        if (width === 390) {
          for (const field of await page
            .locator(
              'main input:visible:not([type="checkbox"]):not([type="radio"]):not([type="range"]), main select:visible',
            )
            .all())
            expect(
              await field.evaluate((el) =>
                parseFloat(getComputedStyle(el).fontSize),
              ),
            ).toBeGreaterThanOrEqual(16);
        }
        await screenshot(
          page,
          `system-${width}-${theme}-${section.toLowerCase()}`,
        );
      }
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await visitSection(page, "Home");
  await page.locator("button.home-session-focus").click();
  await expect(page.locator(".page-progress")).toBeVisible();
  await visitSection(page, "Workout");
  await page
    .getByRole("button", { name: "Log completed workout", exact: true })
    .click();
  await expect(page.locator(".page-manual-workout")).toBeVisible();
  await visitSection(page, "Workout");
  await page
    .getByRole("button", { name: "Start empty workout", exact: true })
    .click();
  await expect(page.locator(".workout-page")).toBeVisible();
  expect(errors).toEqual([]);
});

test("loading shows a quiet skeleton and hands off to saved workouts", async ({
  page,
}) => {
  await seed(page, false, true);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/auth/session", async (route) => {
    await gate;
    await route.continue();
  });
  try {
    const reload = page.reload();
    const skeleton = page.getByRole("status", {
      name: "Loading your training space",
    });
    await expect(skeleton).toBeVisible();
    await expect(skeleton).toHaveAttribute("aria-busy", "true");
    await fits(page);
    await screenshot(page, "loading-skeleton");
    release();
    await reload;
    await expect(skeleton).toHaveCount(0);
    await expect(page.locator(".home-dashboard")).toBeVisible();
  } finally {
    release();
    await page.unroute("**/api/auth/session");
  }
});

test("focused workout puts the first set first, keeps completion stable and pauses targets for pain", async ({
  page,
}) => {
  await seed(page, true, true);
  await page.locator(".resume-banner").click();
  const movement = page.locator("#movement-bench");
  await expect(movement.locator(".live-exercise-target")).toContainText(
    "9 reps at 55 kg",
  );
  await expect(page.locator(".workout-toolbar")).toHaveCount(0);
  await expect(page.locator(".injury-editor")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /^Choose exercise:/ }),
  ).toHaveCount(1);
  await expect(movement.locator(".previous-set").first()).toContainText(
    "55 × 8",
  );
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    for (const theme of ["light", "dark"]) {
      await page.evaluate(
        (theme) => (document.documentElement.dataset.theme = theme),
        theme,
      );
      await page.evaluate(() => scrollTo(0, 0));
      await fits(page);
      await expect(
        page.getByRole("button", { name: "Add exercise", exact: true }),
      ).toHaveCount(1);

      const first = (await page
        .getByLabel("Choose Bench Press set 1 weight", { exact: true })
        .boundingBox())!;
      if (width < 761) expect(first.y + first.height).toBeLessThan(350);
      const unit = (await page
        .getByLabel("Workout weight unit", { exact: true })
        .boundingBox())!;
      if (width < 761) expect(unit.width).toBeLessThanOrEqual(70);
      expect(unit.height).toBeGreaterThanOrEqual(44);
      await expect(
        page.getByLabel("Choose Bench Press set 1 reps", { exact: true }),
      ).toHaveValue("");
      expect(
        (
          await new AxeBuilder({ page })
            .include(".workout-page")
            .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
            .analyze()
        ).violations,
      ).toEqual([]);
      await screenshot(page, `${width}-${theme}-set-first-workout`);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => scrollTo(0, 0));
  const beforeEntry = (await movement.boundingBox())!.y;
  for (const [index, reps] of [9, 8, 8].entries()) {
    const weight = page.getByLabel(
      `Choose Bench Press set ${index + 1} weight`,
      { exact: true },
    );
    await weight.selectOption("55");
    await page
      .getByLabel(`Choose Bench Press set ${index + 1} reps`, { exact: true })
      .selectOption(String(reps));
    if (index === 0) {
      expect(
        Math.abs((await movement.boundingBox())!.y - beforeEntry),
      ).toBeLessThanOrEqual(1);
      await expect(movement.locator(".set-row").first()).toHaveClass(
        /complete/,
      );
      await expect(movement.locator(".set-improvement").first()).toContainText(
        "+1 rep",
      );
      await expect(movement.locator(".set-row").nth(1)).toHaveClass(/next-set/);
      await screenshot(page, "390-dark-one-set-logged");
    }
  }
  await expect(movement.locator(".exercise-logged-note")).toContainText(
    "3 sets logged",
  );
  await expect(
    page.getByRole("button", { name: /^Choose exercise:/ }),
  ).toContainText("Bench Press");
  await expect(
    page.getByLabel("Choose Bench Press set 3 reps", { exact: true }),
  ).toBeHidden();
  await screenshot(page, "390-dark-exercise-logged");
  await movement
    .getByRole("button", { name: "Review sets", exact: true })
    .click();
  await expect(
    page.getByLabel("Choose Bench Press set 1 reps", { exact: true }),
  ).toHaveValue("9");
  await page
    .getByRole("button", { name: "Next exercise", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: /^Choose exercise:/ }),
  ).toContainText("Barbell Row");
  await page
    .getByRole("button", { name: "Workout controls", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Log injury or pain", exact: true })
    .click();
  const injury = page.getByRole("dialog", {
    name: "Injury / pain",
    exact: true,
  });
  await injury
    .getByRole("checkbox", {
      name: "This session was affected by injury or pain",
      exact: true,
    })
    .check();
  await injury
    .getByLabel("Affected area", { exact: true })
    .fill("Right shoulder");
  await injury
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await expect(page.locator(".live-injury-chip")).toContainText(
    "Right shoulder",
  );
  await expect(
    page.locator(".workout-exercise:visible .live-exercise-target"),
  ).toContainText("Targets paused");
  await expect
    .poll(async () => (await remote(page)).draft?.injury?.area)
    .toBe("Right shoulder");
  expect(
    (await remote(page)).draft!.exercises[0].sets.every((row) => row.done),
  ).toBe(true);
});

test("touch navigation stays steady through a final edit and controls never highlight the card", async ({
  page,
}) => {
  await seed(page, true, true);
  await page.locator(".resume-banner").click();
  const card = page.locator("#movement-bench");
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const next = page.getByRole("button", {
      name: "Next exercise",
      exact: true,
    });
    const before = (await next.boundingBox())!;
    await next.tap();
    await expect(
      page.getByRole("button", { name: /^Choose exercise:/ }),
    ).toContainText("Barbell Row");
    const after = (await next.boundingBox())!;
    expect(Math.abs(after.x - before.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(1);
    await page
      .getByRole("button", { name: "Previous exercise", exact: true })
      .tap();
    await expect(
      page.getByRole("button", { name: /^Choose exercise:/ }),
    ).toContainText("Bench Press");
    await fits(page);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  for (const index of [1, 2]) {
    await page
      .getByLabel(`Choose Bench Press set ${index} weight`, { exact: true })
      .selectOption("55");
    await page
      .getByLabel(`Choose Bench Press set ${index} reps`, { exact: true })
      .selectOption("8");
  }
  await page
    .getByLabel("Choose Bench Press set 3 weight", { exact: true })
    .selectOption("55");
  await page
    .getByLabel("Choose Bench Press set 3 reps", { exact: true })
    .selectOption("custom");
  await page.getByLabel("Bench Press set 3 reps", { exact: true }).fill("9");
  await card.getByRole("button", { name: "Add set", exact: true }).tap();
  await expect(card.locator(".set-row")).toHaveCount(4);
  await expect
    .poll(async () => (await remote(page)).draft!.exercises[0].sets[2].reps)
    .toBe(9);
  await page
    .getByLabel("Choose Bench Press set 4 weight", { exact: true })
    .selectOption("55");
  await page
    .getByLabel("Choose Bench Press set 4 reps", { exact: true })
    .selectOption("custom");
  await page.getByLabel("Bench Press set 4 reps", { exact: true }).fill("8");
  await page.getByRole("button", { name: "Next exercise", exact: true }).tap();
  await expect(
    page.getByRole("button", { name: /^Choose exercise:/ }),
  ).toContainText("Barbell Row");
  await page
    .getByRole("button", { name: "Previous exercise", exact: true })
    .tap();
  await expect(card.locator(".exercise-logged-note")).toContainText(
    "4 sets logged",
  );
  await expect(
    page.getByLabel("Choose Bench Press set 1 weight", { exact: true }),
  ).toBeVisible();
  await page
    .getByLabel("Choose Bench Press set 1 weight", { exact: true })
    .focus();
  expect(
    await card.evaluate((el) => ({
      outline: getComputedStyle(el).outlineStyle,
      shadow: getComputedStyle(el).boxShadow,
      tap: getComputedStyle(el).getPropertyValue("-webkit-tap-highlight-color"),
    })),
  ).toEqual({ outline: "none", shadow: "none", tap: "rgba(0, 0, 0, 0)" });
  await screenshot(page, "phone-local-focus-preview");
});
