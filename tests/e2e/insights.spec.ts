import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { initialState } from "../../src/lib/exercises";
import { localDate, makeDraft } from "../../src/lib/training";
import { normalizeUnits } from "../../src/lib/units";
import { createManualDraft } from "../../src/lib/manual-workouts";
import type { AppState, WorkoutExercise } from "../../src/lib/model";
test.use({
  browserName: process.env.MOBILE_ENGINE === "webkit" ? "webkit" : "chromium",
});
const origin = "http://127.0.0.1:3109";
function entry(id: string, reps: number, weight: number): WorkoutExercise {
  return {
    exerciseId: id,
    notes: "Private session note",
    target: { sets: 3, repMin: 6, repMax: 8, rest: 90 },
    sets: Array.from({ length: 3 }, () => ({
      id: randomUUID(),
      weight,
      reps,
      rpe: 8,
      kind: "normal",
      done: true,
    })),
  };
}
async function seed(
  page: Page,
  options: {
    empty?: boolean;
    live?: boolean;
    sample?: boolean;
    early?: boolean;
  } = {},
) {
  const r = await page.request.post("/api/auth/signup", {
    headers: { origin },
    data: {
      email: `insights-${randomUUID()}@replog.test`,
      name: "RepLog Athlete",
      password: "RepLog-test-password-2026",
    },
  });
  expect(r.ok()).toBe(true);
  const current = await (await page.request.get("/api/state")).json();
  const s = normalizeUnits(initialState());
  s.planning = {
    restDays: [0, 3, 5],
    carryForward: true,
    startsOn: localDate(),
    exceptions: [],
  };
  s.settings.unit = "lb";
  s.settings.reportUnit = "kg";
  if (!options.empty)
    s.workouts = [15, 8, 1].map((days, i) => {
      const d = new Date();
      d.setDate(d.getDate() - days);
      d.setHours(9, 0, 0, 0);
      return {
        id: randomUUID(),
        name: "Upper Body A",
        routineId: "upper-a",
        startedAt: d.toISOString(),
        completedAt: new Date(d.getTime() + 3600000).toISOString(),
        duration: 3600,
        notes: "Actual training",
        sample: options.sample,
        exercises: [
          entry("bench", i + 6, 60),
          ...(i === 2 ? [entry("incline-db", 7, 18)] : []),
        ],
      };
    });
  if (options.early && s.workouts.length) {
    s.workouts.forEach((w, i) => {
      w.name = ["Upper", "Lower", "Push"][i];
      const d = new Date();
      d.setDate(d.getDate() - (3 - i));
      d.setHours(9, 0, 0, 0);
      w.startedAt = d.toISOString();
      w.completedAt = new Date(d.getTime() + 3600000).toISOString();
      w.exercises =
        i === 1 ? [entry("squat", 8, 60)] : [entry("bench", i ? 8 : 6, 40)];
      if (i !== 1)
        w.exercises[0].sets.forEach(
          (set, index) => (set.weight = 40 + index * 5 + (i ? 5 : 0)),
        );
      if (i === 2) w.exercises.push(entry("pullup", 8, 0));
    });
  }
  s.manualDraft = createManualDraft(s, { date: localDate() });
  if (options.live) s.draft = makeDraft(s, "lower-a");
  expect(
    (
      await page.request.put("/api/state", {
        headers: { origin },
        data: { state: s, version: current.version },
      })
    ).ok(),
  ).toBe(true);
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Open settings", exact: true }),
  ).toBeVisible();
  return JSON.parse(JSON.stringify(s)) as AppState;
}
async function open(page: Page) {
  const trigger = page.getByRole("button", {
    name: "Training insights",
    exact: true,
  });
  await trigger.focus();
  await trigger.press("Enter");
  await page
    .getByRole("button", { name: "Review plan & evidence", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Your training insights" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Next workout", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Routine", exact: true })
    .selectOption("upper-a");
}
async function currentState(page: Page): Promise<AppState> {
  return (await (await page.request.get("/api/state")).json()).state;
}
async function saved(page: Page) {
  await expect(page.locator(".sync-status")).toContainText("Synced");
}

test("previews actual swaps, explains patterns and returns from evidence without changing training data", async ({
  page,
}) => {
  const before = await seed(page);
  await open(page);
  await expect(page.locator(".suggested-exercises li")).toHaveCount(2);
  await expect(page.locator(".suggested-exercises")).toContainText(
    "Incline Dumbbell Press",
  );
  await expect(page.locator(".suggested-exercises")).toContainText(
    "137.79 lbs suggested",
  );
  await expect(page.locator(".insight-patterns")).toContainText(
    "REPS BUILDING",
  );
  await expect(page.locator(".insight-patterns")).toContainText("60 kg");
  await expect(page.locator(".insight-evidence")).toContainText("18 → 21 → 24");
  await page.getByRole("button", { name: "Next workout", exact: true }).click();
  await page.getByRole("radio", { name: "My saved routine" }).check();
  await expect(page.locator(".suggested-exercises li")).toHaveCount(
    before.routines[0].exercises.length,
  );
  await page.locator(".suggested-load .text-btn").first().click();
  await expect(page.getByRole("dialog")).toContainText("Actual training");
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "Your training insights" }),
  ).toBeVisible();
  await expect(
    page.getByRole("radio", { name: "My saved routine" }),
  ).toBeChecked();
  await expect(
    page.getByRole("combobox", { name: "Routine", exact: true }),
  ).toHaveValue("upper-a");
  await page
    .getByRole("button", { name: "Patterns & trends", exact: true })
    .click();
  await page.locator(".insight-evidence-links button").first().click();
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Patterns & trends", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".insight-patterns")).toBeVisible();
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  expect(await currentState(page)).toEqual(before);
});

