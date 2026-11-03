import { visitSection } from "./app-navigation";
import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { initialState } from "../../src/lib/exercises";
import { makeDraft } from "../../src/lib/training";
import { normalizeUnits } from "../../src/lib/units";
import type { AppState } from "../../src/lib/model";
const origin = "http://127.0.0.1:3109";
async function state(page: Page): Promise<AppState> {
  return (await (await page.request.get("/api/state")).json()).state;
}
async function seed(page: Page, live = true) {
  const signup = await page.request.post("/api/auth/signup", {
    headers: { origin },
    data: {
      email: `adhoc-${randomUUID()}@replog.test`,
      name: "RepLog Athlete",
      password: "RepLog-test-password-2026",
    },
  });
  expect(signup.ok()).toBe(true);
  const current = await (await page.request.get("/api/state")).json();
  const s = normalizeUnits(initialState());
  if (live) s.draft = makeDraft(s, "lower-a");
  const save = await page.request.put("/api/state", {
    headers: { origin },
    data: { state: s, version: current.version },
  });
  expect(save.ok()).toBe(true);
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Open settings" }),
  ).toBeVisible();
  await expect(page.locator(".sync-status")).toContainText(
    "Synced",
  );
  return s;
}
async function saved(page: Page) {
  await expect(page.locator(".sync-status")).toContainText(
    "Synced",
  );
}
async function create(page: Page, label: string) {
  await expect(page.getByLabel("Exercise name", { exact: true })).toHaveValue(
    "V-s",
  );
  await page.getByLabel("Exercise name", { exact: true }).fill("V-Squat");
  await page
    .getByRole("combobox", { name: "Primary muscle", exact: true })
    .selectOption("Quads");
  await page
    .getByRole("combobox", { name: "Equipment", exact: true })
    .selectOption("Machine");
  await page
    .getByLabel("Movement notes", { exact: true })
    .fill("My gym V-squat machine.");
  await page.getByRole("button", { name: label, exact: true }).click();
}

