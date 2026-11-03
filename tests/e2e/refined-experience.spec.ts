import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { mkdir } from "node:fs/promises";
import { initialState } from "../../src/lib/exercises";
import { makeDraft, localDate } from "../../src/lib/training";
import { addDays } from "../../src/lib/planning";
import { normalizeUnits } from "../../src/lib/units";
import { visitSection } from "./app-navigation";
import type { AppState } from "../../src/lib/model";

test.use({
  browserName: process.env.MOBILE_ENGINE === "webkit" ? "webkit" : "chromium",
  hasTouch: true,
  reducedMotion: "reduce",
});
const origin = "http://127.0.0.1:3109";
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

test("Today and quick entries stay compact, with editable steps and pounds below disclosures", async ({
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
      ).toBeLessThanOrEqual(48);
    const quick = page.getByRole("button", { name: /Log today's steps/ });
    expect((await quick.boundingBox())!.height).toBeLessThanOrEqual(48);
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
  await dialog.getByRole("button", { name: "Save measurement" }).click();
  await expect
    .poll(async () => (await remote(page)).measurements.length)
    .toBe(1);
  await dialog.locator("summary", { hasText: /^Weigh-in history$/ }).click();
  await expect(dialog.locator(".bodyweight-history-row")).toContainText(
    "176 lbs",
  );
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
    page.getByRole("navigation", { name: "Workout exercises" }),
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
  await page.getByRole("button", { name: /^Show Barbell Row:/ }).click();
  await expect(cards).toHaveCount(1);
  await page
    .getByLabel("Choose Barbell Row set 1 reps", { exact: true })
    .selectOption("9");
  // Remove the first exercise, then edit the remaining one before undoing removal.
  await page.getByRole("button", { name: /^Show Bench Press:/ }).click();
  await page
    .getByRole("button", { name: "Remove Bench Press", exact: true })
    .click();
  await page.getByRole("button", { name: "Remove exercise and sets" }).click();
  await page.getByRole("button", { name: /^Show Barbell Row:/ }).click();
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
  await page.getByRole("button", { name: /^Show Bench Press:/ }).click();
  for (const index of [2, 3]) {
    await page
      .getByLabel(`Choose Bench Press set ${index} reps`, { exact: true })
      .selectOption("8");
    await page
      .getByLabel(`Choose Bench Press set ${index} weight`, { exact: true })
      .selectOption("50");
  }
  await expect(
    page.getByRole("button", { name: "Bench Press", exact: true }),
  ).toHaveAttribute("aria-expanded", "false");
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
  await rows
    .first()
    .getByRole("button", { name: "Move exercise down", exact: true })
    .click();
  await rows.first().getByText("Notes", { exact: true }).click();
  await rows
    .first()
    .getByLabel("Exercise notes", { exact: true })
    .fill("Keep chest supported");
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
  await card.locator("summary").click();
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
    const action = await card
      .getByRole("button", { name: "Start another workout", exact: true })
      .boundingBox();
    const view = await card
      .getByRole("button", { name: "View workout", exact: true })
      .boundingBox();
    expect(Math.abs(action!.y - view!.y)).toBeLessThanOrEqual(1);
    await expect(
      card.locator(".completed-session-heading .session-card-icon"),
    ).toBeVisible();
    await fits(page);
    await screenshot(page, `${width}-today-recap`);
  }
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
