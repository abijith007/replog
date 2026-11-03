import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
const origin = "http://127.0.0.1:3109";
const password = "Account-test-password-2026";
const headers = { origin };

test("name and email edits persist without changing training; email rotates sessions", async ({
  page,
  browser,
}) => {
  const email = `profile-${randomUUID()}@replog.test`;
  const nextEmail = `updated-${randomUUID()}@replog.test`;
  await page.request.post("/api/auth/signup", {
    headers,
    data: { name: "Original Athlete", email, password },
  });
  const other = await browser.newContext();
  await other.request.post(origin + "/api/auth/login", {
    headers,
    data: { email, password },
  });
  await page.goto("/");
  await page
    .getByRole("button", { name: "Open settings", exact: true })
    .click();
  await expect(page.locator(".sync-status")).toContainText(
    "Synced",
  );
  const before = await (await page.request.get("/api/state")).json();
  const account = page.locator("#account-settings");
  await account
    .getByRole("button", { name: "Edit profile", exact: true })
    .click();
  let dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name", { exact: true }).fill("New Athlete");
  await expect(
    dialog.getByLabel("Current password", { exact: true }),
  ).toHaveCount(0);
  await dialog
    .getByRole("button", { name: "Save profile", exact: true })
    .click();
  await expect(account).toContainText("New Athlete");
  await expect(page.locator(".sidebar")).toContainText("New Athlete");
  expect(
    (await (await other.request.get(origin + "/api/auth/me")).json()).user.name,
  ).toBe("New Athlete");
  await account
    .getByRole("button", { name: "Edit profile", exact: true })
    .click();
  dialog = page.getByRole("dialog");
  await dialog
    .getByLabel("Email address", { exact: true })
    .fill(nextEmail.toUpperCase());
  await dialog
    .getByLabel("Current password", { exact: true })
    .fill("wrong-password");
  await dialog
    .getByRole("button", { name: "Save profile", exact: true })
    .click();
  await expect(dialog.getByRole("alert")).toHaveText(
    "Current password is incorrect.",
  );
  await dialog.getByLabel("Current password", { exact: true }).fill(password);
  await dialog
    .getByRole("button", { name: "Save profile", exact: true })
    .click();
  await expect(account).toContainText(nextEmail);
  expect((await other.request.get(origin + "/api/state")).status()).toBe(401);
  const after = await (await page.request.get("/api/state")).json();
  expect(after.ownerId).toBe(before.ownerId);
  expect(after.state).toEqual(before.state);
  expect(after.version).toBe(before.version);
  await page.reload();
  await page
    .getByRole("button", { name: "Open settings", exact: true })
    .click();
  await expect(account).toContainText("New Athlete");
  await expect(account).toContainText(nextEmail);
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const db = await new Promise<IDBDatabase>((resolve) => {
          const req = indexedDB.open("replog-device");
          req.onsuccess = () => resolve(req.result);
        });
        const rows = await new Promise<any[]>((resolve) => {
          const req = db
            .transaction("snapshots")
            .objectStore("snapshots")
            .getAll();
          req.onsuccess = () => resolve(req.result);
        });
        db.close();
        return rows[0]?.user.email;
      }),
    )
    .toBe(nextEmail);
  expect(
    (
      await other.request.post(origin + "/api/auth/login", {
        headers,
        data: { email, password },
      })
    ).status(),
  ).toBe(401);
  expect(
    (
      await other.request.post(origin + "/api/auth/login", {
        headers,
        data: { email: nextEmail, password },
      })
    ).ok(),
  ).toBe(true);
  await other.close();
});

test("profile API rejects anonymous, cross-origin, duplicate, invalid and switched-owner edits", async ({
  request,
}) => {
  const email = `secure-${randomUUID()}@replog.test`;
  expect(
    (await request.post("/api/auth/profile", { headers, data: {} })).status(),
  ).toBe(401);
  const secondEmail = `other-${randomUUID()}@replog.test`;
  await request.post("/api/auth/signup", {
    headers,
    data: { name: "Other", email: secondEmail, password },
  });
  const auth = await (
    await request.post("/api/auth/signup", {
      headers,
      data: { name: "Owner", email, password },
    })
  ).json();
  const profile = {
    ownerId: auth.user.id,
    name: "Changed",
    email,
    current: password,
  };
  expect(
    (
      await request.post("/api/auth/profile", {
        headers: { origin: "https://untrusted.example" },
        data: profile,
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await request.post("/api/auth/profile", {
        headers,
        data: { ...profile, ownerId: "another-user" },
      })
    ).status(),
  ).toBe(401);
  expect(
    (
      await request.post("/api/auth/profile", {
        headers,
        data: { ...profile, name: " " },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await request.post("/api/auth/profile", {
        headers,
        data: { ...profile, email: "invalid" },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await request.post("/api/auth/profile", {
        headers,
        data: { ...profile, email: secondEmail.toUpperCase() },
      })
    ).status(),
  ).toBe(409);
  expect((await (await request.get("/api/auth/me")).json()).user).toEqual(
    auth.user,
  );
});

test("account forms fit mobile and desktop; password change uses current credentials", async ({
  page,
  browser,
}) => {
  const email = `password-${randomUUID()}@replog.test`;
  await page.request.post("/api/auth/signup", {
    headers,
    data: { name: "Account Athlete", email, password },
  });
  const other = await browser.newContext();
  await other.request.post(origin + "/api/auth/login", {
    headers,
    data: { email, password },
  });
  await page.goto("/");
  await page
    .getByRole("button", { name: "Open settings", exact: true })
    .click();
  await mkdir("artifacts/account-profile", { recursive: true });
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const account = page.locator("#account-settings");
    await account.scrollIntoViewIfNeeded();
    await account.screenshot({
      path: `artifacts/account-profile/${width}-account.png`,
    });
    await account
      .getByRole("button", { name: "Edit profile", exact: true })
      .click();
    const dialog = page.getByRole("dialog");
    await dialog
      .getByLabel("Email address", { exact: true })
      .fill("updated@example.test");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(
      await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    expect(
      (
        await new AxeBuilder({ page })
          .include("dialog[open]")
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    await page.screenshot({
      path: `artifacts/account-profile/${width}-edit.png`,
    });
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  }
  await page
    .locator("#account-settings")
    .getByRole("button", { name: "Change password", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Current password", { exact: true }).fill(password);
  await dialog
    .getByLabel("New password", { exact: true })
    .fill("Changed-account-password-2026");
  await dialog
    .getByRole("button", { name: "Change password", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  expect((await other.request.get(origin + "/api/state")).status()).toBe(401);
  expect(
    (
      await other.request.post(origin + "/api/auth/login", {
        headers,
        data: { email, password },
      })
    ).status(),
  ).toBe(401);
  expect(
    (
      await other.request.post(origin + "/api/auth/login", {
        headers,
        data: { email, password: "Changed-account-password-2026" },
      })
    ).ok(),
  ).toBe(true);
  await other.close();
});
