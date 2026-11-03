import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";

test.use({
  browserName: process.env.MOBILE_ENGINE === "webkit" ? "webkit" : "chromium",
});

test("a persistent session reopens without a login or a cached training profile", async ({
  browser,
  baseURL,
}) => {
  const origin = new URL(baseURL!).origin;
  const first = await browser.newContext({ baseURL });
  const signup = await first.request.post("/api/auth/signup", {
    headers: { origin },
    data: {
      name: "Returning Athlete",
      email: `returning-${randomUUID()}@replog.test`,
      password: "Persistent-session-test-2026",
    },
  });
  expect(signup.ok()).toBe(true);
  const { user } = await signup.json();
  const cookies = await first.cookies();
  const session = cookies.find((cookie) => cookie.name === "forma_session")!;
  expect(session.httpOnly).toBe(true);
  expect(session.sameSite).toBe("Lax");
  expect(session.expires).toBeGreaterThan(Date.now() / 1000 + 29 * 86400);
  const original = await first.newPage();
  await original.goto("/");
  await expect(original.locator(".sync-status")).toContainText(
    "Synced",
  );
  await original.reload();
  await expect(original.locator(".sync-status")).toContainText(
    "Synced",
  );
  await first.close();

  // Restore browser cookies alone: the app must authenticate against the server.
  const reopened = await browser.newContext({
    baseURL,
    storageState: { cookies, origins: [] },
  });
  try {
    const page = await reopened.newPage();
    await page.goto("/");
    await expect(page.locator(".sync-status")).toContainText(
      "Synced",
    );
    await expect(page.locator(".auth-form")).toHaveCount(0);
    const saved = await (await reopened.request.get("/api/state")).json();
    expect(saved.ownerId).toBe(user.id);
    const logout = await reopened.request.post("/api/auth/logout", {
      headers: { origin },
    });
    expect(logout.ok()).toBe(true);
    await page.reload();
    await expect(page.locator(".auth-form")).toBeVisible();
  } finally {
    await reopened.close();
  }
});
