import { visitSection } from "./app-navigation";
import { test, expect, type Page, type BrowserContext } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { initialState } from "../../src/lib/exercises";
import { localDate, makeDraft } from "../../src/lib/training";
import { normalizeUnits } from "../../src/lib/units";
import type { AppState } from "../../src/lib/model";
const origin = "http://127.0.0.1:3109";
test.use({
  browserName: process.env.MOBILE_ENGINE === "webkit" ? "webkit" : "chromium",
});
async function remote(page: Page) {
  return (await (await page.request.get("/api/state")).json()) as {
    state: AppState;
    version: number;
    ownerId: string;
  };
}
async function seed(page: Page, empty = false) {
  const auth = await page.request.post("/api/auth/signup", {
    headers: { origin },
    data: {
      name: "Gym Athlete",
      email: `gym-${randomUUID()}@replog.test`,
      password: "RepLog-browser-test-2026",
    },
  });
  expect(auth.ok()).toBe(true);
  const base = await remote(page),
    s = normalizeUnits(initialState());
  s.settings.autoLogSets = true;
  s.routines = s.routines.slice(0, 1);
  s.routines[0].name = "Push";
  s.routines[0].description = "Private routine description";
  s.routines[0].exercises = empty ? [] : s.routines[0].exercises.slice(0, 2);
  s.planning = {
    restDays: [1, 4],
    startsOn: localDate(),
    carryForward: true,
    exceptions: [],
  };
  s.draft = makeDraft(s, "upper-a");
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
async function saved(page: Page) {
  await expect(page.locator(".sync-status")).toContainText("Synced");
}
async function localSaved(page: Page) {
  await expect(page.locator(".sync-status")).toContainText("Saved on device");
}
async function entry(
  page: Page,
  name: string,
  weight: string,
  reps: string,
  set = 1,
) {
  await page
    .getByLabel(`${name} set ${set} weight`, { exact: true })
    .fill(weight);
  await page.getByLabel(`${name} set ${set} weight`, { exact: true }).blur();
  await page.getByLabel(`${name} set ${set} reps`, { exact: true }).fill(reps);
  await page.getByLabel(`${name} set ${set} reps`, { exact: true }).blur();
}
async function readyOffline(page: Page) {
  await page
    .getByRole("button", { name: "Open settings", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "Ready for offline workouts",
      exact: true,
    }),
  ).toBeVisible({ timeout: 30000 });
  await expect
    .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller))
    .toBe(true);
  await page.locator(".resume-banner").click();
}
async function noOverflow(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
}

