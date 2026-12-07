import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import { initialState } from "../../src/lib/exercises";
import { makeDraft } from "../../src/lib/training";
import { sessionId } from "../../src/lib/planning";
test.use({
  reducedMotion: "reduce",
  browserName: process.env.MOBILE_ENGINE === "webkit" ? "webkit" : "chromium",
});
const headers = { origin: "http://127.0.0.1:3109" };
async function setup(page: Page) {
  await page.clock.setFixedTime(new Date("2026-10-24T12:00:00-06:00"));
  await page.request.post("/api/auth/signup", {
    headers,
    data: {
      name: "Calendar Athlete",
      email: `cal-actions-${randomUUID()}@replog.test`,
      password: "Calendar-actions-test-2026",
    },
  });
  const remote = await (await page.request.get("/api/state")).json(),
    s = initialState();
  s.routines[0].name = "Push";
  s.routines[0].days = [0];
  s.routines[1].name = "Pull";
  s.routines[1].days = [2];
  s.routines[2].days = [3];
  s.routines[3].name = "Lower";
  s.routines[3].days = [6];
  s.planning = {
    restDays: [1, 4],
    carryForward: false,
    startsOn: "2026-10-25",
    exceptions: [
      {
        id: sessionId("lower-a", "2026-10-21"),
        routineId: "lower-a",
        originalDate: "2026-10-21",
        date: null,
        explicit: false,
        previousDate: "2026-10-24",
        previousExplicit: false,
      },
      {
        id: sessionId("lower-b", "2026-10-24"),
        routineId: "lower-b",
        originalDate: "2026-10-24",
        date: null,
        explicit: false,
        previousDate: "2026-10-25",
        previousExplicit: false,
      },
    ],
  };
  const draft = makeDraft(s, "lower-b");
  s.workouts = [
    {
      id: randomUUID(),
      name: "Lower",
      routineId: null,
      entryMode: "manual",
      startedAt: "2026-10-24T16:00:00.000Z",
      completedAt: "2026-10-24T16:45:00.000Z",
      duration: 2700,
      notes: "Keep my logged workout",
      exercises: [
        {
          ...draft.exercises[0],
          sets: draft.exercises[0].sets.map((r) => ({
            ...r,
            weight: 30,
            reps: 8,
            done: true,
          })),
        },
      ],
    },
  ];
  expect(
    (
      await page.request.put("/api/state", {
        headers,
        data: { state: s, version: remote.version },
      })
    ).ok(),
  ).toBe(true);
  await page.goto("/");
  await page.locator('.training-calendar [aria-current="date"]').click();
  return s;
}
const saved = async (page: Page) => {
  await expect(page.locator(".sync-status")).toContainText(
    "Synced",
  );
  return (await (await page.request.get("/api/state")).json()).state;
};
test("Home weekly calendar keeps the week controls and all seven days separate", async ({ page }) => {
  await setup(page);
  await page.getByRole("dialog").getByRole("button", { name: "Close dialog" }).click();
  const calendar = page.locator(".home-week-overview .training-calendar");
  const days = calendar.locator(".week-grid > button");
  const controls = calendar.locator(".calendar-controls");
  const legend = calendar.locator(".home-week-key");
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(days).toHaveCount(7);
    await expect(days.first()).toContainText("Sun");
    await expect(days.last()).toContainText("Sat");
    await expect.poll(async () => calendar.evaluate((element) => {
      const card = element.getBoundingClientRect();
      const header = element.querySelector(".calendar-controls")!.getBoundingClientRect();
      const footer = element.querySelector(".home-week-key")!.getBoundingClientRect();
      const boxes = [...element.querySelectorAll(".week-grid > button")].map(
        (button) => button.getBoundingClientRect(),
      );
      return boxes.every((day, index) =>
        day.width >= 30 &&
        day.left >= card.left &&
        day.right <= card.right &&
        day.top >= header.bottom - 1 &&
        day.bottom <= footer.top + 1 &&
        (index === 0 || day.left >= boxes[index - 1].right - 1),
      );
    })).toBe(true);
    await expect(controls).toBeVisible();
    await expect(legend).toBeVisible();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await controls.getByRole("button", { name: "Next training week" }).click();
  await expect(calendar.getByRole("heading")).toHaveText("Next week");
  await controls.getByRole("button", { name: "Today", exact: true }).click();
  await expect(calendar.getByRole("heading")).toHaveText("This week");
  await calendar.locator('button[aria-current="date"]').click();
  await expect(page.getByRole("dialog")).toContainText("Lower");
});