test("starts the reviewed last-session lineup and preserves routine templates, manual entry and unit conversions", async ({
  page,
}) => {
  const before = await seed(page);
  await open(page);
  await page.getByRole("button", { name: /Start this workout/ }).click();
  await expect(
    page.getByRole("heading", { name: "Incline Dumbbell Press", exact: true }),
  ).toBeVisible();
  await saved(page);
  const after = await currentState(page);
  expect(after.routines).toEqual(before.routines);
  expect(after.manualDraft).toEqual(before.manualDraft);
  expect(after.workouts).toEqual(before.workouts);
  expect(after.draft?.unit).toBe("lb");
  expect(after.draft?.exercises.map((e) => e.exerciseId)).toEqual([
    "bench",
    "incline-db",
  ]);
  expect(
    after.draft?.exercises[0].sets.every(
      (s) => s.weight === 62.5 && s.reps === 0 && !s.done,
    ),
  ).toBe(true);
  expect(
    after.draft?.exercises[1].sets.every((s) => s.weight === 18 && !s.done),
  ).toBe(true);
  await page.reload();
  await page.locator(".resume-banner").click();
  await expect(
    page.getByRole("heading", { name: "Incline Dumbbell Press", exact: true }),
  ).toBeVisible();
});

test("resumes the current session without overwriting it with a suggestion", async ({
  page,
}) => {
  const before = await seed(page, { live: true });
  await open(page);
  await page
    .getByRole("button", { name: "Resume current workout", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Back Squat", exact: true }),
  ).toBeVisible();
  await saved(page);
  expect((await currentState(page)).draft).toEqual(before.draft);
});

test("ignores sample history and offers a useful first log", async ({
  page,
}) => {
  await seed(page, { sample: true });
  await open(page);
  await page
    .getByRole("button", { name: "Patterns & trends", exact: true })
    .click();
  await expect(
    page.getByText("Your first log starts the picture", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Next workout", exact: true }).click();
  await expect(page.locator(".suggested-exercises")).toContainText(
    "Choose a starting load",
  );
  await expect(page.getByRole("radio")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Patterns & trends", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Log a completed workout", exact: true })
    .click();
  await expect(page.locator(".manual-entry-mode")).toBeVisible();
});

test("early history shows useful comparisons for pyramid loads and bodyweight without inventing rep trends", async ({
  page,
}) => {
  test.setTimeout(120000);
  const before = await seed(page, { early: true });
  await page
    .getByRole("button", { name: "Training insights", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Review plan & evidence", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Where to focus", exact: true })
    .click();
  const recent = page.getByRole("region", { name: "Recent workouts analyzed" });
  await expect(recent.locator("button strong")).toHaveText([
    "View Push",
    "View Lower",
    "View Upper",
  ]);
  await expect(recent).toContainText("3 in this period");
  await recent.getByRole("button", { name: /^View Lower/ }).click();
  await expect(page.getByRole("dialog")).toContainText("Actual training");
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Where to focus", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page
    .getByRole("button", { name: "Patterns & trends", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog
      .getByRole("region", { name: "Recent workouts analyzed" })
      .locator("button strong"),
  ).toHaveText(["View Push", "View Lower", "View Upper"]);
  await expect(dialog.locator(".insight-activity-snapshot dd")).toHaveText([
    "3",
    "3",
    "12",
    "3",
  ]);
  await expect(dialog.locator(".insight-history-card")).toHaveCount(3);
  await expect(dialog.locator(".insight-patterns article")).toHaveCount(0);
  await expect(dialog).not.toContainText("Still learning your patterns");
  const bench = dialog
    .locator(".insight-history-card")
    .filter({ hasText: "Bench Press" });
  await expect(bench).toContainText("Session comparison");
  await expect(bench).toContainText("3 sets · 24 reps");
  await expect(bench).toContainText("45 kg – 55 kg");
  await expect(bench).toContainText("3 sets · 18 reps");
  const bodyweight = dialog
    .locator(".insight-history-card")
    .filter({ hasText: "Pull Up" });
  await expect(bodyweight).toContainText("Baseline recorded");
  await expect(bodyweight).toContainText("Bodyweight");
  await expect(bodyweight).not.toContainText("0 kg");
  await bench
    .getByRole("button", { name: /^View Bench Press: Latest/ })
    .click();
  await expect(dialog).toContainText("Actual training");
  await dialog
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Patterns & trends", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const theme of ["light", "dark"]) {
      await page.evaluate(
        (value) => (document.documentElement.dataset.theme = value),
        theme,
      );
      expect(
        await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true);
      expect(
        (
          await new AxeBuilder({ page })
            .include(".training-insights")
            .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
            .analyze()
        ).violations,
      ).toEqual([]);
      await dialog.screenshot({
        path: `artifacts/insights/${process.env.MOBILE_ENGINE ?? "chromium"}-${width}-${theme}-early-history.png`,
      });
    }
  }
  expect(await currentState(page)).toEqual(before);
});

for (const viewport of [
  { width: 320, height: 844 },
  { width: 844, height: 440 },
  { width: 1440, height: 1000 },
]) {
  test(`insights fit ${viewport.width}px with keyboard navigation and no accessibility violations`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await seed(page);
    await open(page);
    await page
      .getByRole("button", { name: "Patterns & trends", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Patterns & trends", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await page.getByText("How these suggestions work", { exact: true }).click();
    const accessibility = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(accessibility.violations).toEqual([]);
    const layout = await page.evaluate(() => {
      const d = document.querySelector("dialog[open]")!;
      const r = d.getBoundingClientRect();
      return {
        overflow: document.documentElement.scrollWidth > innerWidth,
        dialogOverflow: d.scrollWidth > d.clientWidth + 1,
        clipped:
          r.top < 0 ||
          r.bottom > innerHeight ||
          r.left < 0 ||
          r.right > innerWidth,
      };
    });
    expect(layout).toEqual({
      overflow: false,
      dialogOverflow: false,
      clipped: false,
    });
    await page.screenshot({
      path: `artifacts/insights/${viewport.width}-insights.png`,
    });
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Review plan & evidence", exact: true }),
    ).toBeFocused();
  });
}