test("empty routine suggestions are compact; entered sets log automatically and X removes an exercise", async ({
  page,
}) => {
  const before = await seed(page, true);
  await page.locator(".resume-banner").click();
  const tray = page.locator(".session-suggestions");
  await expect(tray.locator(".suggestions-toggle")).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  await tray.locator(".suggestions-toggle").click();
  await expect(tray.locator("article")).toHaveCount(4);
  await tray
    .getByRole("button", { name: "Add suggested Bench Press", exact: true })
    .click();
  const check = page.locator("#movement-bench .set-row").first();
  await expect(check).not.toHaveClass(/complete/);
  await page
    .getByLabel("Bench Press set 1 weight", { exact: true })
    .fill("42.5");
  await page.getByLabel("Bench Press set 1 weight", { exact: true }).blur();
  await expect(check).not.toHaveClass(/complete/);
  await page.getByLabel("Bench Press set 1 reps", { exact: true }).fill("10");
  await page.getByLabel("Bench Press set 1 reps", { exact: true }).blur();
  await expect(check).toHaveClass(/complete/);
  await expect(page.getByLabel(/RPE/)).toHaveCount(0);
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
  await page
    .getByRole("button", { name: "Remove Bench Press", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Remove exercise and sets", exact: true })
    .click();
  await saved(page);
  const after = (await remote(page)).state;
  expect(after.draft?.exercises).toEqual([]);
  expect(after.routines).toEqual(before.routines);
  await expect(
    tray.getByRole("button", {
      name: "Add suggested Bench Press",
      exact: true,
    }),
  ).toHaveCount(0);
});

test("supersets stay linked without starting rest timers", async ({ page }) => {
  await seed(page);
  await page.locator(".resume-banner").click();
  await page
    .getByRole("button", { name: "Superset with…", exact: true })
    .first()
    .click();
  await page
    .getByRole("combobox", { name: "Superset partner", exact: true })
    .selectOption("row");
  await page
    .getByRole("button", { name: "Save superset", exact: true })
    .click();
  await expect(page.locator(".superset-badge")).toHaveCount(2);
  await entry(page, "Bench Press", "60", "8");
  await saved(page);
  expect((await remote(page)).state.draft?.restEndsAt ?? 0).toBe(0);
  await entry(page, "Barbell Row", "40", "10");
  await saved(page);
  expect((await remote(page)).state.draft?.restEndsAt).toBe(0);
  await page.reload();
  await page.locator(".resume-banner").click();
  await expect(page.locator(".superset-badge")).toHaveCount(2);
  await noOverflow(page);
});

for (const width of [320, 1440])
  test(`suggestion tray and equipment controls fit at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await seed(page, true);
    await page.locator(".resume-banner").click();
    await page.locator(".session-suggestions > .suggestions-toggle").click();
    const cards = page.locator(".suggestion-list article");
    await expect(cards).toHaveCount(4);
    expect(
      await cards.first().evaluate((e) => ({
        display: getComputedStyle(e).display,
        height: e.getBoundingClientRect().height,
      })),
    ).toMatchObject({ display: "grid" });
    expect(
      await cards.first().evaluate((e) => e.getBoundingClientRect().height),
    ).toBeLessThan(180);
    await noOverflow(page);
    await page
      .locator(".session-suggestions")
      .screenshot({ path: `artifacts/enhancements/${width}-suggestions.png` });
    await page
      .getByRole("button", { name: "Choose gym equipment", exact: true })
      .click();
    await expect(
      page.getByRole("dialog", { name: "Your gym equipment" }),
    ).toBeVisible();
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    await page.getByRole("button", { name: "Done", exact: true }).click();
    await noOverflow(page);
  });

test("routine sharing exports only the plan and imports a fresh unscheduled copy", async ({
  page,
}) => {
  const before = await seed(page);
  await page
    .getByRole("button", { name: "Open navigation", exact: true })
    .click();
  await page
    .locator(".sidebar nav")
    .getByRole("button", { name: "Routines", exact: true })
    .click();
  await page.locator(".routine-options > summary").first().click();
  await page.getByRole("button", { name: "Share Push", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "Share this routine" }),
  ).toBeVisible();
  const event = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download routine", exact: true })
    .click();
  const download = await event;
  const text = await readFile((await download.path())!, "utf8"),
    data = JSON.parse(text);
  expect(data.format).toBe("replog-routine");
  expect(text).not.toContain("Private routine description");
  expect(data.workouts).toBeUndefined();
  expect(data.days).toBeUndefined();
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await page.getByLabel("Routine file", { exact: true }).setInputFiles({
    name: "push.replog.json",
    mimeType: "application/json",
    buffer: Buffer.from(text),
  });
  await page
    .getByLabel("Imported routine name", { exact: true })
    .fill("Push from a friend");
  await page
    .getByRole("button", { name: "Add to my routines", exact: true })
    .click();
  await saved(page);
  const after = (await remote(page)).state;
  expect(after.routines).toHaveLength(before.routines.length + 1);
  expect(after.routines.at(-1)).toMatchObject({
    name: "Push from a friend",
    days: [],
  });
  expect(after.draft).toEqual(before.draft);
  expect(after.planning).toEqual(before.planning);
  await noOverflow(page);
});

test("offline draft survives a real offline reload, can finish, and syncs on reconnect", async ({
  page,
  context,
}) => {
  await seed(page);
  await readyOffline(page);
  await context.setOffline(true);
  await entry(page, "Bench Press", "57.5", "9");
  await localSaved(page);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator(".resume-banner")).toBeVisible();
  await page.locator(".resume-banner").click();
  await expect(
    page.getByLabel("Bench Press set 1 weight", { exact: true }),
  ).toHaveValue("57.5");
  await expect(page.locator("#movement-bench .set-row").first()).toHaveClass(
    /complete/,
  );
  await page
    .getByRole("button", { name: "Finish workout", exact: true })
    .click();
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await localSaved(page);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("button", { name: "Open settings", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".resume-banner")).toHaveCount(0);
  await context.setOffline(false);
  await saved(page);
  const after = (await remote(page)).state;
  expect(after.draft).toBeNull();
  expect(after.workouts).toHaveLength(1);
  expect(after.workouts[0].exercises[0].sets[0]).toMatchObject({
    weight: 57.5,
    reps: 9,
    done: true,
  });
  const cached = await page.evaluate(async () => {
    const names = await caches.keys(),
      urls = [] as string[];
    for (const name of names)
      for (const request of await (await caches.open(name)).keys())
        urls.push(request.url);
    return urls;
  });
  expect(cached.some((url) => new URL(url).pathname.startsWith("/api/"))).toBe(
    false,
  );
});

test("saved workouts remain available when the session cookie is missing on launch", async ({
  page,
  context,
}) => {
  await seed(page);
  await readyOffline(page);
  await entry(page, "Bench Press", "62.5", "7");
  await saved(page);
  await context.clearCookies();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Sign in to sync", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByLabel("Email or username", { exact: true }),
  ).toHaveCount(0);
  await page.locator(".resume-banner").click();
  await expect(
    page.getByLabel("Bench Press set 1 weight", { exact: true }),
  ).toHaveValue("62.5");
  await entry(page, "Bench Press", "65", "8");
  await expect(
    page.getByRole("button", { name: "Sign in to sync", exact: true }),
  ).toBeVisible();
  const local = await page.evaluate(
    async () =>
      new Promise<any[]>((resolve, reject) => {
        const request = indexedDB.open("replog-device");
        request.onsuccess = () => {
          const db = request.result;
          const rows = db
            .transaction("snapshots")
            .objectStore("snapshots")
            .getAll();
          rows.onsuccess = () => {
            resolve(rows.result);
            db.close();
          };
          rows.onerror = () => reject(rows.error);
        };
        request.onerror = () => reject(request.error);
      }),
  );
  await expect
    .poll(async () =>
      page.evaluate(
        async () =>
          new Promise<number>((resolve) => {
            const request = indexedDB.open("replog-device");
            request.onsuccess = () => {
              const db = request.result;
              const rows = db
                .transaction("snapshots")
                .objectStore("snapshots")
                .getAll();
              rows.onsuccess = () => {
                resolve(
                  rows.result.find((r: any) => r.pending)?.state.draft
                    ?.exercises[0].sets[0].weight ?? 0,
                );
                db.close();
              };
            };
          }),
      ),
    )
    .toBe(65);
  expect(local.length).toBeGreaterThan(0);
});

test("expired sign-in preserves offline entries and syncs them after signing in again", async ({
  page,
  context,
}) => {
  await seed(page);
  const session = await (await page.request.get("/api/auth/session")).json();
  await readyOffline(page);
  await context.setOffline(true);
  await entry(page, "Bench Press", "62.5", "7");
  await localSaved(page);
  await context.clearCookies();
  await context.setOffline(false);
  await expect(
    page.getByRole("button", { name: "Sign in to sync", exact: true }),
  ).toBeVisible();
  // Further offline edits must keep the reauthentication action available.
  await context.setOffline(true);
  await entry(page, "Bench Press", "65", "6");
  await expect(
    page.getByRole("button", { name: "Sign in to sync", exact: true }),
  ).toBeVisible();
  await context.setOffline(false);
  await page
    .getByRole("button", { name: "Sign in to sync", exact: true })
    .click();
  // Signups are enabled only on this disposable test server.
  if (await page.getByLabel("Your name", { exact: true }).isVisible())
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page
    .getByLabel("Email or username", { exact: true })
    .fill(session.user.email);
  await page
    .getByLabel("Password", { exact: true })
    .fill("RepLog-browser-test-2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await saved(page);
  const after = (await remote(page)).state;
  expect(after.draft!.exercises[0].sets[0]).toMatchObject({
    weight: 65,
    reps: 6,
    done: true,
  });
});

test("server outage keeps phone edits durable and retries without a network-online event", async ({
  page,
  context,
}) => {
  test.setTimeout(90000);
  await seed(page);
  await readyOffline(page);
  const credentials = await context.storageState();
  await context.route("**/api/**", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ error: "Server is sleeping" }),
    }),
  );
  expect(await page.evaluate(() => navigator.onLine)).toBe(true);
  await entry(page, "Bench Press", "55", "10");
  await localSaved(page);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator(".resume-banner")).toBeVisible();
  await page.locator(".resume-banner").click();
  await expect(
    page.getByLabel("Bench Press set 1 weight", { exact: true }),
  ).toHaveValue("55");
  const other = await page
    .context()
    .browser()!
    .newContext({ storageState: credentials });
  const server = await (await other.request.get(origin + "/api/state")).json();
  server.state.settings.dailyStepGoal = 8500;
  server.state.routines[0].description = "Edited while phone was offline";
  expect(
    (
      await other.request.put(origin + "/api/state", {
        headers: { origin },
        data: { state: server.state, version: server.version },
      })
    ).ok(),
  ).toBe(true);
  await context.unroute("**/api/**");
  // No reload, focus, sync button, or online event: the foreground retry must recover.
  await expect(page.locator(".sync-status")).toContainText("Synced", {
    timeout: 40000,
  });
  await expect(
    page.getByRole("dialog", { name: "Choose which changes to keep" }),
  ).toHaveCount(0);
  const after = (await remote(page)).state;
  expect(after.draft!.exercises[0].sets[0]).toMatchObject({
    weight: 55,
    reps: 10,
    done: true,
  });
  expect(after.settings.dailyStepGoal).toBe(8500);
  expect(after.routines[0].description).toBe("Edited while phone was offline");
  await other.close();
});

test("separate offline and server workout additions merge automatically after a cold reload", async ({
  page,
  context,
  browser,
}) => {
  await seed(page);
  await readyOffline(page);
  const credentials = await context.storageState();
  await context.setOffline(true);
  await entry(page, "Bench Press", "57.5", "9");
  await page
    .getByRole("button", { name: "Finish workout", exact: true })
    .click();
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await localSaved(page);
  const other = await browser.newContext({ storageState: credentials });
  const server = await (await other.request.get(origin + "/api/state")).json();
  server.state.workouts.push({
    id: randomUUID(),
    name: "Separate server session",
    routineId: null,
    startedAt: new Date(Date.now() - 7200000).toISOString(),
    completedAt: new Date(Date.now() - 3600000).toISOString(),
    duration: 3600,
    notes: "",
    exercises: [
      {
        exerciseId: "bench",
        notes: "",
        sets: [
          {
            id: randomUUID(),
            weight: 60,
            reps: 8,
            rpe: null,
            kind: "normal",
            done: true,
          },
        ],
      },
    ],
  });
  expect(
    (
      await other.request.put(origin + "/api/state", {
        headers: { origin },
        data: { state: server.state, version: server.version },
      })
    ).ok(),
  ).toBe(true);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator(".resume-banner")).toHaveCount(0);
  await context.setOffline(false);
  await expect(page.locator(".sync-status")).toContainText("Synced", {
    timeout: 30000,
  });
  const after = (await remote(page)).state;
  expect(after.workouts).toHaveLength(2);
  expect(after.draft).toBeNull();
  expect(after.workouts.some((w) => w.name === "Separate server session")).toBe(
    true,
  );
  await expect(
    page.getByRole("dialog", { name: "Choose which changes to keep" }),
  ).toHaveCount(0);
  await other.close();
});

for (const choice of ["device", "server"] as const)
  test(`offline conflicts require an explicit ${choice} choice without overwriting newer server data`, async ({
    page,
    context,
    browser,
  }) => {
    await seed(page);
    await readyOffline(page);
    const credentials = await context.storageState();
    await context.setOffline(true);
    await entry(page, "Bench Press", "52.5", "9");
    await localSaved(page);
    const other = await browser.newContext({ storageState: credentials });
    const remote = await (
      await other.request.get(origin + "/api/state")
    ).json();
    remote.state.settings.weeklyGoal = 2;
    Object.assign(remote.state.draft.exercises[0].sets[0], {
      weight: 70,
      reps: 10,
      done: true,
      entered: { weight: true, reps: true },
    });
    remote.state.workouts.push({
      id: randomUUID(),
      name: "Separate server workout",
      routineId: null,
      startedAt: new Date(Date.now() - 3600000).toISOString(),
      completedAt: new Date(Date.now() - 1800000).toISOString(),
      duration: 1800,
      notes: "",
      exercises: [
        {
          exerciseId: "bench",
          notes: "",
          sets: [
            {
              id: randomUUID(),
              weight: 50,
              reps: 8,
              rpe: null,
              kind: "normal",
              done: true,
            },
          ],
        },
      ],
    });
    expect(
      (
        await other.request.put(origin + "/api/state", {
          headers: { origin },
          data: { state: remote.state, version: remote.version },
        })
      ).ok(),
    ).toBe(true);
    await context.setOffline(false);
    await expect(
      page.getByRole("dialog", { name: "Choose which changes to keep" }),
    ).toBeVisible();
    await noOverflow(page);
    await expect(page.locator(".sync-conflict-changes")).toContainText("52.5");
    await expect(page.locator(".sync-conflict-changes")).toContainText("70");
    expect(
      (await (await other.request.get(origin + "/api/state")).json()).state
        .settings.weeklyGoal,
    ).toBe(2);
    await page
      .getByRole("button", {
        name: choice === "device" ? "Use device edits" : "Use server edits",
        exact: true,
      })
      .click();
    await saved(page);
    const after = (
      await (await other.request.get(origin + "/api/state")).json()
    ).state;
    expect(after.settings.weeklyGoal).toBe(2);
    expect(after.workouts).toHaveLength(1);
    expect(after.draft.exercises[0].sets[0].weight).toBe(
      choice === "device" ? 52.5 : 70,
    );
    await other.close();
  });

test("cardio logs time and distance in both live and manual modes without strength records", async ({
  page,
}) => {
  const before = await seed(page, true);
  await page.locator(".resume-banner").click();
  await page
    .getByRole("button", { name: "Choose an exercise", exact: true })
    .click();
  await page.getByLabel("Search exercises", { exact: true }).fill("Treadmill");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^Treadmill/ })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Add 1 exercise", exact: true })
    .click();
  await expect(
    page.getByLabel("Treadmill interval 1 minutes", { exact: true }),
  ).toHaveValue("");
  await expect(page.locator("#movement-treadmill")).not.toContainText("RPE");
  await expect(
    page.locator("#movement-treadmill .cardio-entry-fields label"),
  ).toHaveCount(2);
  await page
    .getByLabel("Treadmill interval 1 minutes", { exact: true })
    .fill("25");
  await page
    .getByLabel("Treadmill interval 1 distance", { exact: true })
    .fill("3");
  await page
    .getByRole("group", { name: "Treadmill distance unit", exact: true })
    .getByRole("button", { name: "mi", exact: true })
    .click();
  await expect(
    page.getByLabel("Treadmill interval 1 distance", { exact: true }),
  ).toHaveValue("1.86");
  await expect(
    page.locator("#movement-treadmill .cardio-interval").first(),
  ).toHaveClass(/complete/);
  await page
    .getByRole("button", { name: "Finish workout", exact: true })
    .click();
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await saved(page);
  let after = (await remote(page)).state;
  expect(after.workouts[0].exercises[0]).toMatchObject({
    tracking: "cardio",
    sets: [{ duration: 1500, distance: 3, weight: 0, reps: 0, done: true }],
  });
  expect(after.routines).toEqual(before.routines);
  await visitSection(page, "History");
  await page
    .getByRole("button", { name: /^Log (?:completed )?workout$/ })
    .click();
  await page
    .getByRole("button", { name: "Choose an exercise", exact: true })
    .click();
  await page
    .getByLabel("Search exercises", { exact: true })
    .fill("Outdoor Run");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^Outdoor Run/ })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Add 1 exercise", exact: true })
    .click();
  await page
    .getByLabel("Outdoor Run interval 1 minutes", { exact: true })
    .fill("20");
  await page
    .getByRole("button", { name: "Save workout", exact: true })
    .first()
    .click();
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await saved(page);
  after = (await remote(page)).state;
  expect(after.workouts).toHaveLength(2);
  expect(after.workouts[1].exercises[0].sets[0].duration).toBe(1200);
  await visitSection(page, "Progress");
  await page.locator(".exercise-progress-details > summary").click();
  await page
    .getByRole("combobox", { name: "Choose lift for progress", exact: true })
    .selectOption("treadmill");
  await expect(
    page.getByRole("heading", { name: "Cardio, over time", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".pr-table")).toHaveCount(0);
  await noOverflow(page);
});

test("offline tabs retain separate recovery copies and online sign-out clears them across tabs", async ({
  page,
  context,
}) => {
  await seed(page);
  await readyOffline(page);
  const other = await context.newPage();
  await other.goto("/");
  await expect(other.locator(".resume-banner")).toBeVisible();
  await saved(other);
  await other.locator(".resume-banner").click();
  await context.setOffline(true);
  await entry(page, "Bench Press", "50", "9");
  await localSaved(page);
  await entry(other, "Bench Press", "45", "10");
  await localSaved(other);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator(".resume-banner").click();
  await expect(
    page.getByLabel("Bench Press set 1 weight", { exact: true }),
  ).toHaveValue("50");
  await other.reload({ waitUntil: "domcontentloaded" });
  await other.locator(".resume-banner").click();
  await expect(
    other.getByLabel("Bench Press set 1 weight", { exact: true }),
  ).toHaveValue("45");
  await context.setOffline(false);
  await expect
    .poll(
      async () =>
        (await page
          .getByRole("dialog", { name: "Choose which changes to keep" })
          .count()) +
        (await other
          .getByRole("dialog", { name: "Choose which changes to keep" })
          .count()),
    )
    .toBe(1);
  const conflictPage = (await page
    .getByRole("dialog", { name: "Choose which changes to keep" })
    .count())
    ? page
    : other;
  await conflictPage
    .getByRole("button", { name: "Use server edits", exact: true })
    .click();
  await saved(page);
  await saved(other);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<number>((resolve, reject) => {
            const r = indexedDB.open("replog-device");
            r.onsuccess = () => {
              const db = r.result,
                req = db
                  .transaction("snapshots")
                  .objectStore("snapshots")
                  .getAll();
              req.onsuccess = () => {
                resolve(
                  req.result.filter((x: { pending: boolean }) => x.pending)
                    .length,
                );
                db.close();
              };
            };
            r.onerror = () => reject(r.error);
          }),
      ),
    )
    .toBe(0);
  await page
    .getByRole("button", { name: "Open navigation", exact: true })
    .click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(
    page.getByLabel("Email or username", { exact: true }),
  ).toBeVisible();
  await expect(
    other.getByLabel("Email or username", { exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          const r = indexedDB.open("replog-device");
          r.onsuccess = () => {
            const db = r.result,
              req = db
                .transaction("snapshots")
                .objectStore("snapshots")
                .count();
            req.onsuccess = () => {
              resolve(req.result);
              db.close();
            };
          };
        }),
    ),
  ).toBe(0);
});
