import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { makeDraft } from "../../src/lib/training";
import { toKg } from "../../src/lib/units";
import { workoutCardContent } from "../../src/lib/workout-card";
import { EXERCISES } from "../../src/lib/exercises";

test.use({
  browserName: process.env.MOBILE_ENGINE === "webkit" ? "webkit" : "chromium",
});
test("bodyweight sets log reps or added load and retain that meaning in history and sharing", async ({
  page,
}) => {
  const headers = { origin: "http://127.0.0.1:3109" };
  await page.request.post("/api/auth/signup", {
    headers,
    data: {
      name: "Bodyweight Athlete",
      email: `bw-${randomUUID()}@replog.test`,
      password: "Bodyweight-test-password-2026",
    },
  });
  const remote = await (await page.request.get("/api/state")).json(),
    state = remote.state;
  state.settings.unit = "lb";
  state.settings.reportUnit = "lb";
  state.measurements.push({
    id: randomUUID(),
    date: new Date().toISOString().slice(0, 10),
    weight: 80,
    note: "Body mass must stay separate",
  });
  state.draft = makeDraft(state);
  state.draft.name = "Pull-up session";
  state.draft.unit = "lb";
  state.draft.exercises = [
    {
      exerciseId: "pullup",
      notes: "",
      sets: [0, 0].map((weight) => ({
        id: randomUUID(),
        weight,
        reps: 8,
        done: false,
        kind: "normal",
        rpe: null,
        entered: { weight: false, reps: false },
      })),
    },
  ];
  expect(
    (
      await page.request.put("/api/state", {
        headers,
        data: { state, version: remote.version },
      })
    ).ok(),
  ).toBe(true);
  await page.goto("/");
  await page
    .getByRole("button", { name: "Resume workout", exact: true })
    .click();
  const card = page.locator("#movement-pullup");
  await expect(card.locator(".set-table-head")).toContainText("ADDED LBS");
  await expect(card).toContainText("0 means bodyweight");
  const first = card.getByRole("combobox", {
    name: "Choose Pull Up set 1 added weight",
    exact: true,
  });
  await expect(
    first.getByRole("option", { name: "Bodyweight only", exact: true }),
  ).toHaveAttribute("value", "0");
  await expect(
    first.getByRole("option", { name: "+20 lbs added", exact: true }),
  ).toHaveAttribute("value", "20");
  // A real reps entry confirms a bodyweight-only set; untouched targets stay unlogged.
  await card
    .getByRole("combobox", { name: "Choose Pull Up set 1 reps", exact: true })
    .selectOption("12");
  await expect(card.locator(".set-row.complete")).toHaveCount(1);
  await card
    .getByRole("combobox", {
      name: "Choose Pull Up set 2 added weight",
      exact: true,
    })
    .selectOption("20");
  await expect(card.locator(".set-row.complete")).toHaveCount(2);
  const toggle = card.getByRole("button", { name: "Pull Up", exact: true });
  if ((await toggle.getAttribute("aria-expanded")) === "false")
    await toggle.click();
  await card
    .getByRole("combobox", {
      name: "Choose Pull Up set 1 added weight",
      exact: true,
    })
    .selectOption("");
  await expect(card.locator(".set-row.complete")).toHaveCount(1);
  await first.selectOption("0");
  await expect(card.locator(".set-row.complete")).toHaveCount(2);
  await mkdir("artifacts/bodyweight", { recursive: true });
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await card.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: `artifacts/bodyweight/${process.env.MOBILE_ENGINE ?? "chromium"}-${width}-logging.png`,
    });
  }
  await page
    .locator(".workout-finish-banner")
    .getByRole("button", { name: "Finish workout", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText("Workout saved");
  await expect(page.locator(".sync-status")).toContainText(
    "Synced",
  );
  const saved = (await (await page.request.get("/api/state")).json()).state,
    workout = saved.workouts[0];
  expect(workout.exercises[0].sets[0]).toMatchObject({
    weight: 0,
    reps: 12,
    done: true,
  });
  expect(workout.exercises[0].sets[1].weight).toBeCloseTo(toKg(20, "lb"), 8);
  expect(saved.measurements).toEqual(state.measurements);
  const shared = workoutCardContent(workout, saved, EXERCISES, {
    mode: "session",
    exerciseId: "pullup",
    showTitle: true,
    showDate: true,
    showDuration: true,
    showExercises: true,
    showWeights: true,
  });
  expect(shared.rows[0].detail).toContain("Bodyweight × 12");
  expect(shared.rows[0].detail).toContain("Bodyweight + 20 lbs × 8");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await page.locator(".home-workout-feed .workout-feed-open").first().click();
  await expect(page.getByRole("dialog")).toContainText("Bodyweight × 12");
  await expect(page.getByRole("dialog")).toContainText(
    "Bodyweight + 20 lbs × 8",
  );
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Edit workout", exact: true })
    .click();
  await expect(page.locator("#movement-pullup .set-table-head")).toContainText(
    "ADDED LBS",
  );
});
