import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { initialState } from "../../src/lib/exercises";
import {
  createWorkoutExercise,
  makeDraft,
  weekStart,
} from "../../src/lib/training";

test.use({
  browserName: process.env.MOBILE_ENGINE === "webkit" ? "webkit" : "chromium",
});

test("calves are discoverable, loggable and represented by real weekly sets in the muscle map", async ({
  page,
  baseURL,
}) => {
  const origin = new URL(baseURL!).origin;
  await page.request.post("/api/auth/signup", {
    headers: { origin },
    data: {
      name: "Calf Athlete",
      email: `calves-${randomUUID()}@replog.test`,
      password: "Calves-browser-test-2026",
    },
  });
  const remote = await (await page.request.get("/api/state")).json();
  const state = initialState();
  const exercise = createWorkoutExercise(state, "calf");
  exercise.sets = Array.from({ length: 4 }, (_, i) => ({
    id: `calf-set-${i}`,
    weight: 40,
    reps: 12,
    rpe: null,
    kind: i === 2 ? "warmup" : "normal",
    done: i !== 3,
  }));
  const chest = createWorkoutExercise(state, "bench");
  chest.sets = [
    {
      id: "chest-set",
      weight: 30,
      reps: 8,
      rpe: null,
      kind: "normal",
      done: true,
    },
  ];
  const now = new Date().toISOString();
  const older = new Date(weekStart().getTime() - 86400000).toISOString();
  state.workouts = [
    {
      id: "calf-current",
      name: "Calf session",
      routineId: null,
      startedAt: now,
      completedAt: now,
      duration: 1800,
      notes: "",
      exercises: [exercise, chest],
    },
    {
      id: "calf-old",
      name: "Previous week",
      routineId: null,
      startedAt: older,
      completedAt: older,
      duration: 1800,
      notes: "",
      exercises: [exercise],
    },
  ];
  state.draft = makeDraft(state, state.routines[0].id);
  state.draft.exercises = [];
  expect(
    (
      await page.request.put("/api/state", {
        headers: { origin },
        data: { state, version: remote.version },
      })
    ).ok(),
  ).toBe(true);
  await page.goto("/");
  await expect(page.locator(".sync-status")).toContainText("Synced");
  await page.locator(".overview-summary > summary").click();
  const card = page.locator(".muscles-card");
  const back = card.getByRole("group", {
    name: "Back muscle map",
    exact: true,
  });
  const calves = back.getByRole("button", {
    name: "Calves, 2 working sets this week",
    exact: true,
  });
  await calves.focus();
  await calves.press("Enter");
  await expect(
    card.getByLabel("Explore a muscle", { exact: true }),
  ).toHaveCount(0);
  await expect(card.getByRole("status")).toHaveCount(0);
  await expect(calves).toHaveAttribute("aria-pressed", "true");
  expect(await calves.getAttribute("fill")).toBe("#c35c30");
  await expect(card.locator(".muscle-bars")).toContainText("Calves");
  await expect(card.locator(".muscle-bars")).toContainText("2 sets");
  await mkdir("artifacts/muscle-map", { recursive: true });
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await card.scrollIntoViewIfNeeded();
    expect(
      await card.evaluate(
        (element) => element.scrollWidth <= element.clientWidth,
      ),
    ).toBe(true);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(
      (
        await new AxeBuilder({ page })
          .include(".muscles-card")
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    await card.screenshot({ path: `artifacts/muscle-map/${width}-calves.png` });
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page
    .getByRole("complementary")
    .getByRole("button", { name: "Exercises", exact: true })
    .click();
  await page.getByLabel("Search movements", { exact: true }).fill("calves");
  await expect(page.locator(".library-exercise")).toHaveCount(6);
  await page.getByLabel("Search movements", { exact: true }).fill("calfs");
  await expect(page.locator(".library-exercise")).toHaveCount(6);
  await page.getByLabel("Equipment", { exact: true }).selectOption("Dumbbell");
  await expect(page.locator(".library-exercise")).toHaveCount(1);
  await expect(page.locator(".library-exercise")).toContainText(
    "Dumbbell Calf Raise",
  );
  await page
    .getByRole("complementary")
    .getByRole("button", { name: "Routines", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Resume workout", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Choose an exercise", exact: true })
    .click();
  const picker = page.getByRole("dialog");
  await picker.getByLabel("Search exercises", { exact: true }).fill("calves");
  await expect(picker.locator(".picker-list .picker-item")).toHaveCount(6);
  await picker.getByRole("button", { name: /Dumbbell Calf Raise/ }).click();
  await picker
    .getByRole("button", { name: "Add 1 exercise", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Dumbbell Calf Raise", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".sync-status")).toContainText("Synced");
  const after = (await (await page.request.get("/api/state")).json()).state;
  expect(after.workouts).toEqual(state.workouts);
  expect(after.routines).toEqual(state.routines);
  expect(
    after.draft.exercises.map(
      (entry: { exerciseId: string }) => entry.exerciseId,
    ),
  ).toEqual(["db-calf"]);
});
