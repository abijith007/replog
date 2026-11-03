import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { initialState } from "../../src/lib/exercises";
import { makeDraft } from "../../src/lib/training";
import { stateSchema, type AppState, type Workout } from "../../src/lib/model";
import { visitSection } from "./app-navigation";
import { mkdir } from "node:fs/promises";

test.use({
  browserName: process.env.MOBILE_ENGINE === "webkit" ? "webkit" : "chromium",
});

for (const differing of [false, true]) {
  test(`reopens an unsynced device copy with ${differing ? "different" : "repeated"} workout IDs without losing entries`, async ({
    page,
    baseURL,
  }) => {
    const origin = baseURL!;
    expect(
      (
        await page.request.post("/api/auth/signup", {
          headers: { origin },
          data: {
            name: "Recovery Athlete",
            email: `recovery-${randomUUID()}@replog.test`,
            password: "Recovery-test-2026",
          },
        })
      ).ok(),
    ).toBe(true);
    const initial = await (await page.request.get("/api/state")).json();
    const base = initialState();
    expect(
      (
        await page.request.put("/api/state", {
          headers: { origin },
          data: { state: base, version: initial.version },
        })
      ).ok(),
    ).toBe(true);
    const remoteBefore = await (await page.request.get("/api/state")).json();
    await page.goto("/");
    await visitSection(page, "Settings");
    await expect(
      page.getByRole("heading", {
        name: "Ready for offline workouts",
        exact: true,
      }),
    ).toBeVisible({ timeout: 30000 });
    const draft = makeDraft(base, base.routines[0].id);
    draft.exercises = draft.exercises.slice(0, 1);
    draft.exercises[0].sets = draft.exercises[0].sets
      .slice(0, 1)
      .map((row) => ({ ...row, weight: 60, reps: 8, done: true }));
    const workout: Workout = {
      ...draft,
      completedAt: new Date().toISOString(),
      duration: 60,
    };
    const duplicate = structuredClone(workout);
    if (differing) duplicate.exercises[0].sets[0].reps = 9;
    else {
      duplicate.duration += 1;
      duplicate.completedAt = new Date(
        Date.parse(workout.completedAt) + 1000,
      ).toISOString();
    }
    const pending: AppState = {
      ...base,
      workouts: [workout, duplicate],
      dailySteps: [
        { date: new Date().toLocaleDateString("en-CA"), steps: 12345 },
      ],
    };
    // Reproduce the server's rejection: this invalid state exists only in the device copy.
    const rejected = await page.request.put("/api/state", {
      headers: { origin },
      data: { state: pending, version: remoteBefore.version },
    });
    expect(rejected.status()).toBe(400);
    expect((await rejected.json()).error).toBe(
      "Duplicate IDs are not allowed.",
    );
    const remote = structuredClone(base);
    remote.routines[0].description = "Routine changed on another device";
    if (differing)
      remote.dailySteps = [{ date: pending.dailySteps![0].date, steps: 9000 }];
    expect(
      (
        await page.request.put("/api/state", {
          headers: { origin },
          data: { state: remote, version: remoteBefore.version },
        })
      ).ok(),
    ).toBe(true);
    if (differing) {
      const current = await (await page.request.get("/api/state")).json();
      const unreviewed = {
        ...remote,
        workouts: [workout, { ...duplicate, id: "a-second-save" }],
      };
      const blocked = await page.request.put("/api/state", {
        headers: { origin },
        data: { state: unreviewed, version: current.version },
      });
      expect(blocked.status()).toBe(409);
      expect((await blocked.json()).code).toBe("REVIEW_REPEATED_SAVE");
    }
    await page.evaluate(
      async ({ state, baseState, version }) => {
        const request = indexedDB.open("replog-device", 2);
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
        const read = (store: string, key: string) =>
          new Promise<any>((resolve, reject) => {
            const request = db.transaction(store).objectStore(store).get(key);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
          });
        const key = await read("meta", "activeSnapshot");
        const profile = await read("snapshots", key);
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction("snapshots", "readwrite");
          tx.objectStore("snapshots").put({
            ...profile,
            state,
            baseState,
            baseVersion: version,
            pending: true,
          });
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
        db.close();
      },
      { state: pending, baseState: base, version: remoteBefore.version },
    );
    await page.reload();
    if (differing) {
      const review = page.getByRole("dialog", {
        name: "Review unsynced changes",
        exact: true,
      });
      await expect(review).toBeVisible();
      await expect(
        review.getByRole("button", { name: "Save choices", exact: true }),
      ).toBeDisabled();
      await expect(review).toContainText("60 kg × 8");
      await expect(review).toContainText("60 kg × 9");
      const step = review
        .locator("fieldset")
        .filter({ hasText: "Daily steps" });
      await step.getByRole("radio", { name: /This device/ }).check();
      await review.getByRole("radio", { name: /Keep save 2/ }).check();
      await page.setViewportSize({ width: 320, height: 780 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      const bounds = await review.boundingBox();
      expect(bounds!.width).toBeLessThanOrEqual(320);
      await page.setViewportSize({ width: 390, height: 844 });
      await mkdir("artifacts/sync-review", { recursive: true });
      await page.screenshot({
        path: `artifacts/sync-review/${process.env.MOBILE_ENGINE ?? "chromium"}-review.png`,
      });
      await review
        .getByRole("button", { name: "Save choices", exact: true })
        .click();
      await expect(review).not.toBeVisible();
      const backups = await page.evaluate(async () => {
        const opening = indexedDB.open("replog-device", 2);
        const db = await new Promise<IDBDatabase>((resolve) => {
          opening.onsuccess = () => resolve(opening.result);
        });
        const records = await new Promise<any[]>((resolve) => {
          const request = db.transaction("meta").objectStore("meta").getAll();
          request.onsuccess = () => resolve(request.result);
        });
        db.close();
        return records
          .filter(
            (record) => record?.local?.workouts && record?.remote?.workouts,
          )
          .map((record) => ({
            local: record.local.workouts.length,
            remote: record.remote.workouts.length,
          }));
      });
      expect(backups).toEqual([{ local: 2, remote: 0 }]);
    }
    await expect(page.locator(".sync-status")).toContainText("Synced");
    await expect
      .poll(
        async () =>
          (await (await page.request.get("/api/state")).json()).state.workouts
            .length,
      )
      .toBe(1);
    const saved = (await (await page.request.get("/api/state")).json()).state;
    expect(stateSchema.safeParse(saved).success).toBe(true);
    expect(saved.routines[0].description).toBe(
      "Routine changed on another device",
    );
    expect(saved.dailySteps).toEqual(pending.dailySteps);
    expect(
      saved.workouts.map((w: Workout) => w.exercises[0].sets[0].reps),
    ).toEqual(differing ? [9] : [8]);
    if (differing)
      expect(saved.deletedWorkouts[0].workout.exercises[0].sets[0].reps).toBe(
        8,
      );
    expect(new Set(saved.workouts.map((w: Workout) => w.id)).size).toBe(
      saved.workouts.length,
    );
    await expect(
      page.getByText("Duplicate IDs are not allowed.", { exact: true }),
    ).toHaveCount(0);
    await page.reload();
    await expect(page.locator(".sync-status")).toContainText("Synced");
    expect(
      (await (await page.request.get("/api/state")).json()).state.workouts,
    ).toEqual(saved.workouts);
    const acknowledged = await (await page.request.get("/api/state")).json();
    const replay = await page.request.put("/api/state", {
      headers: { origin },
      data: { state: acknowledged.state, version: acknowledged.version - 1 },
    });
    expect(replay.ok()).toBe(true);
    expect((await replay.json()).version).toBe(acknowledged.version);
    expect((await (await page.request.get("/api/state")).json()).version).toBe(
      acknowledged.version,
    );
  });
}
