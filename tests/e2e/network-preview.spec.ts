import { visitSection } from "./app-navigation";
import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { localDate } from "../../src/lib/training";

test("local network HTTP supports sign-in, workout creation, device saving and steps", async ({
  page,
  baseURL,
}) => {
  const origin = new URL(baseURL!).origin;
  const failures: string[] = [];
  page.on("pageerror", (error) => failures.push(error.message));
  const auth = await page.request.post("/api/auth/signup", {
    headers: { origin },
    data: {
      name: "Wi-Fi Athlete",
      email: `lan-${randomUUID()}@replog.test`,
      password: "Network-preview-test-2026",
    },
  });
  expect(auth.ok()).toBe(true);
  const initial = await (await page.request.get("/api/state")).json();
  initial.state.routines = [initial.state.routines[0]];
  initial.state.routines[0].days = [0, 1, 2, 3, 4, 5, 6];
  initial.state.planning = {
    restDays: [],
    startsOn: localDate(),
    carryForward: true,
    exceptions: [],
  };
  expect(
    (
      await page.request.put("/api/state", {
        headers: { origin },
        data: { state: initial.state, version: initial.version },
      })
    ).ok(),
  ).toBe(true);
  await page.goto("/");
  await expect(page.locator(".sync-status")).toContainText(
    "Synced",
  );
  if (new URL(origin).hostname !== "127.0.0.1") {
    expect(await page.evaluate(() => isSecureContext)).toBe(false);
    expect(await page.evaluate(() => typeof crypto.randomUUID)).toBe(
      "undefined",
    );
  }
  await page
    .locator(".hero")
    .getByRole("button", { name: "Start workout", exact: true })
    .click();
  await expect(page.locator(".workout-sticky-header")).toBeVisible();
  await page.getByLabel("Bench Press set 1 weight", { exact: true }).fill("60");
  await page.getByLabel("Bench Press set 1 reps", { exact: true }).fill("8");
  await page.getByLabel("Bench Press set 1 reps", { exact: true }).blur();
  await expect(page.locator(".sync-status")).toContainText(
    "Synced",
  );
  const remote = await (await page.request.get("/api/state")).json();
  expect(remote.state.draft.id).toMatch(/^[a-f0-9-]{36}$/);
  expect(remote.state.draft.exercises[0].sets[0]).toMatchObject({
    weight: 60,
    reps: 8,
  });
  await visitSection(page, "Overview");
  await page
    .locator(".daily-steps-card")
    .getByRole("button", { name: "Log steps", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Total steps", { exact: true }).fill("5000");
  await dialog.getByRole("button", { name: "Save steps", exact: true }).click();
  await dialog
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await expect(page.locator(".sync-status")).toContainText(
    "Synced",
  );
  const after = await (await page.request.get("/api/state")).json();
  expect(after.state.dailySteps[0].steps).toBe(5000);
  expect(after.state.draft.id).toBe(remote.state.draft.id);
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const db = await new Promise<IDBDatabase>((resolve) => {
          const r = indexedDB.open("replog-device");
          r.onsuccess = () => resolve(r.result);
        });
        const rows = await new Promise<any[]>((resolve) => {
          const r = db
            .transaction("snapshots")
            .objectStore("snapshots")
            .getAll();
          r.onsuccess = () => resolve(r.result);
        });
        db.close();
        return rows[0]?.state.dailySteps?.[0]?.steps;
      }),
    )
    .toBe(5000);
  await page
    .getByRole("button", { name: "Open settings", exact: true })
    .click();
  if (new URL(origin).hostname !== "127.0.0.1")
    await expect(
      page.getByRole("heading", {
        name: "HTTPS needed for offline access",
        exact: true,
      }),
    ).toBeVisible();
  const cross = await page.request.post("/api/auth/profile", {
    headers: { origin: "https://untrusted.example" },
    data: {},
  });
  expect(cross.status()).toBe(400);
  expect(failures).toEqual([]);
});
