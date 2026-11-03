import { visitSection } from "./app-navigation";
import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { initialState } from "../../src/lib/exercises";
import { normalizeUnits } from "../../src/lib/units";
import { localDate, makeDraft } from "../../src/lib/training";
import { createManualDraft } from "../../src/lib/manual-workouts";
import { addDays } from "../../src/lib/planning";
import type { AppState, WorkoutExercise } from "../../src/lib/model";
test.use({
  browserName: process.env.MOBILE_ENGINE === "webkit" ? "webkit" : "chromium",
  hasTouch: true,
});

test("clear loads, edit undo and sync details preserve the saved workout", async ({
  page,
}) => {
  await seed(page);
  const before = await remote(page);
  await page.getByRole("button", { name: "Edit workout", exact: true }).click();
  const weight = page.getByLabel("Choose Lat Pulldown set 1 weight", {
    exact: true,
  });
  const movement = page.locator("#movement-lat-pull");
  await expect(movement.locator(".load-convention summary")).toHaveText(
    "Machine load",
  );
  await movement.locator(".load-convention summary").click();
  await expect(movement.locator(".load-convention")).toContainText(
    "displayed load",
  );
  await weight.selectOption("55");
  await page
    .locator(".logger-undo")
    .getByRole("button", { name: "Undo edit", exact: true })
    .click();
  await expect(weight).toHaveValue("50");

  // A failed server connection must retain the edit and expose the actual pending record.
  await page.context().setOffline(true);
  await weight.selectOption("55");
  await expect(page.locator(".offline-banner")).toBeVisible();
  await page.getByRole("button", { name: "Sync details", exact: true }).click();
  const dialog = page.getByRole("dialog", {
    name: "Sync details",
    exact: true,
  });
  await expect(dialog).toContainText("Server offline");
  await expect(dialog).toContainText("1 changed record");
  await expect(dialog).toContainText("Workout correction");
  await expect(dialog.locator("time")).toBeVisible();
  await expect(dialog).toContainText("Saved on this device");
  await page.setViewportSize({ width: 320, height: 780 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.context().setOffline(false);
  await dialog.getByRole("button", { name: "Sync now", exact: true }).click();
  await expect(dialog).toContainText("Up to date");
  await expect(dialog).toContainText("None");
  await dialog
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .locator(".workout-sticky-header")
    .getByRole("button", { name: "Save changes", exact: true })
    .click();
  await expect
    .poll(
      async () => (await remote(page)).workouts[0].exercises[0].sets[0].weight,
    )
    .toBe(55);
  await page
    .locator(".toast")
    .getByRole("button", { name: "Undo edit", exact: true })
    .click();
  await expect
    .poll(async () => (await remote(page)).workouts[0])
    .toEqual(before.workouts[0]);
  const after = await remote(page);
  expect(after.draft).toEqual(before.draft);
  expect(after.manualDraft).toEqual(before.manualDraft);
  await visitSection(page, "Home");
  await expect(page.locator(".workout-highlight").first()).toBeVisible();
});
const origin = `http://${process.env.E2E_HOST ?? "127.0.0.1"}:3109`;
async function remote(page: Page): Promise<AppState> {
  return (await (await page.request.get("/api/state")).json()).state;
}
async function open(page: Page) {
  await expect(
    page.getByRole("button", { name: "Open settings", exact: true }),
  ).toBeVisible();
  await visitSection(page, "History");
  await page.getByLabel("Filter workouts by month", { exact: true }).fill("");
  await page.locator(".history-item .workout-feed-open").first().click();
  await expect(
    page.getByRole("dialog", { name: "Upper workout", exact: true }),
  ).toBeVisible();
}
async function seed(page: Page, firstExerciseId = "lat-pull") {
  expect(
    (
      await page.request.post("/api/auth/signup", {
        headers: { origin },
        data: {
          email: `cards-${randomUUID()}@replog.test`,
          name: "Card Athlete",
          password: "RepLog-test-password-2026",
        },
      })
    ).ok(),
  ).toBe(true);
  const current = await (await page.request.get("/api/state")).json();
  const state = normalizeUnits(initialState());
  state.settings.unit = "kg";
  state.settings.reportUnit = "kg";
  state.planning = {
    restDays: [0, 3, 5],
    carryForward: true,
    startsOn: addDays(localDate(), -30),
    exceptions: [],
  };
  const exercise = (
    exerciseId: string,
    weights: number[],
    rpe: number | null = null,
  ): WorkoutExercise => ({
    exerciseId,
    notes: "",
    sets: weights.map((weight) => ({
      id: randomUUID(),
      weight,
      reps: 10,
      rpe,
      kind: "normal",
      done: true,
    })),
  });
  const day = addDays(localDate(), -1);
  state.workouts = [
    {
      id: randomUUID(),
      name: "Upper workout",
      routineId: "upper-a",
      plannedSessionId: `upper-a@${day}`,
      startedAt: new Date(`${day}T17:00:00`).toISOString(),
      completedAt: new Date(`${day}T18:17:00`).toISOString(),
      duration: 4620,
      notes: "Original session note",
      exercises: [
        exercise(firstExerciseId, [50, 55, 60]),
        exercise("db-shoulder", [20, 20, 22.5], 9),
        exercise("incline-db", [20, 22.5, 25]),
        exercise("pushdown", [35, 35, 35]),
      ],
    },
  ];
  state.workouts[0].exercises[1].sets[1].rpe = 10;
  state.draft = makeDraft(state, "lower-a");
  state.manualDraft = createManualDraft(state, { date: day });
  expect(
    (
      await page.request.put("/api/state", {
        headers: { origin },
        data: { state, version: current.version },
      })
    ).ok(),
  ).toBe(true);
  await page.goto("/");
  await open(page);
  return state;
}

for (const width of [320, 390, 768, 1440]) {
  test(`saved workouts use compact cards with top edit access at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const before = await seed(page);
    const dialog = page.getByRole("dialog");
    await expect(
      dialog.getByRole("button", { name: "Edit workout", exact: true }),
    ).toBeInViewport();
    await expect(page.locator(".saved-exercise-card")).toHaveCount(4);
    await page.locator(".saved-exercise-card").last().scrollIntoViewIfNeeded();
    await expect(
      dialog.getByRole("button", { name: "Edit workout", exact: true }),
    ).toBeInViewport();
    const pushdown = page
      .locator(".saved-exercise-card")
      .filter({ hasText: "Triceps Pushdown" });
    await expect(pushdown.locator(".saved-set-list li")).toHaveCount(1);
    await expect(pushdown).toContainText("Sets 1–3");
    await expect(pushdown.locator(".saved-set-rpe")).toHaveCount(0);
    const shoulder = page
      .locator(".saved-exercise-card")
      .filter({ hasText: "Dumbbell Shoulder Press" });
    await expect(shoulder.locator(".saved-set-list li")).toHaveCount(2);
    await expect(page.getByRole("dialog")).not.toContainText("RPE");
    const cards = await page
      .locator(".saved-exercise-card")
      .evaluateAll((els) =>
        els.map((el) => ({
          top: el.getBoundingClientRect().top,
          height: el.getBoundingClientRect().height,
        })),
      );
    if (width > 600)
      expect(Math.abs(cards[0].top - cards[1].top)).toBeLessThan(2);
    expect(Math.max(...cards.map((c) => c.height))).toBeLessThan(200);
    await page
      .getByRole("group", { name: "Workout details weight unit" })
      .getByRole("button", { name: "lbs", exact: true })
      .click();
    await expect(pushdown).toContainText("77.16 lbs × 10");
    await page.getByLabel("More workout actions", { exact: true }).click();
    await expect(
      dialog.getByRole("button", { name: "Share card", exact: true }),
    ).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: "Delete workout", exact: true }),
    ).toBeVisible();
    await page.getByLabel("More workout actions", { exact: true }).click();
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    const fits = await dialog.evaluate(
      (el) => el.scrollWidth <= el.clientWidth + 1,
    );
    expect(fits).toBe(true);
    await mkdir("artifacts/workout-detail", { recursive: true });
    await page.screenshot({
      path: `artifacts/workout-detail/${process.env.MOBILE_ENGINE ?? "chromium"}-${width}.png`,
    });
    expect(await remote(page)).toEqual(before);
  });
}

test("workout corrections persist without changing identity, live drafts or saved routines", async ({
  page,
}) => {
  const before = await seed(page);
  await page.getByRole("button", { name: "Edit workout", exact: true }).click();
  await expect(
    page.getByLabel("Workout weight unit", { exact: true }),
  ).toHaveCount(1);
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    const metadata = page.locator(".workout-edit-metadata");
    await metadata.scrollIntoViewIfNeeded();
    const fields = await metadata.locator("label").evaluateAll((labels) =>
      labels.map((label) => {
        const input = label.querySelector("input")!.getBoundingClientRect();
        const range = document.createRange();
        range.selectNode(label.firstChild!);
        const text = range.getBoundingClientRect();
        const bounds = label.getBoundingClientRect();
        return {
          top: input.top,
          separated: text.bottom <= input.top || text.right + 8 <= input.left,
          width: input.width,
          contained:
            input.left >= bounds.left && input.right <= bounds.right + 1,
        };
      }),
    );
    expect(fields.every((f) => f.separated && f.contained)).toBe(true);
    if (width <= 480) expect(fields.every((f) => f.width >= 150)).toBe(true);
    if (width === 1440)
      expect(
        Math.max(...fields.map((f) => f.top)) -
          Math.min(...fields.map((f) => f.top)),
      ).toBeLessThan(2);
    await page.screenshot({
      path: `artifacts/workout-detail/${process.env.MOBILE_ENGINE ?? "chromium"}-${width}-edit-fields.png`,
    });
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await expect(page.locator(".workout-page")).not.toContainText("RPE");
  await expect(page.getByLabel(/RPE/)).toHaveCount(0);
  const movement = page.locator("#movement-lat-pull");
  await movement.scrollIntoViewIfNeeded();
  const alignment = await movement.evaluate((el) => {
    const heading = el
      .querySelector(".set-table-head > span")!
      .getBoundingClientRect();
    return [...el.querySelectorAll(".set-row")].map((row) => {
      const number = row
        .querySelector(".set-type-select")!
        .getBoundingClientRect();
      const weight = row
        .querySelector(".workout-number")!
        .getBoundingClientRect();
      return {
        horizontal: Math.abs(
          number.left + number.width / 2 - heading.left - heading.width / 2,
        ),
        vertical: Math.abs(
          number.top + number.height / 2 - weight.top - weight.height / 2,
        ),
      };
    });
  });
  expect(alignment.every((row) => row.horizontal < 2 && row.vertical < 2)).toBe(
    true,
  );
  expect((await movement.boundingBox())!.width).toBeLessThanOrEqual(720);
  const inputs = await movement
    .locator(".set-row")
    .first()
    .locator(".workout-number")
    .evaluateAll((fields) =>
      fields.map((field) => field.getBoundingClientRect().width),
    );
  expect(inputs[0]).toBeLessThanOrEqual(144);
  expect(inputs[1]).toBeLessThanOrEqual(112);
  expect(
    (await movement.locator(".add-set").boundingBox())!.width,
  ).toBeLessThan(200);
  await page.screenshot({
    path: `artifacts/workout-detail/${process.env.MOBILE_ENGINE ?? "chromium"}-compact-logging.png`,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .getByLabel("Choose Lat Pulldown set 1 weight", { exact: true })
    .selectOption("55");
  await page
    .getByLabel("Choose Lat Pulldown set 1 reps", { exact: true })
    .selectOption("12");
  await page
    .getByRole("button", { name: "Remove Triceps Pushdown", exact: true })
    .click();
  await page.getByLabel("Edit workout duration", { exact: true }).fill("70");
  await page
    .locator(".workout-sticky-header")
    .getByRole("button", { name: "Save changes", exact: true })
    .click();
  await expect(page.locator(".sync-status")).toContainText("Synced");
  const after = await remote(page);
  expect(after.historyEdit).toBeNull();
  expect(after.workouts).toHaveLength(1);
  expect(after.workouts[0]).toMatchObject({
    id: before.workouts[0].id,
    routineId: before.workouts[0].routineId,
    plannedSessionId: before.workouts[0].plannedSessionId,
    duration: 4200,
  });
  expect(after.workouts[0].exercises[0].sets[0]).toMatchObject({
    weight: 55,
    reps: 12,
    done: true,
  });
  expect(after.workouts[0].exercises).toHaveLength(3);
  expect(after.draft).toEqual(before.draft);
  expect(after.manualDraft).toEqual(before.manualDraft);
  expect(after.routines).toEqual(before.routines);
  await page.reload();
  await open(page);
  await expect(page.locator(".saved-exercise-card").first()).toContainText(
    "55 kg × 12",
  );
  await expect(page.locator(".saved-exercise-card")).toHaveCount(3);
});

for (const correction of ["library", "custom"] as const) {
  test(`saved workout ${correction} exercise correction preserves all weights and reps through save and reload`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const before = await seed(page, "bench");
    await page
      .getByRole("button", { name: "Edit workout", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Swap Bench Press", exact: true })
      .click();
    const picker = page.getByRole("dialog");
    await expect(picker).toContainText(
      "keeping its recorded sets, weights and reps",
    );
    const name =
      correction === "library" ? "Chest Press" : "Iso-Lateral Bench Press";
    await picker.getByLabel("Search exercises", { exact: true }).fill(name);
    if (correction === "library") {
      await picker
        .locator(".picker-item")
        .filter({ hasText: "Chest Press" })
        .click();
    } else {
      await picker
        .getByRole("button", { name: `Create “${name}”`, exact: true })
        .click();
      const form = page.getByRole("dialog").filter({
        has: page.getByRole("heading", {
          name: "Create a custom exercise",
          exact: true,
        }),
      });
      await form
        .getByRole("combobox", { name: "Equipment", exact: true })
        .selectOption("Machine");
      await form
        .getByRole("button", { name: "Create & swap", exact: true })
        .click();
    }
    await expect(
      page.getByRole("heading", { name, exact: true }),
    ).toBeVisible();
    for (let i = 0; i < 3; i++) {
      await expect(
        page.getByLabel(`Choose ${name} set ${i + 1} weight`, { exact: true }),
      ).toHaveValue(String([50, 55, 60][i]));
      await expect(
        page.getByLabel(`Choose ${name} set ${i + 1} reps`, { exact: true }),
      ).toHaveValue("10");
    }
    await page
      .locator(".workout-sticky-header")
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
    await expect
      .poll(async () => {
        const state = await remote(page);
        return (
          state.historyEdit === null &&
          state.workouts[0].exercises[0].exerciseId !== "bench"
        );
      })
      .toBe(true);
    const after = await remote(page);
    expect(after.workouts).toHaveLength(1);
    expect(after.workouts[0].exercises[0].sets).toEqual(
      before.workouts[0].exercises[0].sets,
    );
    expect(after.workouts[0].exercises.slice(1)).toEqual(
      before.workouts[0].exercises.slice(1),
    );
    for (const field of [
      "id",
      "startedAt",
      "completedAt",
      "duration",
      "plannedSessionId",
      "routineId",
    ] as const)
      expect(after.workouts[0][field]).toEqual(before.workouts[0][field]);
    expect(after.routines).toEqual(before.routines);
    expect(after.draft).toEqual(before.draft);
    expect(after.manualDraft).toEqual(before.manualDraft);
    if (correction === "custom")
      expect(
        after.customExercises.find((e) => e.name === name)?.equipment,
      ).toBe("Machine");
    await page.reload();
    await open(page);
    await expect(page.locator(".saved-exercise-card").first()).toContainText(
      name,
    );
    await expect(page.locator(".saved-exercise-card").first()).toContainText(
      "50 kg × 10",
    );
  });
}

test("injury context survives save, reload and an older-client save without changing recorded work", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const before = await seed(page, "bench");
  await page.getByRole("button", { name: "Edit workout", exact: true }).click();
  await page.locator(".injury-editor > summary").click();
  await page
    .getByRole("checkbox", {
      name: "This session was affected by injury or pain",
      exact: true,
    })
    .check();
  await page
    .getByLabel("Affected area", { exact: true })
    .fill("Synthetic test area");
  await page
    .getByLabel("Injury or pain notes", { exact: true })
    .fill("Synthetic note for persistence testing");
  await page
    .getByRole("checkbox", { name: "I cut this session short", exact: true })
    .check();
  await expect(
    page.getByRole("checkbox", {
      name: "Exclude from performance comparisons and load suggestions",
      exact: true,
    }),
  ).toBeChecked();
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    expect(
      await page
        .locator(".injury-editor")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    ).toBe(true);
  }
  await page
    .locator(".workout-sticky-header")
    .getByRole("button", { name: "Save changes", exact: true })
    .click();
  await expect
    .poll(async () => (await remote(page)).workouts[0].injury?.area)
    .toBe("Synthetic test area");
  const current = await (await page.request.get("/api/state")).json();
  expect(current.state.workouts[0].exercises).toEqual(
    before.workouts[0].exercises,
  );
  expect(current.state.workouts).toHaveLength(1);
  // An old cached client omits the new field. The server must preserve it.
  delete current.state.workouts[0].injury;
  expect(
    (
      await page.request.put("/api/state", {
        headers: { origin },
        data: current,
      })
    ).ok(),
  ).toBe(true);
  await page.reload();
  await open(page);
  await expect(page.locator(".injury-note")).toContainText(
    "Synthetic test area",
  );
  await expect(page.locator(".injury-note")).toContainText(
    "Excluded from strength trends",
  );
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await visitSection(page, "Progress");
  const chart = page.getByRole("region", {
    name: "Bodyweight and strength",
    exact: true,
  });
  const flag = chart.getByRole("button", { name: /Injury \/ pain,/ });
  await expect(flag).toHaveCount(1);
  await flag.click();
  await expect(chart.locator(".body-injury-details")).toContainText(
    "Synthetic test area",
  );
  await expect(chart.locator(".body-injury-details")).toContainText(
    "Synthetic note for persistence testing",
  );
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const bounds = await flag.boundingBox();
    expect(bounds!.width).toBeGreaterThanOrEqual(44);
    expect(
      await chart.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    ).toBe(true);
  }
  await chart
    .getByRole("button", { name: "Close injury details", exact: true })
    .click();
  await open(page);
  await page.getByRole("button", { name: "Edit workout", exact: true }).click();
  await page.locator(".injury-editor > summary").click();
  await page
    .getByRole("checkbox", {
      name: "This session was affected by injury or pain",
      exact: true,
    })
    .uncheck();
  await page
    .locator(".workout-sticky-header")
    .getByRole("button", { name: "Save changes", exact: true })
    .click();
  await expect
    .poll(async () => (await remote(page)).workouts[0].injury)
    .toBeNull();
});
