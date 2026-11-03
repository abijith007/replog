import { visitSection, workoutControl } from "./app-navigation";
import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
const base = "http://127.0.0.1:3109";
test.use({
  browserName: process.env.MOBILE_ENGINE === "webkit" ? "webkit" : "chromium",
});
async function seed(page: Page) {
  const signup = await page.request.post("/api/auth/signup", {
    headers: { origin: base },
    data: {
      email: `units-${randomUUID()}@forma.test`,
      password: "Test-units-password-2026",
      name: "Unit Test Athlete",
    },
  });
  expect(signup.ok()).toBeTruthy();
  const current = await (await page.request.get("/api/state")).json();
  const state = current.state;
  state.settings = {
    ...state.settings,
    unit: "kg",
    reportUnit: "kg",
    bodyweightUnit: "kg",
  };
  state.planning = {
    restDays: [1, 4],
    carryForward: true,
    startsOn: new Date().toISOString().slice(0, 10),
    exceptions: [],
  };
  const exercise = (id: string) => ({
    exerciseId: id,
    notes: "",
    sets: [
      {
        id: randomUUID(),
        weight: 60,
        reps: 8,
        rpe: null,
        kind: "normal",
        done: false,
      },
    ],
  });
  state.draft = {
    id: randomUUID(),
    name: "Unit practice",
    routineId: null,
    unit: "kg",
    startedAt: new Date().toISOString(),
    notes: "",
    exercises: [
      exercise("bench"),
      {
        ...exercise("row"),
        sets: exercise("row").sets.map((s) => ({
          ...s,
          weight: 0,
          entered: { weight: false, reps: false },
        })),
      },
    ],
  };
  state.workouts = [
    {
      ...state.draft,
      id: randomUUID(),
      name: "Previous strength",
      duration: 1800,
      completedAt: new Date().toISOString(),
      exercises: [
        {
          ...exercise("bench"),
          sets: [{ ...exercise("bench").sets[0], done: true }],
        },
      ],
    },
  ];
  state.draft.exercises[0].unit = "lb"; // Older exercise overrides must follow the top switch now.
  state.measurements = [
    {
      id: randomUUID(),
      date: new Date().toISOString().slice(0, 10),
      weight: 75,
      note: "",
    },
  ];
  const save = await page.request.put("/api/state", {
    headers: { origin: base },
    data: { state, version: current.version },
  });
  expect(save.ok()).toBeTruthy();
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Open settings" }),
  ).toBeVisible();
}
const selected = (page: Page, name: string, unit: string) =>
  name === "Workout weight unit"
    ? expect(page.getByLabel(name, { exact: true })).toHaveValue(
        unit === "lbs" ? "lb" : "kg",
      )
    : expect(
        page
          .getByRole("group", { name, exact: true })
          .getByRole("button", { name: unit, exact: true }),
      ).toHaveAttribute("aria-pressed", "true");
const toggle = async (page: Page, name: string, unit: string) => {
  if (name === "Workout weight unit")
    await page
      .getByLabel(name, { exact: true })
      .selectOption(unit === "lbs" ? "lb" : "kg");
  else
    await page
      .getByRole("group", { name, exact: true })
      .getByRole("button", { name: unit, exact: true })
      .click();
};
async function saved(page: Page) {
  await expect(page.locator(".sync-status")).toContainText("Synced");
}
async function state(page: Page) {
  return (await (await page.request.get("/api/state")).json()).state;
}
async function noOverflow(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
}

