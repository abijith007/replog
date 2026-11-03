import { workoutControl } from "./app-navigation";
import { historyAction } from "./history-action";
import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { mkdir, readFile } from "node:fs/promises";
import sharp from "sharp";
import { initialState } from "../../src/lib/exercises";
import { makeDraft, localDate } from "../../src/lib/training";
import { normalizeUnits } from "../../src/lib/units";
import type { AppState } from "../../src/lib/model";
const origin = "http://127.0.0.1:3109";
async function remote(page: Page) {
  return (await (await page.request.get("/api/state")).json()) as {
    state: AppState;
    version: number;
    ownerId: string;
  };
}
async function saved(page: Page) {
  await expect(page.locator(".sync-status")).toContainText(
    "Synced",
  );
}
async function seed(page: Page) {
  expect(
    (
      await page.request.post("/api/auth/signup", {
        headers: { origin },
        data: {
          name: "Test Athlete",
          email: `life-${randomUUID()}@test.local`,
          password: "Lifestyle-browser-test-2026",
        },
      })
    ).ok(),
  ).toBe(true);
  const base = await remote(page),
    s = normalizeUnits(initialState());
  s.routines = s.routines.slice(0, 1);
  s.routines[0].name = "Push";
  s.routines[0].days = [new Date().getDay()];
  s.routines[0].exercises = s.routines[0].exercises.slice(0, 2);
  s.routines[0].variations = [
    {
      id: "push-b",
      name: "Push B",
      exercises: s.routines[0].exercises.slice(0, 1),
    },
  ];
  const d = makeDraft(s, s.routines[0].id);
  s.workouts = [
    {
      ...d,
      id: randomUUID(),
      name: "Push record",
      startedAt: "2026-01-02T18:00:00.000Z",
      completedAt: "2026-01-02T19:00:00.000Z",
      duration: 3600,
      notes: "Never share this private session note",
      exercises: d.exercises.map((e) => ({
        ...e,
        sets: e.sets.map((row) => ({
          ...row,
          done: true,
          weight: 60,
          reps: 8,
        })),
      })),
    },
  ];
  s.planning = {
    restDays: [],
    startsOn: localDate(),
    carryForward: true,
    exceptions: [],
  };
  s.draft = makeDraft(s, s.routines[0].id);
  expect(
    (
      await page.request.put("/api/state", {
        headers: { origin },
        data: { state: s, version: base.version },
      })
    ).ok(),
  ).toBe(true);
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Open settings", exact: true }),
  ).toBeVisible();
  await saved(page);
  return s;
}
async function navigate(page: Page, name: string) {
  await expect(
    page.getByRole("button", { name: "Open settings", exact: true }),
  ).toBeVisible();
  if (
    await page
      .getByRole("button", { name: "Open navigation", exact: true })
      .isVisible()
  )
    await page
      .getByRole("button", { name: "Open navigation", exact: true })
      .click();
  await page
    .locator(".sidebar nav")
    .getByRole("button", { name, exact: true })
    .click();
}
async function historyDetail(page: Page) {
  await navigate(page, "History");
  await page.locator(".history-item .workout-feed-open").first().click();
}
async function quality(page: Page, name: string) {
  await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
  expect(
    await page.locator("dialog[open]").evaluateAll((nodes) =>
      nodes.every((n) => {
        const r = n.getBoundingClientRect();
        return (
          r.left >= -1 &&
          r.right <= innerWidth + 1 &&
          r.top >= -1 &&
          r.bottom <= innerHeight + 1
        );
      }),
    ),
  ).toBe(true);
  expect(
    await page
      .locator("dialog[open] .modal-body")
      .evaluateAll((nodes) =>
        nodes.every((n) => n.scrollWidth <= n.clientWidth + 1),
      ),
  ).toBe(true);
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(
    result.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((n) => n.target),
    })),
  ).toEqual([]);
  await mkdir("artifacts/lifestyle-tools", { recursive: true });
  await page.screenshot({ path: `artifacts/lifestyle-tools/${name}.png` });
}
async function photoBuffer(color = "#d99366") {
  return sharp({
    create: { width: 120, height: 160, channels: 3, background: color },
  })
    .png()
    .toBuffer();
}