test("creates an ad-hoc movement from workout search and retains the session after reload", async ({
  page,
}) => {
  const before = await seed(page);
  await page.locator(".resume-banner").click();
  await page.getByRole("button", { name: "Add exercise", exact: true }).click();
  await page.getByLabel("Search exercises", { exact: true }).fill("V-s");
  await page.getByRole("button", { name: "Create “V-s”", exact: true }).click();
  await create(page, "Create & add");
  await expect(
    page.getByRole("heading", { name: "V-Squat", exact: true }),
  ).toBeVisible();
  await saved(page);
  const after = await state(page);
  expect(after.customExercises[0]).toMatchObject({
    name: "V-Squat",
    muscle: "Quads",
    equipment: "Machine",
  });
  expect(after.draft!.exercises.at(-1)!.exerciseId).toBe(
    after.customExercises[0].id,
  );
  expect(after.draft!.id).toBe(before.draft!.id);
  expect(after.routines).toEqual(before.routines);
  await page.reload();
  await page.locator(".resume-banner").click();
  await expect(
    page.getByRole("heading", { name: "V-Squat", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("creates a movement in a manual entry while preserving the separate live workout", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  const before = await seed(page);
  await visitSection(page, "History");
  await page
    .getByRole("button", { name: /^Log (?:completed )?workout$/ })
    .click();
  await page
    .getByRole("button", { name: "Choose an exercise", exact: true })
    .click();
  await page.getByLabel("Search exercises", { exact: true }).fill("V-s");
  await page.getByRole("button", { name: "Create “V-s”", exact: true }).click();
  await create(page, "Create & add");
  await saved(page);
  const after = await state(page);
  expect(after.draft).toEqual(before.draft);
  expect(after.manualDraft!.exercises[0].exerciseId).toBe(
    after.customExercises[0].id,
  );
  await expect(
    page.getByRole("heading", { name: "V-Squat", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(accessibility.violations).toEqual([]);
});

test("creating from a routine picker preserves unsaved routine fields and saves its reference", async ({
  page,
}) => {
  await seed(page, false);
  await visitSection(page, "Routines");
  await page
    .getByRole("button", { name: "Create routine", exact: true })
    .click();
  await page.getByLabel("Routine name", { exact: true }).fill("My machine day");
  await page
    .getByLabel("Description", { exact: true })
    .fill("Keep this unsaved description");
  await page.getByRole("button", { name: "Add exercise", exact: true }).click();
  await page.getByLabel("Search exercises", { exact: true }).fill("V-s");
  await page.getByRole("button", { name: "Create “V-s”", exact: true }).click();
  await create(page, "Create & use");
  await expect(page.getByLabel("Routine name", { exact: true })).toHaveValue(
    "My machine day",
  );
  await expect(page.getByLabel("Description", { exact: true })).toHaveValue(
    "Keep this unsaved description",
  );
  await expect(page.locator(".routine-edit-item")).toContainText("V-Squat");
  await page.getByRole("button", { name: "Save routine", exact: true }).click();
  await saved(page);
  const after = await state(page);
  expect(
    after.routines.find((r) => r.name === "My machine day")!.exercises[0]
      .exerciseId,
  ).toBe(after.customExercises[0].id);
});

test("RepLog branding, favicon, app icons and manifest are available", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page).toHaveTitle("RepLog — Workout Tracker");
  await expect(page.locator(".auth-story .brand")).toContainText("RepLog");
  const ico = await page.request.get("/favicon.ico");
  expect(ico.ok()).toBe(true);
  const bytes = await ico.body();
  expect([...bytes.subarray(0, 4)]).toEqual([0, 0, 1, 0]);
  expect(bytes.readUInt16LE(4)).toBe(3);
  const icon = await page.request.get("/icon.svg");
  expect(icon.ok()).toBe(true);
  expect(await icon.text()).toContain('viewBox="0 0 64 64"');
  const manifest = await (
    await page.request.get("/manifest.webmanifest")
  ).json();
  expect(manifest.short_name).toBe("RepLog");
  for (const size of [180, 192, 512]) {
    const r = await page.request.get(`/icon-${size}.png`);
    expect(r.ok()).toBe(true);
    const png = await r.body();
    expect(png.readUInt32BE(16)).toBe(size);
    expect(png.readUInt32BE(20)).toBe(size);
  }
});

test("mobile navigation and dialogs preserve keyboard focus and block background scrolling", async ({
  page,
}) => {
  await seed(page, false);
  const open = page.getByRole("button", {
    name: "Open navigation",
    exact: true,
  });
  await open.click();
  await expect(open).toHaveAttribute("aria-expanded", "true");
  expect(
    await page.evaluate(() =>
      document.querySelector(".sidebar")!.contains(document.activeElement),
    ),
  ).toBe(true);
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    expect(
      await page.evaluate(() =>
        document.querySelector(".sidebar")!.contains(document.activeElement),
      ),
    ).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(open).toHaveAttribute("aria-expanded", "false");
  await expect(open).toBeFocused();
  await visitSection(page, "Routines");
  const create = page.getByRole("button", {
    name: "Create routine",
    exact: true,
  });
  await create.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.style.overflow),
  ).toBe("hidden");
  await page.keyboard.press("Tab");
  expect(
    await page.evaluate(() =>
      document.querySelector("dialog")!.contains(document.activeElement),
    ),
  ).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(create).toBeFocused();
  expect(
    await page.evaluate(() => document.documentElement.style.overflow),
  ).not.toBe("hidden");
});

test("calendar actions fit a narrow dialog with several planned sessions", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await seed(page, false);
  const current = await (await page.request.get("/api/state")).json();
  const s = current.state as AppState;
  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  s.routines[0].name = "Legs";
  s.routines[1].name = "Pull";
  s.routines[0].exercises = [];
  s.routines[1].exercises = [];
  s.planning = {
    restDays: [1, 4],
    carryForward: true,
    startsOn: today,
    exceptions: s.routines.slice(0, 2).map((r) => ({
      id: `${r.id}@${today}`,
      routineId: r.id,
      originalDate: today,
      date: today,
      explicit: true,
    })),
  };
  const save = await page.request.put("/api/state", {
    headers: { origin },
    data: { state: s, version: current.version },
  });
  expect(save.ok()).toBe(true);
  await page.reload();
  await page.locator(".week-day.today").click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("heading", { name: "Legs", exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("heading", { name: "Pull", exact: true }),
  ).toBeVisible();
  const fits = await dialog.evaluate((el) => {
    const box = el.getBoundingClientRect();
    return (
      [...el.querySelectorAll(".planned-session-actions button")].every(
        (button) => {
          const b = button.getBoundingClientRect();
          return b.left >= box.left && b.right <= box.right;
        },
      ) && el.scrollWidth <= el.clientWidth
    );
  });
  expect(fits).toBe(true);
  await dialog
    .getByRole("button", { name: "Move", exact: true })
    .first()
    .click();
  await expect(
    dialog.getByLabel("Move workout date", { exact: true }),
  ).toBeVisible();
  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(accessibility.violations).toEqual([]);
});