test("calendar skips appear only on their effective date and removal persists with exact undo", async ({
  page,
}) => {
  const before = await setup(page),
    dialog = page.getByRole("dialog");
  await expect(dialog.locator(".day-session")).toHaveCount(1);
  await expect(dialog.locator(".planned-session")).toHaveCount(0);
  const inactive = dialog.locator(".day-inactive-sessions");
  await expect(inactive).not.toHaveAttribute("open", "");
  await inactive.locator("summary").click();
  await expect(inactive.locator(".inactive-session-row")).toHaveCount(1);
  await expect(inactive).toContainText("Pull");
  await expect(inactive).not.toContainText("Lower");
  await inactive
    .getByRole("button", { name: "Remove Pull from calendar", exact: true })
    .click();
  let after = await saved(page);
  expect(
    after.planning.exceptions.find((x: any) => x.routineId === "lower-a")
      .removed,
  ).toBe(true);
  await dialog.getByRole("button", { name: "Undo", exact: true }).click();
  after = await saved(page);
  expect(
    after.planning.exceptions.find((x: any) => x.routineId === "lower-a"),
  ).toEqual(before.planning!.exceptions[0]);
  await inactive
    .getByRole("button", { name: "Remove Pull from calendar", exact: true })
    .click();
  await saved(page);
  await page.reload();
  await page.locator('.training-calendar [aria-current="date"]').click();
  await page
    .getByRole("dialog")
    .locator(".day-inactive-sessions > summary")
    .click();
  await expect(
    page.getByRole("dialog").locator(".inactive-session-row"),
  ).toContainText("Removed from calendar");
  const current = await saved(page);
  expect(current.workouts).toEqual(before.workouts);
  expect(current.routines).toEqual(before.routines);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await expect(
    page
      .locator(".week-grid .week-day")
      .filter({ hasText: "Wed" })
      .locator("strong"),
  ).toHaveText(before.routines[2].name);
});
test("replacing this date with Push preserves logged Lower, keeps other dates intact and fits phones", async ({
  page,
}) => {
  const before = await setup(page),
    dialog = page.getByRole("dialog");
  await dialog
    .getByLabel("Plan routine for this day", { exact: true })
    .selectOption("upper-a");
  await dialog
    .getByRole("button", { name: "Replace plan", exact: true })
    .click();
  const after = await saved(page);
  await expect(dialog.locator(".planned-session")).toHaveCount(1);
  await expect(dialog.locator(".planned-session")).toContainText("Push");
  await expect(dialog.locator(".day-session")).toContainText("Lower");
  expect(
    after.planning.exceptions.find((x: any) => x.routineId === "lower-a")
      .removed,
  ).toBe(true);
  expect(
    after.planning.exceptions.find((x: any) => x.routineId === "lower-b"),
  ).toEqual(before.planning!.exceptions[1]);
  expect(after.workouts).toEqual(before.workouts);
  expect(after.routines).toEqual(before.routines);
  await mkdir("artifacts/calendar-actions", { recursive: true });
  for (const theme of ["light", "dark"])
    for (const width of [320, 390, 768, 1440]) {
      await page.evaluate(
        (t) => (document.documentElement.dataset.theme = t),
        theme,
      );
      await page.setViewportSize({ width, height: 900 });
      expect(
        await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true);
      expect(
        (
          await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
            .analyze()
        ).violations,
      ).toEqual([]);
      await dialog.screenshot({
        path: `artifacts/calendar-actions/${process.env.MOBILE_ENGINE ?? "chromium"}-${width}-${theme}.png`,
      });
    }
  await dialog
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await expect(
    page.locator('.training-calendar [aria-current="date"]'),
  ).toContainText("Push planned");
});
