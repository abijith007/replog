import { visitSection } from "./app-navigation";
import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { initialState } from "../../src/lib/exercises";
import { makeDraft } from "../../src/lib/training";
import { normalizeUnits } from "../../src/lib/units";
import type { AppState } from "../../src/lib/model";
const origin = "http://127.0.0.1:3109";
async function getState(page: Page): Promise<AppState> {
  return (await (await page.request.get("/api/state")).json()).state;
}
async function seed(page: Page, draft = true, logged = false) {
  const signup = await page.request.post("/api/auth/signup", {
    headers: { origin },
    data: {
      email: `flex-${randomUUID()}@forma.test`,
      password: "Flexible-routines-test-2026",
      name: "Flexible Athlete",
    },
  });
  expect(signup.ok()).toBe(true);
  const current = await (await page.request.get("/api/state")).json();
  const state = normalizeUnits(initialState());
  state.planning = {
    restDays: [1, 4],
    carryForward: true,
    startsOn: new Date().toISOString().slice(0, 10),
    exceptions: [],
  };
  if (draft) {
    state.routines[0].name = "Push";
    state.routines[0].days = [2];
    state.routines[0].exercises = state.routines[0].exercises.slice(0, 1);
    state.draft = makeDraft(state, "upper-a");
    state.draft.exercises[0].sets = state.draft.exercises[0].sets.map(
      (s, index) => ({
        ...s,
        weight: 60,
        reps: 8,
        done: logged && index === 0,
      }),
    );
    state.workouts = [
      {
        id: randomUUID(),
        routineId: null,
        name: "Machine history",
        startedAt: "2026-10-20T12:00:00.000Z",
        completedAt: "2026-10-20T13:00:00.000Z",
        duration: 3600,
        notes: "",
        exercises: [
          {
            exerciseId: "chest-machine",
            notes: "",
            sets: [1, 2, 3].map((n) => ({
              id: `machine-${n}`,
              weight: 25,
              reps: 12,
              rpe: 8,
              done: true,
              kind: "normal",
            })),
          },
        ],
      },
    ];
  }
  const saved = await page.request.put("/api/state", {
    headers: { origin },
    data: { state, version: current.version },
  });
  expect(saved.ok()).toBe(true);
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Open settings" }),
  ).toBeVisible();
}
async function saved(page: Page) {
  await expect(page.locator(".sync-status")).toContainText("Synced");
}
async function chooseMachine(page: Page) {
  await page
    .getByRole("button", { name: "Swap exercise: Bench Press", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^Chest Press/ })
    .click();
}

