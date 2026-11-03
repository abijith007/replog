import { test, expect } from "@playwright/test";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { initialState } from "../../src/lib/exercises";
import { makeDraft } from "../../src/lib/training";
import { visitSection } from "./app-navigation";

test.use({
  browserName: process.env.MOBILE_ENGINE === "webkit" ? "webkit" : "chromium",
});
const origin = "http://127.0.0.1:3109";
/** A real stoppable origin, avoiding WebKit's unsupported offline protocol switch and SW routing. */
async function gateway() {
  let hanging = false;
  let update = false;
  let writesBlocked = false;
  const server = createServer(async (req, res) => {
    if (hanging) return;
    if (req.url === "/_next/static/replog-update-proof.js" && update) {
      res.setHeader("Content-Type", "application/javascript");
      res.end("globalThis.__replogUpdated = true;");
      return;
    }
    if (writesBlocked && req.method === "PUT" && req.url === "/api/state") {
      res.writeHead(503, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({ error: "Server write temporarily unavailable" }),
      );
      return;
    }
    try {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(Buffer.from(chunk));
      const headers = new Headers();
      for (const [key, value] of Object.entries(req.headers))
        if (
          value &&
          ![
            "host",
            "connection",
            "content-length",
            "transfer-encoding",
          ].includes(key)
        )
          headers.set(key, Array.isArray(value) ? value.join(",") : value);
      // The disposable backend validates its own configured origin.
      if (headers.has("origin")) headers.set("origin", origin);
      const response = await fetch(origin + (req.url ?? "/"), {
        method: req.method,
        headers,
        body: ["GET", "HEAD"].includes(req.method ?? "GET")
          ? undefined
          : Buffer.concat(chunks),
        redirect: "manual",
      });
      res.statusCode = response.status;
      response.headers.forEach((value, key) => {
        if (
          ![
            "content-encoding",
            "content-length",
            "transfer-encoding",
            "set-cookie",
          ].includes(key)
        )
          res.setHeader(key, value);
      });
      const cookies = response.headers.getSetCookie();
      if (cookies.length) res.setHeader("set-cookie", cookies);
      const body = Buffer.from(await response.arrayBuffer());
      let html = body.toString();
      if (update && req.url === "/" && response.ok) {
        const release = html.match(
          /<meta name="replog-release" content="([^"<>]+)"/,
        )?.[1];
        if (release) html = html.replaceAll(release, release + "-next");
        html = html.replace(
          "</head>",
          '<script src="/_next/static/replog-update-proof.js" async></script></head>',
        );
        res.end(html);
      } else res.end(body);
    } catch {
      if (!res.headersSent) res.statusCode = 503;
      res.end("Unavailable");
    }
  });
  let port = 0;
  const start = () =>
    new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(port, "127.0.0.1", () => {
        server.off("error", reject);
        port = (server.address() as { port: number }).port;
        resolve();
      });
    });
  const stop = () =>
    new Promise<void>((resolve) => {
      if (!server.listening) {
        resolve();
        return;
      }
      server.closeAllConnections();
      server.close(() => resolve());
    });
  await start();
  return {
    url: `http://127.0.0.1:${port}`,
    start,
    stop,
    publishUpdate: () => {
      update = true;
    },
    blockWrites: () => {
      writesBlocked = true;
    },
    hang: () => {
      hanging = true;
    },
    recover: () => {
      hanging = false;
      server.closeAllConnections();
    },
  };
}