test("gym profiles switch filters and plate inventory while preserving the current workout", async ({
  page,
}) => {
  const before = await seed(page);
  await page
    .getByRole("button", { name: "Open settings", exact: true })
    .click();
  await page.getByRole("button", { name: "Add gym", exact: true }).click();
  await page.getByLabel("Gym name", { exact: true }).fill("Home");
  await page
    .getByRole("dialog")
    .getByRole("checkbox", { name: "Barbell", exact: true })
    .uncheck();
  await page.getByRole("button", { name: "Save gym", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Current gym", exact: true })
    .selectOption({ label: "Home" });
  await page
    .getByRole("button", { name: "Configure bar & plates", exact: true })
    .click();
  await page
    .getByRole("dialog", { name: "Plate calculator" })
    .getByRole("button", { name: "Configure bar & plates", exact: true })
    .click();
  await page.getByLabel("Bar weight", { exact: true }).fill("15");
  await page
    .getByRole("button", { name: "Save bar & plate inventory", exact: true })
    .click();
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await saved(page);
  let after = (await remote(page)).state;
  expect(after.settings.equipment).not.toContain("Barbell");
  expect(after.gyms?.[0].plateProfile.bar).toBe(15);
  expect(after.draft).toEqual(before.draft);
  await page.reload();
  await page.locator(".resume-banner").click();
  await expect(
    page.getByRole("combobox", { name: "Current gym", exact: true }),
  ).toHaveValue(after.gyms![0].id);
  await expect(page.locator("#movement-bench")).toBeVisible();
});

test("a reviewed program starts its lighter prescription without changing the base routine", async ({
  page,
}) => {
  const before = await seed(page);
  const base = await remote(page);
  base.state.draft = null;
  expect(
    (
      await page.request.put("/api/state", { headers: { origin }, data: base })
    ).ok(),
  ).toBe(true);
  await page.reload();
  await navigate(page, "Routines");
  await page
    .getByRole("button", { name: "Routine tools", exact: true })
    .click();
  await page.getByRole("button", { name: "Programs", exact: true }).click();
  await page
    .getByRole("button", { name: "Build a program", exact: true })
    .click();
  await page.getByLabel("Program name", { exact: true }).fill("Two-week block");
  await page.getByLabel("Program weeks", { exact: true }).fill("2");
  await page
    .locator(".program-weeks details")
    .first()
    .locator("summary")
    .click();
  await page.getByLabel("Week 1 label", { exact: true }).fill("Lighter start");
  await page.getByLabel("Week 1 load percent", { exact: true }).fill("70");
  await page.getByLabel("Week 1 sets percent", { exact: true }).fill("50");
  await page
    .getByRole("button", { name: "Save training block", exact: true })
    .click();
  await expect(page.locator(".program-list")).toContainText("Two-week block");
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await page
    .getByRole("button", { name: "Start routine", exact: true })
    .click();
  await expect(page.locator(".program-session-note")).toContainText("70%");
  await expect(
    page.getByLabel("Bench Press set 1 weight", { exact: true }),
  ).toHaveValue("43.75");
  await expect(page.locator("#movement-bench .set-row")).toHaveCount(2);
  await saved(page);
  const after = (await remote(page)).state;
  expect(after.routines).toEqual(before.routines);
  expect(after.draft?.programContext?.name).toBe("Two-week block");
  expect(after.draft?.plannedSessionId).toContain(before.routines[0].id);
});

test("workout corrections resume after reload and deletion can be undone immediately or later", async ({
  page,
}) => {
  const before = await seed(page);
  await historyDetail(page);
  await page.getByRole("button", { name: "Edit workout", exact: true }).click();
  await page.getByLabel("Bench Press set 1 weight", { exact: true }).fill("65");
  await page.getByLabel("Bench Press set 1 weight", { exact: true }).blur();
  await workoutControl(page, "Save & close");
  await saved(page);
  expect(
    (await remote(page)).state.workouts[0].exercises[0].sets[0].weight,
  ).toBe(60);
  await page.reload();
  await navigate(page, "History");
  await historyAction(page, "Resume workout edit");
  await expect(
    page.getByLabel("Bench Press set 1 weight", { exact: true }),
  ).toHaveValue("65");
  await page
    .getByRole("button", { name: "Save changes", exact: true })
    .first()
    .click();
  await saved(page);
  let after = (await remote(page)).state;
  expect(after.workouts[0].exercises[0].sets[0].weight).toBe(65);
  expect(after.workouts[0].id).toBe(before.workouts[0].id);
  expect(after.draft).toEqual(before.draft);
  await page.locator(".history-item .workout-feed-open").first().click();
  await page.getByLabel("More workout actions", { exact: true }).click();
  await page
    .getByRole("button", { name: "Delete workout", exact: true })
    .click();
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await page
    .getByRole("button", { name: "Undo deletion", exact: true })
    .click();
  await expect(page.locator(".history-item")).toHaveCount(1);
  await page.locator(".history-item .workout-feed-open").first().click();
  await page.getByLabel("More workout actions", { exact: true }).click();
  await page
    .getByRole("button", { name: "Delete workout", exact: true })
    .click();
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await saved(page);
  await page.reload();
  await navigate(page, "History");
  await historyAction(page, "Recently deleted (1)");
  await page.getByRole("button", { name: "Restore", exact: true }).click();
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await expect(page.locator(".history-item")).toHaveCount(1);
});

test("rest alerts are opt-in and a due timer produces one visible completion notice", async ({
  page,
}) => {
  await seed(page);
  await page
    .getByRole("button", { name: "Open settings", exact: true })
    .click();
  const settings = page.locator(".rest-alert-settings");
  await expect(
    settings.getByRole("checkbox", { name: /^Sound/ }),
  ).not.toBeChecked();
  await settings.getByRole("checkbox", { name: /^Sound/ }).check();
  await settings
    .getByRole("button", { name: "Test alert sound", exact: true })
    .click();
  await expect(settings.locator(".tool-status")).toContainText("played");
  await saved(page);
  const base = await remote(page);
  base.state.draft!.restEndsAt = Date.now() + 2000;
  expect(
    (
      await page.request.put("/api/state", { headers: { origin }, data: base })
    ).ok(),
  ).toBe(true);
  await page.reload();
  await expect(page.locator(".rest-complete-notice")).toContainText(
    "Rest complete",
  );
  await expect(page.locator(".rest-complete-notice")).toHaveCount(1);
  await page
    .getByRole("button", { name: "Dismiss rest alert", exact: true })
    .click();
  await expect(page.locator(".rest-complete-notice")).toHaveCount(0);
});

test("workout share cards export a full-size PNG with explicit privacy choices", async ({
  page,
}) => {
  await seed(page);
  await historyDetail(page);
  await page.getByLabel("More workout actions", { exact: true }).click();
  await page.getByRole("button", { name: "Share card", exact: true }).click();
  await expect(
    page.getByRole("checkbox", {
      name: "Actual weights / distance",
      exact: true,
    }),
  ).not.toBeChecked();
  await expect(
    page.getByRole("checkbox", { name: "Workout date", exact: true }),
  ).not.toBeChecked();
  await page
    .getByRole("combobox", { name: "Workout card style", exact: true })
    .selectOption("lift");
  await page
    .getByRole("checkbox", { name: "Actual weights / distance", exact: true })
    .check();
  await expect(
    page.getByRole("img", { name: /Workout share card preview/ }),
  ).toHaveAttribute("aria-label", /60 kg/);
  const download = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download image", exact: true })
    .click();
  const file = await download,
    metadata = await sharp(await readFile((await file.path())!)).metadata();
  expect(metadata).toMatchObject({ width: 1080, height: 1350, format: "png" });
  await mkdir("artifacts/lifestyle-tools", { recursive: true });
  await file.saveAs("artifacts/lifestyle-tools/share-card.png");
});

test("measurements use canonical centimetres and photos remain private across accounts", async ({
  page,
  browser,
}) => {
  await seed(page);
  await navigate(page, "Progress");
  await page
    .getByRole("button", { name: "Measurements & photos", exact: true })
    .click();
  await page
    .getByRole("group", { name: "Measurement length unit", exact: true })
    .getByRole("button", { name: "in", exact: true })
    .click();
  await page.getByLabel("Measurement value", { exact: true }).fill("30");
  await page
    .getByRole("button", { name: "Log measurement", exact: true })
    .click();
  await saved(page);
  expect((await remote(page)).state.bodyMetrics?.[0].value).toBeCloseTo(76.2);
  await page
    .getByRole("group", { name: "Measurement length unit", exact: true })
    .getByRole("button", { name: "cm", exact: true })
    .click();
  await expect(page.locator(".body-metric-list")).toContainText("76.2 cm");
  await page.getByRole("button", { name: "Photos", exact: true }).click();
  await page
    .getByLabel("Photo note", { exact: true })
    .fill("Private progress photo");
  await page.getByLabel("Progress photo file", { exact: true }).setInputFiles({
    name: "front.png",
    mimeType: "image/png",
    buffer: await photoBuffer(),
  });
  await expect(page.locator(".photo-grid article")).toHaveCount(1);
  await page
    .getByRole("combobox", { name: "Photo view", exact: true })
    .selectOption("Side");
  await page.getByLabel("Progress photo file", { exact: true }).setInputFiles({
    name: "side.png",
    mimeType: "image/png",
    buffer: await photoBuffer("#6e849a"),
  });
  await expect(page.locator(".photo-grid article")).toHaveCount(2);
  await page.locator(".photo-select").nth(0).click();
  await page.locator(".photo-select").nth(1).click();
  await expect(page.locator(".photo-comparison img")).toHaveCount(2);
  const photos = await (await page.request.get("/api/photos")).json(),
    id = photos.photos[0].id;
  const owner = await remote(page),
    read = await page.request.get(`/api/photos/${id}`);
  expect(read.status()).toBe(200);
  expect(read.headers()["cache-control"]).toContain("no-store");
  expect((await sharp(await read.body()).metadata()).exif).toBeUndefined();
  const other = await browser.newContext();
  expect((await other.request.get(`${origin}/api/photos/${id}`)).status()).toBe(
    401,
  );
  await other.request.post(`${origin}/api/auth/signup`, {
    headers: { origin },
    data: {
      name: "Other account",
      email: `other-${randomUUID()}@test.local`,
      password: "Photo-isolation-test-2026",
    },
  });
  expect((await other.request.get(`${origin}/api/photos/${id}`)).status()).toBe(
    404,
  );
  expect(
    (
      await other.request.delete(`${origin}/api/photos/${id}`, {
        headers: { origin },
      })
    ).status(),
  ).toBe(404);
  expect(
    (await (await other.request.get(`${origin}/api/photos`)).json()).photos,
  ).toEqual([]);
  expect(
    (
      await other.request.post(`${origin}/api/photos`, {
        headers: { origin },
        data: {
          ownerId: owner.ownerId,
          date: localDate(),
          view: "Front",
          note: "",
          image: (await photoBuffer()).toString("base64"),
        },
      })
    ).status(),
  ).toBe(401);
  await other.close();
  await page
    .locator(".photo-grid article")
    .first()
    .getByRole("button", { name: /Delete photo/ })
    .click();
  await page
    .getByRole("dialog", { name: "Delete this progress photo?" })
    .getByRole("button", { name: "Delete photo", exact: true })
    .click();
  await expect(page.locator(".photo-grid article")).toHaveCount(1);
});

for (const width of [320, 390, 768, 1440])
  test(`new lifestyle screens fit and remain accessible at ${width}px`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.setViewportSize({ width, height: width === 768 ? 1000 : 900 });
    await seed(page);
    await page
      .getByRole("button", { name: "Open settings", exact: true })
      .click();
    await quality(page, `${width}-settings`);
    await page.getByRole("button", { name: "Add gym", exact: true }).click();
    await quality(page, `${width}-gym`);
    await page
      .getByRole("button", { name: "Close dialog", exact: true })
      .click();
    await navigate(page, "Routines");
    await page
      .getByRole("button", { name: "Routine tools", exact: true })
      .click();
    await page.getByRole("button", { name: "Programs", exact: true }).click();
    await page
      .getByRole("button", { name: "Build a program", exact: true })
      .click();
    await page
      .locator(".program-weeks details")
      .last()
      .locator("summary")
      .click();
    await quality(page, `${width}-program`);
    await page
      .getByRole("button", { name: "Close dialog", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Close dialog", exact: true })
      .click();
    await historyDetail(page);
    await page.getByLabel("More workout actions", { exact: true }).click();
    await page.getByRole("button", { name: "Share card", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Download image", exact: true }),
    ).toBeEnabled();
    await quality(page, `${width}-share`);
    await page
      .getByRole("button", { name: "Close dialog", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Edit workout", exact: true })
      .click();
    await quality(page, `${width}-edit`);
    await workoutControl(page, "Save & close");
    await navigate(page, "Progress");
    await page
      .getByRole("button", { name: "Measurements & photos", exact: true })
      .click();
    await quality(page, `${width}-measurements`);
    await page.getByRole("button", { name: "Photos", exact: true }).click();
    await quality(page, `${width}-photos`);
    expect(errors).toEqual([]);
  });