async function resume(page: Page) {
  const banner = page.locator(".resume-banner");
  if (await banner.isVisible()) await banner.click();
  else
    await page
      .getByRole("button", { name: "Resume workout in progress", exact: true })
      .click();
}
test("one workout-wide unit switch, decimal entry, automatic logging and independent report settings", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await seed(page);
  await resume(page);
  const accordion = page.getByRole("button", {
    name: "Bench Press",
    exact: true,
  });
  await expect(accordion).toHaveAttribute("aria-expanded", "false");
  await accordion.click();
  const weight = page.getByRole("spinbutton", {
    name: "Bench Press set 1 weight",
    exact: true,
  });
  await expect(weight).toHaveValue("60");
  await expect(
    page.getByLabel("Workout weight unit", { exact: true }),
  ).toHaveCount(1);
  await saved(page);
  expect(
    (await state(page)).draft.exercises.every(
      (e: { unit?: string }) => e.unit === undefined,
    ),
  ).toBe(true);
  await toggle(page, "Workout weight unit", "lbs");
  await expect(weight).toHaveValue("132.28");
  await toggle(page, "Workout weight unit", "kg");
  await expect(weight).toHaveValue("60");
  await toggle(page, "Workout weight unit", "lbs");
  await expect(weight).toHaveValue("132.28");
  await expect(page.locator("#movement-row .set-table-head")).toContainText(
    "LBS",
  );
  await saved(page);
  expect((await state(page)).draft.exercises[0].sets[0].weight).toBe(60);
  await weight.fill("");
  await weight.pressSequentially("40.5");
  await expect(weight).toHaveValue("40.5");
  await weight.blur();

  await expect(
    page.getByRole("progressbar", { name: "Workout sets completed" }),
  ).toHaveAttribute("aria-valuenow", "1");
  await saved(page);
  const before = await state(page);
  expect(before.draft.exercises[0].sets[0].weight).toBeCloseTo(
    40.5 / 2.2046226218,
    10,
  );
  expect(before.draft.pausedRest).toBe(0);
  await noOverflow(page);
  await page.screenshot({
    path: join(tmpdir(), "forma-workout-mobile.png"),
    fullPage: true,
  });
  await workoutControl(page, "Save & close");
  await page.reload();
  await resume(page);
  const reopenedAccordion = page.getByRole("button", {
    name: "Bench Press",
    exact: true,
  });
  await expect(reopenedAccordion).toHaveAttribute("aria-expanded", "false");
  await reopenedAccordion.click();
  await expect(
    page.getByLabel("Workout weight unit", { exact: true }),
  ).toHaveCount(1);
  await expect(weight).toHaveValue("40.5");
  await expect(page.locator(".rest-timer")).toHaveCount(0);
  await page.getByRole("button", { name: "Open settings" }).click();
  await toggle(page, "Charts and reports unit", "lbs");
  await toggle(page, "Bodyweight entry unit", "lbs");
  await toggle(page, "Default workout unit", "lbs");
  await toggle(page, "Default workout unit", "kg");
  await saved(page);
  await page.reload();
  await page.getByRole("button", { name: "Open settings" }).click();
  await selected(page, "Charts and reports unit", "lbs");
  await selected(page, "Default workout unit", "kg");
  await selected(page, "Bodyweight entry unit", "lbs");
  await noOverflow(page);
  await page.screenshot({
    path: join(tmpdir(), "forma-settings-mobile.png"),
    fullPage: true,
  });
  const after = await state(page);
  expect(after.draft.exercises).toEqual(before.draft.exercises);
  expect(after.draft.unit).toBe("lb");
  expect(after.workouts[0].exercises[0].sets[0].weight).toBe(60);
  await page
    .getByRole("button", { name: "View your progress", exact: true })
    .click();
  await page.locator(".exercise-progress-details > summary").click();
  await expect(
    page.getByText("Estimated one-rep max · lbs", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".chart svg").first()).toHaveAttribute(
    "aria-label",
    /167.6 lbs/,
  );
  await page.getByRole("button", { name: "Log weight", exact: true }).click();
  await expect(
    page.getByRole("dialog").getByText("Bodyweight (lbs)", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close dialog" }).click();
  await visitSection(page, "History");
  await page.locator(".history-item .workout-feed-open").first().click();
  await selected(page, "Workout details weight unit", "lbs");
  await toggle(page, "Workout details weight unit", "kg");
  await expect(
    page.getByRole("dialog").getByText("60 kg × 8", { exact: true }),
  ).toBeVisible();
  expect((await state(page)).settings.reportUnit).toBe("lb");
  expect(errors).toEqual([]);
});
test("small phone controls fit and invalid sets cannot be completed", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await seed(page);
  await resume(page);
  const accordion = page.getByRole("button", {
    name: "Bench Press",
    exact: true,
  });
  await expect(accordion).toHaveAttribute("aria-expanded", "false");
  await accordion.click();
  await noOverflow(page);
  await toggle(page, "Workout weight unit", "lbs");
  const reps = page.getByRole("spinbutton", {
    name: "Bench Press set 1 reps",
    exact: true,
  });
  await reps.fill("");

  await expect(
    page.locator("#movement-bench .set-row").first(),
  ).not.toHaveClass(/complete/);
  await reps.fill("8");

  await page
    .getByRole("button", { name: "Finish workout", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText("Workout saved");
  await saved(page);
  expect((await state(page)).draft).toBeNull();
  const workout = (await state(page)).workouts.at(-1);
  expect(workout.unit).toBe("lb");
  expect(workout.exercises[0].sets[0].weight).toBe(60);
  expect(workout.restEndsAt).toBeUndefined();
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.getByRole("button", { name: "Open settings" }).click();
  await noOverflow(page);
});
test("desktop settings and workout retain comfortable layouts", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await seed(page);
  await page.getByRole("button", { name: "Open settings" }).click();
  await noOverflow(page);
  await page.screenshot({
    path: join(tmpdir(), "forma-settings-desktop.png"),
    fullPage: true,
  });
  await resume(page);
  const accordion = page.getByRole("button", {
    name: "Bench Press",
    exact: true,
  });
  await expect(accordion).toHaveAttribute("aria-expanded", "false");
  await accordion.click();
  await noOverflow(page);
  await page.screenshot({
    path: join(tmpdir(), "forma-workout-desktop.png"),
    fullPage: true,
  });
});
