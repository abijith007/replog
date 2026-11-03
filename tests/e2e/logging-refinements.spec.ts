import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { initialState } from "../../src/lib/exercises";
import { makeDraft, createWorkoutExercise } from "../../src/lib/training";
import { toKg } from "../../src/lib/units";
import type { AppState, Workout } from "../../src/lib/model";
import { visitSection } from "./app-navigation";

test.use({
  browserName: process.env.MOBILE_ENGINE === "webkit" ? "webkit" : "chromium",
  serviceWorkers: "block",
});
async function remote(page: Page) {
  return (await (await page.request.get("/api/state")).json()) as {
    state: AppState;
    version: number;
  };
}
async function layout(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
  for (const dialog of await page.locator("dialog[open]").all())
    expect(
      await dialog.evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
    ).toBe(true);
}

test("saves machine setups, reviews partial rows, and shows real rep-count records on a phone", async ({
  page,
  baseURL,
}) => {
  const origin = baseURL!;
  expect(
    (
      await page.request.post("/api/auth/signup", {
        headers: { origin },
        data: {
          name: "Refinement Athlete",
          email: `refinements-${randomUUID()}@replog.test`,
          password: "Refinement-test-2026",
        },
      })
    ).ok(),
  ).toBe(true);
  const current = await remote(page),
    state = initialState();
  state.settings = {
    ...state.settings,
    unit: "lb",
    reportUnit: "lb",
    theme: "dark",
  };
  state.routines = [
    {
      ...state.routines[0],
      name: "Machine day",
      exercises: [
        {
          exerciseId: "chest-machine",
          sets: 3,
          repMin: 5,
          repMax: 12,
          rest: 0,
          notes: "",
        },
      ],
    },
  ];
  state.workouts = [5, 10].map((reps, index): Workout => {
    const entry = createWorkoutExercise(state, "chest-machine");
    entry.sets = [
      {
        ...entry.sets[0],
        weight: toKg(reps === 5 ? 60 : 40, "lb"),
        reps,
        done: true,
      },
    ];
    return {
      id: randomUUID(),
      routineId: null,
      name: "Previous machine day",
      startedAt: `2026-10-${20 + index}T10:00:00Z`,
      completedAt: `2026-10-${20 + index}T11:00:00Z`,
      duration: 3600,
      notes: "",
      exercises: [entry],
    };
  });
  state.draft = makeDraft(state, state.routines[0].id);
  const draftId = state.draft.id;
  expect(
    (
      await page.request.put("/api/state", {
        headers: { origin },
        data: { state, version: current.version },
      })
    ).ok(),
  ).toBe(true);
  await page.goto("/");
  await visitSection(page, "Workout");
  await page.locator(".exercise-cues > summary").click();
  await page
    .getByRole("button", { name: "Machine setup", exact: true })
    .click();
  const setup = page.getByRole("dialog", {
    name: "Setup for Chest Press",
    exact: true,
  });
  await setup.getByLabel("Machine seat position", { exact: true }).fill("3");
  await setup
    .getByLabel("Machine grip or handle", { exact: true })
    .fill("Neutral");
  await setup
    .getByLabel("Machine starting resistance (lbs)", { exact: true })
    .fill("20");
  await page.setViewportSize({ width: 320, height: 740 });
  await layout(page);
  expect(
    await setup
      .getByLabel("Machine seat position", { exact: true })
      .evaluate((e) => parseFloat(getComputedStyle(e).fontSize)),
  ).toBeGreaterThanOrEqual(16);
  await mkdir("artifacts/logging-refinements", { recursive: true });
  await page.screenshot({
    path: "artifacts/logging-refinements/machine-setup-320.png",
  });
  await setup.getByRole("button", { name: "Save setup", exact: true }).click();
  await expect(
    page.getByRole("button", {
      name: "Machine setup for Chest Press",
      exact: true,
    }),
  ).toContainText("Seat 3 · Neutral · Start 20 lbs");
  await expect
    .poll(
      async () =>
        (await remote(page)).state.settings.exercisePreferences?.[
          "chest-machine"
        ]?.machineSetups?.default?.seat,
    )
    .toBe("3");
  await page.reload();
  await visitSection(page, "Workout");
  await expect(
    page.getByRole("button", {
      name: "Machine setup for Chest Press",
      exact: true,
    }),
  ).toContainText("Start 20 lbs");
  async function weight(set: number, value: string) {
    await page
      .getByRole("combobox", {
        name: `Choose Chest Press set ${set} weight`,
        exact: true,
      })
      .selectOption("custom");
    const input = page.getByRole("spinbutton", {
      name: `Chest Press set ${set} weight`,
      exact: true,
    });
    await input.fill(value);
    await input.blur();
  }
  await weight(1, "45");
  await page
    .getByRole("combobox", {
      name: "Choose Chest Press set 1 reps",
      exact: true,
    })
    .selectOption("8");
  await weight(2, "50");
  await page
    .getByRole("button", { name: "Finish workout", exact: true })
    .click();
  const review = page.getByRole("dialog", {
    name: "A few entries are unfinished",
    exact: true,
  });
  await expect(review.locator("li")).toHaveCount(1);
  await expect(review).toContainText("Chest Press · Set 2");
  await expect(review).toContainText("Reps are missing");
  await layout(page);
  await page.screenshot({
    path: "artifacts/logging-refinements/finish-review-320.png",
  });
  await review.getByRole("button", { name: /Chest Press · Set 2/ }).click();
  await expect(
    page.getByRole("combobox", {
      name: "Choose Chest Press set 2 reps",
      exact: true,
    }),
  ).toBeFocused();
  await expect(
    page.getByRole("spinbutton", {
      name: "Chest Press set 2 weight",
      exact: true,
    }),
  ).toHaveValue("50");
  await page
    .getByRole("button", { name: "Finish workout", exact: true })
    .click();
  await review
    .getByRole("button", { name: "Finish without these", exact: true })
    .click();
  await expect
    .poll(async () =>
      (await remote(page)).state.workouts.some((w) => w.id === draftId),
    )
    .toBe(true);
  const completed = (await remote(page)).state.workouts.find(
    (w) => w.id === draftId,
  )!;
  expect(completed.exercises[0].sets).toHaveLength(1);
  expect(completed.exercises[0].sets[0].weight).toBeCloseTo(toKg(45, "lb"));
  expect(completed.exercises[0].sets[0].reps).toBe(8);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await visitSection(page, "Progress");
  await page.locator(".exercise-progress-details > summary").click();
  const records = page.locator(".pr-record").filter({ hasText: "Chest Press" });
  await expect(records.locator(".rep-range-bests dd")).toHaveText([
    /60 lbs/,
    /45 lbs/,
    /40 lbs/,
  ]);
  await records.scrollIntoViewIfNeeded();
  await layout(page);
  await page.screenshot({
    path: "artifacts/logging-refinements/rep-records-320.png",
  });
  // A cached older client omitting the new fields must not erase machine notes.
  const saved = await remote(page),
    old = structuredClone(saved.state);
  delete old.settings.exercisePreferences!["chest-machine"].machineSetups;
  expect(
    (
      await page.request.put("/api/state", {
        headers: { origin },
        data: { state: old, version: saved.version },
      })
    ).ok(),
  ).toBe(true);
  expect(
    (await remote(page)).state.settings.exercisePreferences!["chest-machine"]
      .machineSetups!.default!.seat,
  ).toBe("3");
  // A fully completed entry plus untouched rows finishes without a review step.
  await page.setViewportSize({ width: 390, height: 844 });
  await visitSection(page, "Workout");
  await page
    .locator(".routine-card")
    .getByRole("button", { name: "Start routine", exact: true })
    .click();
  await weight(1, "45");
  await page
    .getByRole("combobox", {
      name: "Choose Chest Press set 1 reps",
      exact: true,
    })
    .selectOption("8");
  await page
    .getByRole("button", { name: "Finish workout", exact: true })
    .click();
  await expect(review).toHaveCount(0);
  await expect
    .poll(async () => (await remote(page)).state.workouts.length)
    .toBe(4);
});