test("a prepared update opens automatically when safe and retains pending sets after a failed device save", async ({
  page,
}) => {
  test.setTimeout(90000);
  const proxy = await gateway();
  try {
    expect(
      (
        await page.request.post("/api/auth/signup", {
          headers: { origin },
          data: {
            name: "Update Athlete",
            email: `update-${randomUUID()}@replog.test`,
            password: "App-update-test-2026",
          },
        })
      ).ok(),
    ).toBe(true);
    const remote = await (await page.request.get("/api/state")).json();
    const state = initialState();
    state.draft = makeDraft(state, state.routines[0].id);
    expect(
      (
        await page.request.put("/api/state", {
          headers: { origin },
          data: { state, version: remote.version },
        })
      ).ok(),
    ).toBe(true);
    await page.goto(proxy.url);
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
    await expect(
      page.getByRole("button", { name: "Update app", exact: true }),
    ).toHaveCount(0);
    await page.locator(".resume-banner").click();
    proxy.blockWrites();
    await page
      .getByLabel("Bench Press set 1 weight", { exact: true })
      .fill("55");
    await page.getByLabel("Bench Press set 1 reps", { exact: true }).fill("9");
    await page.getByLabel("Bench Press set 1 reps", { exact: true }).blur();
    proxy.publishUpdate();
    await page.evaluate(() =>
      navigator.serviceWorker.controller!.postMessage({
        type: "CHECK_APP_UPDATE",
      }),
    );
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const root = await (await caches.open("replog-shell-v3")).match("/");
          return (await root?.text())?.includes("replog-update-proof.js");
        }),
      )
      .toBe(true);
    await page.waitForTimeout(3000);
    await expect(page.locator(".app-update-banner")).toHaveCount(0);
    // Preparing a new version must not navigate away from an active workout.
    expect(
      await page.evaluate(() => (globalThis as any).__replogUpdated),
    ).toBeUndefined();
    await expect(
      page.getByLabel("Bench Press set 1 weight", { exact: true }),
    ).toHaveValue("55");
    await expect(page.locator(".workout-page")).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    // An unsaved form must not be dismissed by an update either.
    await visitSection(page, "Progress");
    await page.getByRole("button", { name: "Log weight", exact: true }).click();
    const measurement = page.getByRole("dialog");
    await measurement.getByLabel("Bodyweight (kg)", { exact: true }).fill("80");
    await page.waitForTimeout(3000);
    expect(
      await page.evaluate(() => (globalThis as any).__replogUpdated),
    ).toBeUndefined();
    await expect(
      measurement.getByLabel("Bodyweight (kg)", { exact: true }),
    ).toHaveValue("80");
    // A failed device write must keep the current app and stored draft open.
    await page.evaluate(() => {
      (globalThis as any).__originalPut = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (
        ...args: Parameters<IDBObjectStore["put"]>
      ) {
        if (this.name === "snapshots")
          throw new Error("Device storage unavailable");
        return (globalThis as any).__originalPut.apply(this, args);
      };
    });
    await measurement
      .getByRole("button", { name: "Close dialog", exact: true })
      .click();
    await visitSection(page, "Home");
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(
      page
        .getByRole("alert")
        .filter({ hasText: "could not save a device copy" }),
    ).toBeVisible();
    await page.waitForTimeout(3000);
    expect(
      await page.evaluate(() => (globalThis as any).__replogUpdated),
    ).toBeUndefined();
    await page.evaluate(() => {
      IDBObjectStore.prototype.put = (globalThis as any).__originalPut;
      window.dispatchEvent(new Event("focus"));
    });
    await expect
      .poll(() => page.evaluate(() => (globalThis as any).__replogUpdated))
      .toBe(true);
    await expect(page.locator(".resume-banner")).toBeVisible();
    await page.locator(".resume-banner").click();
    await expect(
      page.getByLabel("Bench Press set 1 weight", { exact: true }),
    ).toHaveValue("55");
    await expect(
      page.getByLabel("Bench Press set 1 reps", { exact: true }),
    ).toHaveValue("9");
    await expect(
      page.getByRole("button", { name: "Update app", exact: true }),
    ).toHaveCount(0);
    await visitSection(page, "Home");
    await page.evaluate(() => {
      (globalThis as any).__sameReleaseMarker = true;
      window.dispatchEvent(new Event("focus"));
    });
    await page.waitForTimeout(3000);
    expect(
      await page.evaluate(() => (globalThis as any).__sameReleaseMarker),
    ).toBe(true);
    const stored = await page.evaluate(async () => {
      const request = indexedDB.open("replog-device", 2);
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const rows = db
        .transaction("snapshots")
        .objectStore("snapshots")
        .getAll();
      return await new Promise<any[]>((resolve, reject) => {
        rows.onsuccess = () => {
          db.close();
          resolve(rows.result);
        };
        rows.onerror = () => reject(rows.error);
      });
    });
    expect(
      stored.some(
        (snapshot) =>
          snapshot.pending &&
          snapshot.state.draft.exercises[0].sets[0].weight === 55 &&
          snapshot.state.draft.exercises[0].sets[0].reps === 9,
      ),
    ).toBe(true);
  } finally {
    await proxy.stop();
  }
});