test("session swaps use their own history, keep the base routine, and update it only after review", async ({
  page,
}) => {
  await seed(page);
  await page.locator(".resume-banner").click();
  await chooseMachine(page);
  await expect(
    page.getByRole("heading", { name: "Chest Press", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("spinbutton", {
      name: "Chest Press set 1 weight",
      exact: true,
    }),
  ).toHaveAttribute("placeholder", "27.5");
  await page.getByRole("button", { name: "Undo swap", exact: true }).click();
  await expect(
    page.getByRole("spinbutton", {
      name: "Bench Press set 1 weight",
      exact: true,
    }),
  ).toHaveAttribute("placeholder", "60");
  await chooseMachine(page);
  await saved(page);
  expect((await getState(page)).routines[0].exercises[0].exerciseId).toBe(
    "bench",
  );
  await page.reload();
  await page.locator(".resume-banner").click();
  await expect(
    page.getByRole("heading", { name: "Chest Press", exact: true }),
  ).toBeVisible();
  await page
    .getByLabel("Choose Chest Press set 1 reps", { exact: true })
    .selectOption("8");
  const machineWeight = page.getByLabel("Choose Chest Press set 1 weight", {
    exact: true,
  });
  await machineWeight.selectOption("range");
  await machineWeight.selectOption("27.5");
  await saved(page);
  const draft = (await getState(page)).draft!;
  expect(draft.restEndsAt).toBe(0);
  await page
    .getByRole("button", { name: "Finish workout", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText("Workout saved");
  await saved(page);
  const before = await getState(page);
  expect(before.routines[0].exercises[0].exerciseId).toBe("bench");
  expect(before.workouts.at(-1)!.exercises[0].exerciseId).toBe("chest-machine");
  await page
    .getByRole("button", { name: "Review & update routine", exact: true })
    .click();
  await expect(page.locator(".routine-edit-item")).toContainText("Chest Press");
  await expect(
    page.getByRole("textbox", { name: "Routine name", exact: true }),
  ).toHaveValue("Push");
  await page.getByRole("button", { name: "Save routine", exact: true }).click();
  await saved(page);
  const after = await getState(page);
  expect(after.routines[0].id).toBe("upper-a");
  expect(after.routines[0].days).toEqual([2]);
  expect(after.routines[0].exercises[0]).toMatchObject({
    exerciseId: "chest-machine",
    sets: 1,
    repMin: 6,
    repMax: 8,
    rest: 120,
  });
  expect(after.workouts).toEqual(before.workouts);
});

test("the live exercise menu stays compact and a confirmed swap replaces the logged slot", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await seed(page, true, true);
  await page.locator(".resume-banner").click();
  const before = await getState(page);

  await page
    .getByRole("button", { name: "More for Bench Press", exact: true })
    .click();
  const menu = page.getByRole("dialog", {
    name: "Bench Press options",
    exact: true,
  });
  await expect(
    menu.getByRole("button", { name: "History", exact: true }),
  ).toBeVisible();
  await expect(menu.getByText("Manage exercise", { exact: true })).toHaveCount(
    0,
  );
  await expect(menu.getByRole("button", { name: /Swap/ })).toHaveCount(0);
  await expect(
    menu.getByRole("button", { name: "Remove Bench Press", exact: true }),
  ).toBeVisible();
  await menu.getByRole("button", { name: "Notes & cues", exact: true }).click();
  const notes = page.getByRole("dialog", {
    name: "Bench Press notes",
    exact: true,
  });
  await expect(notes.getByLabel("Bench Press form cues")).toBeVisible();
  await notes
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();

  await chooseMachine(page);
  const confirm = page.getByRole("dialog", {
    name: "Replace logged exercise?",
    exact: true,
  });
  await confirm
    .getByRole("button", { name: "Keep exercise", exact: true })
    .click();
  expect((await getState(page)).draft).toEqual(before.draft);

  await chooseMachine(page);
  await confirm
    .getByRole("button", { name: "Replace exercise", exact: true })
    .click();
  await expect(page.locator("#movement-chest-machine")).toBeVisible();
  await expect(page.locator("#movement-bench")).toHaveCount(0);
  await expect
    .poll(async () =>
      (await getState(page)).draft?.exercises.map((e) => e.exerciseId),
    )
    .toEqual(["chest-machine"]);
  await page.getByRole("button", { name: "Undo swap", exact: true }).click();
  await expect
    .poll(async () => (await getState(page)).draft?.exercises[0].sets[0].done)
    .toBe(true);
});

test("sets up the named five-day split with empty flexible routines and keeps the previous library", async ({
  page,
}) => {
  await seed(page, false);
  await visitSection(page, "Routines");
  await page
    .getByRole("button", { name: "Routine tools", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Set up five-day split", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText(
    "New routines start empty",
  );
  await page
    .getByRole("button", { name: "Use this split", exact: true })
    .click();
  await saved(page);
  const state = await getState(page);
  expect(state.routines.slice(0, 5).map((r) => r.name)).toEqual([
    "Push",
    "Pull",
    "Legs",
    "Upper",
    "Lower",
  ]);
  expect(
    state.routines.slice(0, 5).every((r) => r.exercises.length === 0),
  ).toBe(true);
  expect(state.routines).toHaveLength(9);
  expect(state.planning!.restDays).toEqual([1, 4]);
  await expect(
    page.getByRole("heading", { name: "Push", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".routine-library")).toContainText(
    "Other routines",
  );
  await expect(
    page.getByRole("heading", { name: "Upper Body A", exact: true }),
  ).not.toBeVisible();
  const push = page
    .locator(".routine-card")
    .filter({ has: page.getByRole("heading", { name: "Push", exact: true }) });
  await push
    .getByRole("button", { name: "Start routine", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Workout in progress", exact: true }),
  ).toBeVisible();
  await saved(page);
  expect((await getState(page)).draft?.name).toBe("Push");
  await page
    .getByRole("button", { name: "Choose an exercise", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^Bench Press/ })
    .click();
  await expect(
    page.getByRole("heading", { name: "Bench Press", exact: true }),
  ).toBeVisible();
  await saved(page);
  expect(
    (await getState(page)).routines.find((r) => r.name === "Push")!.exercises,
  ).toEqual([]);
});
