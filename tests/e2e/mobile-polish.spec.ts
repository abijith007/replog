import { visitSection, workoutControl } from "./app-navigation";
import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { initialState } from "../../src/lib/exercises";
import { demoState, makeDraft, localDate } from "../../src/lib/training";
import { normalizeUnits } from "../../src/lib/units";
import { createManualDraft } from "../../src/lib/manual-workouts";
const engine = process.env.MOBILE_ENGINE === "webkit" ? "webkit" : "chromium";
test.use({ browserName: engine, hasTouch: true, reducedMotion: "reduce" });
async function seed(page: Page, origin: string) {
  await page.request.post("/api/auth/signup", {
    headers: { origin },
    data: {
      name: "Mobile Athlete",
      email: `mobile-${randomUUID()}@replog.test`,
      password: "Mobile-layout-test-2026",
    },
  });
  const remote = await (await page.request.get("/api/state")).json();
  let state = normalizeUnits(initialState());
  const templates = structuredClone(state.routines);
  state.routines = ["Push", "Pull", "Legs", "Upper", "Lower"].map(
    (name, i) => ({
      ...structuredClone(templates[i % templates.length]),
      id: `mobile-${i}`,
      name,
      days: [[2], [3], [5], [6], [0]][i],
      exercises: templates[i % templates.length].exercises.slice(0, 3),
    }),
  );
  state = demoState(state);
  state.workouts = state.workouts.map((workout, index) =>
    index < 3
      ? {
          ...workout,
          sample: false,
          startedAt: new Date(
            Date.now() - (index * 2 + 1) * 86400000,
          ).toISOString(),
          completedAt: new Date(
            Date.now() - (index * 2 + 1) * 86400000 + 3600000,
          ).toISOString(),
        }
      : workout,
  );
  state.dailySteps = Array.from({ length: 7 }, (_, index) => ({
    date: localDate(new Date(Date.now() - (6 - index) * 86400000)),
    steps: [8100, 12500, 0, 11000, 9000, 16000, 7200][index],
  }));
  state.settings.dailyStepGoal = 10000;
  state.settings.autoLogSets = true;
  state.planning = {
    restDays: [1, 4],
    carryForward: true,
    startsOn: localDate(),
    exceptions: [],
  };
  state.draft = makeDraft(state, state.routines[0].id);
  state.manualDraft = createManualDraft(state, {
    routineId: state.routines[0].id,
  });
  expect(
    (
      await page.request.put("/api/state", {
        headers: { origin },
        data: { state, version: remote.version },
      })
    ).ok(),
  ).toBe(true);
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Open settings", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".sync-status")).toContainText(
    "Synced",
  );
}
async function nav(page: Page, name: string) {
  await visitSection(page, name);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
}
test.describe(engine, () => {
  for (const theme of ["light", "dark"] as const)
    for (const [width, height] of [
      [320, 700],
      [390, 844],
      [430, 932],
      [667, 375],
      [844, 390],
      [768, 1024],
      [1440, 1000],
    ]) {
      test(`${theme} ${width}×${height}: mobile pages, dialogs and workout controls`, async ({
        page,
        baseURL,
      }) => {
        await page.setViewportSize({ width, height });
        const errors: string[] = [];
        page.on("pageerror", (e) => errors.push(e.message));
        await page.emulateMedia({
          colorScheme: theme,
          reducedMotion: "reduce",
        });
        await seed(page, new URL(baseURL!).origin);
        await mkdir(`artifacts/mobile-polish/${engine}`, { recursive: true });
        const audit: unknown[] = [];
        async function quality(name: string) {
          name = `${theme}-${name}`;
          await page.evaluate(async () => {
            await document.fonts.ready;
          });
          expect(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          ).toBe(true);
          const dialog = page.getByRole("dialog");
          if (await dialog.count()) {
            const bounds = await dialog.boundingBox();
            expect(bounds!.x).toBeGreaterThanOrEqual(0);
            expect(bounds!.y).toBeGreaterThanOrEqual(0);
            expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width + 1);
            expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(height + 1);
            expect(
              await dialog.evaluate((e) => e.scrollWidth <= e.clientWidth),
            ).toBe(true);
          }
          const accessibility = await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
            .analyze();
          const controls = await page
            .locator(
              "main .btn, main .icon-btn, main .text-btn, dialog[open] .btn, dialog[open] .icon-btn, dialog[open] .text-btn, main .unit-switch button",
            )
            .evaluateAll((nodes) =>
              nodes
                .filter(
                  (node) =>
                    node.getClientRects().length &&
                    getComputedStyle(node).visibility !== "hidden",
                )
                .map((node) => ({
                  label:
                    node.getAttribute("aria-label") ?? node.textContent?.trim(),
                  height: Math.round(node.getBoundingClientRect().height),
                  width: Math.round(node.getBoundingClientRect().width),
                }))
                .filter((node) => node.height > 56),
            );
          const smallInputs =
            width <= 900
              ? await page
                  .locator(
                    'main input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="file"]), main select, main textarea, dialog[open] input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="file"]), dialog[open] select, dialog[open] textarea',
                  )
                  .evaluateAll((nodes) =>
                    nodes
                      .filter(
                        (n) =>
                          n.getClientRects().length &&
                          parseFloat(getComputedStyle(n).fontSize) < 16,
                      )
                      .map((n) => ({
                        label: n.getAttribute("aria-label"),
                        size: getComputedStyle(n).fontSize,
                      })),
                  )
              : [];
          expect.soft(smallInputs, `${name} focus zoom prevention`).toEqual([]);
          const overflowingTitles = await page
            .locator("main h1")
            .evaluateAll((nodes) =>
              nodes
                .filter(
                  (n) =>
                    n.getClientRects().length &&
                    n.scrollWidth > n.clientWidth + 1,
                )
                .map((n) => n.textContent),
            );
          expect.soft(overflowingTitles, `${name} title clipping`).toEqual([]);
          audit.push({
            screen: name,
            accessibility: accessibility.violations.map((v) => ({
              id: v.id,
              targets: v.nodes.map((n) => n.target),
            })),
            oversizedActions: width <= 900 ? controls : [],
            smallInputs,
            overflowingTitles,
          });
          await writeFile(
            `artifacts/mobile-polish/${engine}/${width}-${height}-${theme}-audit.json`,
            JSON.stringify(audit, null, 2),
          );
          expect
            .soft(
              accessibility.violations.map((v) => ({
                id: v.id,
                targets: v.nodes.map((n) => n.target),
              })),
              `${name} accessibility`,
            )
            .toEqual([]);
          if (width <= 900)
            expect.soft(controls, `${name} oversized actions`).toEqual([]);
          await page.screenshot({
            path: `artifacts/mobile-polish/${engine}/${width}-${name}.png`,
          });
        }
        await quality("overview");
        const actionBoxes = await page
          .locator(".overview-log-actions > .btn")
          .evaluateAll((buttons) =>
            buttons.map((button) => button.getBoundingClientRect().y),
          );
        expect(actionBoxes).toHaveLength(2);
        expect(Math.abs(actionBoxes[0] - actionBoxes[1])).toBeLessThanOrEqual(
          1,
        );
        if (width <= 760) {
          await page.locator(".hero .btn").scrollIntoViewIfNeeded();
          const box = await page.locator(".hero .btn").boundingBox();
          expect(box!.height).toBeGreaterThanOrEqual(44);
        }
        await nav(page, "Routines");
        await quality("routines");
        await page
          .getByRole("button", { name: "Edit Push", exact: true })
          .click();
        await quality("routine-editor");
        await page
          .getByRole("dialog")
          .getByRole("button", { name: "Close dialog", exact: true })
          .click();
        await nav(page, "Exercises");
        await quality("exercises");
        const search = page.getByLabel("Search exercises", { exact: true });
        if (await search.count()) await search.fill("Bench");
        await nav(page, "History");
        await quality("history");
        await nav(page, "Progress");
        await quality("progress");
        await page
          .getByRole("button", { name: "Open settings", exact: true })
          .click();
        await quality("settings");
        await page
          .locator("#account-settings")
          .getByRole("button", { name: "Edit profile", exact: true })
          .click();
        await quality("account-editor");
        await page
          .getByRole("dialog")
          .getByLabel("Name", { exact: true })
          .fill("Mobile Athlete Updated");
        if (width <= 760 && height >= 700) {
          await page.evaluate(() => {
            Object.defineProperty(window.visualViewport!, "height", {
              configurable: true,
              value: 360,
            });
            window.visualViewport!.dispatchEvent(new Event("resize"));
          });
          await expect(page.locator("html")).toHaveClass(/keyboard-open/);
          const keyboardDialog = await page.getByRole("dialog").boundingBox();
          expect(keyboardDialog!.y).toBeGreaterThanOrEqual(0);
          expect(
            keyboardDialog!.y + keyboardDialog!.height,
          ).toBeLessThanOrEqual(361);
          await expect(page.locator(".bottom-nav")).not.toBeVisible();
          await page.screenshot({
            path: `artifacts/mobile-polish/${engine}/${width}-keyboard.png`,
          });
          await page.evaluate(() => {
            delete (window.visualViewport as unknown as Record<string, unknown>)
              .height;
            window.visualViewport!.dispatchEvent(new Event("resize"));
          });
          await expect(page.locator("html")).not.toHaveClass(/keyboard-open/);
        }
        await page
          .getByRole("dialog")
          .getByRole("button", { name: "Save profile", exact: true })
          .click();
        await page.locator(".resume-banner").click();
        await quality("live-workout");
        const field = page.getByLabel("Bench Press set 1 weight", {
          exact: true,
        });
        if (width <= 760 && height >= 700) {
          await page.evaluate(() =>
            window.scrollTo({ top: 0, behavior: "instant" }),
          );
          const bounds = await field.boundingBox();
          expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(height - 70);
        }
        const row = page
          .locator(".workout-exercise")
          .first()
          .locator(".set-row")
          .first();
        if (width <= 760) {
          const targets = await row
            .locator("input,select,button")
            .evaluateAll((nodes) =>
              nodes.map((node) => {
                const r = node.getBoundingClientRect();
                return { width: r.width, height: r.height };
              }),
            );
          for (const target of targets)
            expect(target.height).toBeGreaterThanOrEqual(44);
          for (const target of targets)
            expect(target.width).toBeGreaterThanOrEqual(44);
          expect(
            await field.evaluate((el) =>
              parseFloat(getComputedStyle(el).fontSize),
            ),
          ).toBeGreaterThanOrEqual(16);
        }
        await field.fill("62.5");
        await field.blur();
        await expect(
          page.locator("#movement-bench .set-row").first(),
        ).not.toHaveClass(/complete/);
        await page
          .getByLabel("Bench Press set 1 reps", { exact: true })
          .fill("9");
        await page.getByLabel("Bench Press set 1 reps", { exact: true }).blur();
        await expect(
          page.locator("#movement-bench .set-row").first(),
        ).toHaveClass(/complete/);
        await page
          .getByLabel("Workout weight unit", { exact: true })
          .selectOption("lb");
        expect(Number(await field.inputValue())).toBeCloseTo(137.79, 1);
        await page
          .getByRole("button", { name: "Workout controls", exact: true })
          .click();
        await page
          .getByRole("dialog")
          .getByLabel("Session notes", { exact: true })
          .fill("Phone session note");
        await page
          .getByRole("dialog")
          .getByRole("button", { name: "Close dialog", exact: true })
          .click();
        await page
          .getByRole("button", { name: "Add exercise", exact: true })
          .click();
        await quality("exercise-picker");
        await page
          .getByRole("dialog")
          .getByLabel("Search exercises", { exact: true })
          .fill("Walking");
        await quality("picker-search");
        await page
          .getByRole("dialog")
          .getByRole("button", { name: "Close dialog", exact: true })
          .click();
        await workoutControl(page, "Save & close");
        await page
          .getByRole("button", { name: "Open settings", exact: true })
          .click();
        await page.locator(".manual-entry-banner").click();
        await quality("manual-workout");
        await expect(page.locator(".sync-status")).toContainText(
          "Synced",
        );
        expect(errors).toEqual([]);
      });
    }
});