test("opening a cached app automatically opens the prepared new release without an update action", async ({
  page,
}) => {
  test.setTimeout(90000);
  const proxy = await gateway();
  try {
    expect(
      (
        await page.request.post("/api/auth/signup", {
          headers: { origin },
          data: {
            name: "Opening Athlete",
            email: `opening-${randomUUID()}@replog.test`,
            password: "App-update-test-2026",
          },
        })
      ).ok(),
    ).toBe(true);
    await page.goto(proxy.url);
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
    await page.addInitScript(() => {
      sessionStorage.setItem(
        "openingCount",
        String(Number(sessionStorage.getItem("openingCount") ?? 0) + 1),
      );
    });
    proxy.publishUpdate();
    await page.reload();
    await expect
      .poll(() => page.evaluate(() => (globalThis as any).__replogUpdated))
      .toBe(true);
    await expect
      .poll(() =>
        page.evaluate(() => Number(sessionStorage.getItem("openingCount"))),
      )
      .toBe(2);
    await expect(page.locator(".app-update-banner")).toHaveCount(0);
    await page.waitForTimeout(3000);
    expect(
      await page.evaluate(() => Number(sessionStorage.getItem("openingCount"))),
    ).toBe(2);
  } finally {
    await proxy.stop();
  }
});

for (const outage of ["stopped", "hanging"] as const)
  test(`phone reopens from cache while its server is ${outage}, then merges and syncs on recovery`, async ({
    playwright,
    browserName,
    browser,
  }) => {
    test.setTimeout(120000);
    const proxy = await gateway();
    const profile = await mkdtemp(join(tmpdir(), "replog-cold-offline-"));
    const launch = () =>
      playwright[browserName].launchPersistentContext(profile, {
        headless: true,
        baseURL: origin,
        viewport: { width: 390, height: 844 },
      });
    let context = await launch();
    let page = context.pages()[0] ?? (await context.newPage());
    try {
      expect(
        (
          await page.request.post("/api/auth/signup", {
            headers: { origin },
            data: {
              name: "Offline Athlete",
              email: `outage-${randomUUID()}@replog.test`,
              password: "Offline-server-test-2026",
            },
          })
        ).ok(),
      ).toBe(true);
      const remote = await (await page.request.get("/api/state")).json();
      const s = initialState();
      s.draft = makeDraft(s, s.routines[0].id);
      s.draft.exercises = s.draft.exercises.slice(0, 1);
      s.draft.exercises[0].sets = s.draft.exercises[0].sets.slice(0, 1);
      expect(
        (
          await page.request.put("/api/state", {
            headers: { origin },
            data: { state: s, version: remote.version },
          })
        ).ok(),
      ).toBe(true);
      await page.goto(proxy.url);
      await expect(page.locator(".sync-status")).toContainText("Synced");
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
      await page
        .getByRole("button", { name: "Check offline access", exact: true })
        .click();
      await expect(
        page.getByRole("button", { name: "Check offline access", exact: true }),
      ).toBeEnabled();
      await expect(
        page.getByText("App files and workout data checked for offline use.", {
          exact: true,
        }),
      ).toBeVisible();
      const credentials = await context.storageState();
      await page.locator(".resume-banner").click();
      if (outage === "stopped") await proxy.stop();
      else proxy.hang();
      expect(await page.evaluate(() => navigator.onLine)).toBe(true);
      await page
        .getByLabel("Bench Press set 1 weight", { exact: true })
        .fill("55");
      await page
        .getByLabel("Bench Press set 1 reps", { exact: true })
        .fill("9");
      await page.getByLabel("Bench Press set 1 reps", { exact: true }).blur();
      await expect(page.locator(".sync-status")).toContainText(
        "Saved on device",
        { timeout: 15000 },
      );
      const offline = page.locator(".offline-banner");
      await expect(offline).toContainText("Server offline");
      await expect(offline.locator("p")).toHaveCount(0);
      for (const width of [320, 390, 768, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        for (const theme of ["light", "dark"]) {
          await page.evaluate((theme) => {
            document.documentElement.dataset.theme = theme;
          }, theme);
          const bar = (await offline.boundingBox())!;
          const button = (await offline
            .getByRole("button", { name: "Sync now", exact: true })
            .boundingBox())!;
          const label = (await offline.locator("span").boundingBox())!;
          expect(bar.height).toBeLessThanOrEqual(48);
          expect(bar.width).toBeLessThanOrEqual(250);
          expect(button.height).toBeGreaterThanOrEqual(44);
          expect(
            Math.abs(label.y + label.height / 2 - button.y - button.height / 2),
          ).toBeLessThan(2);
          expect(bar.x).toBeGreaterThanOrEqual(0);
          expect(bar.x + bar.width).toBeLessThanOrEqual(width);
        }
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await page.evaluate(() =>
        window.scrollTo({ top: 0, behavior: "instant" }),
      );
      await offline.screenshot({
        path: `/tmp/replog-offline-${browserName}.png`,
      });
      // Close the browser process, retaining only its on-disk app and training copies.
      await context.close();
      context = await launch();
      page = context.pages()[0] ?? (await context.newPage());
      await page.goto(proxy.url, { waitUntil: "domcontentloaded" });
      await expect(page.locator(".resume-banner")).toBeVisible({
        timeout: 15000,
      });
      await page
        .getByRole("button", { name: "Open settings", exact: true })
        .click();
      await expect(
        page.getByRole("heading", {
          name: "Ready for offline workouts",
          exact: true,
        }),
      ).toBeVisible();
      await page.locator(".resume-banner").click();
      await expect(
        page.getByLabel("Bench Press set 1 weight", { exact: true }),
      ).toHaveValue("55");
      await page
        .getByRole("button", { name: "Finish workout", exact: true })
        .click();
      await page
        .getByRole("button", { name: "Close dialog", exact: true })
        .click();
      await expect(page.locator(".sync-status")).toContainText(
        "Saved on device",
      );
      const other = await browser.newContext({ storageState: credentials });
      try {
        const server = await (
          await other.request.get(origin + "/api/state")
        ).json();
        server.state.settings.dailyStepGoal = 8500;
        server.state.workouts.push({
          id: randomUUID(),
          name: "Server session",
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
                  kind: "normal",
                  done: true,
                  rpe: null,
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
        if (outage === "stopped") await proxy.start();
        else proxy.recover();
        // Exercise the compact status action while retaining automatic recovery too.
        if (await page.locator(".offline-banner").isVisible())
          await page
            .locator(".offline-banner")
            .getByRole("button", { name: "Sync now", exact: true })
            .click();
        await expect(page.locator(".sync-status")).toContainText("Synced", {
          timeout: 40000,
        });
        const after = (
          await (await other.request.get(origin + "/api/state")).json()
        ).state;
        expect(after.workouts).toHaveLength(2);
        expect(after.draft).toBeNull();
        expect(after.settings.dailyStepGoal).toBe(8500);
        await expect(
          page.getByRole("dialog", { name: "Choose which changes to keep" }),
        ).toHaveCount(0);
        await page.reload();
        await expect(page.locator(".sync-status")).toContainText("Synced");
      } finally {
        await other.close();
      }
    } finally {
      await context.close();
      await proxy.stop();
      await rm(profile, { recursive: true, force: true });
    }
  });
