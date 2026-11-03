import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import sharp from "sharp";
test.use({
  browserName: process.env.MOBILE_ENGINE === "webkit" ? "webkit" : "chromium",
});
const headers = { origin: "http://127.0.0.1:3109" };
const password = "Avatar-test-password-2026";
async function photo(color = "#e18b55") {
  return sharp({
    create: { width: 800, height: 1000, channels: 3, background: color },
  })
    .jpeg()
    .toBuffer();
}

test("profile photo previews, saves across reloads, replaces and removes; logo stays visible on all screen sizes", async ({
  page,
  browser,
}) => {
  const signup = await page.request.post("/api/auth/signup", {
    headers,
    data: {
      name: "Avatar Athlete",
      email: `avatar-${randomUUID()}@replog.test`,
      password,
    },
  });
  const user = (await signup.json()).user;
  await page.goto("/");
  await page
    .getByRole("button", { name: "Open settings", exact: true })
    .click();
  await expect(page.locator(".sync-status")).toContainText(
    "Synced",
  );
  const before = await (await page.request.get("/api/state")).json();
  const account = page.locator("#account-settings"),
    file = page.getByLabel("Choose profile photo", { exact: true });
  await file.setInputFiles({
    name: "profile.jpg",
    mimeType: "image/jpeg",
    buffer: await photo(),
  });
  await expect(account.locator(".account-avatar-preview img")).toBeVisible();
  expect(
    (await (await page.request.get("/api/auth/me")).json()).user.avatarVersion,
  ).toBeNull();
  await account
    .getByRole("button", { name: "Save photo", exact: true })
    .click();
  await expect(
    page.locator(".header-settings .profile-avatar img"),
  ).toBeVisible();
  const version = (await (await page.request.get("/api/auth/me")).json()).user
    .avatarVersion;
  expect(version).toBeTruthy();
  const url = `/api/avatar?ownerId=${user.id}&v=${version}`;
  const stored = await page.request.get(url);
  expect(stored.ok()).toBe(true);
  expect(stored.headers()["cache-control"]).toBe("private, no-store");
  const meta = await sharp(await stored.body()).metadata();
  expect(meta).toMatchObject({ format: "jpeg", width: 512, height: 512 });
  await page.reload();
  await page
    .getByRole("button", { name: "Open settings", exact: true })
    .click();
  await expect(account.locator(".account-avatar-preview img")).toHaveAttribute(
    "src",
    url,
  );
  await mkdir("artifacts/avatar", { recursive: true });
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.locator(".topbar .mobile-brand-symbol")).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.screenshot({
      path: `artifacts/avatar/${process.env.MOBILE_ENGINE ?? "chromium"}-${width}-account.png`,
    });
  }
  await account
    .getByRole("button", { name: "Edit profile", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByLabel("Name", { exact: true })
    .fill("Photo Athlete");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Save profile", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.locator(".header-settings .profile-avatar img"),
  ).toHaveAttribute("src", url);
  await file.setInputFiles({
    name: "replacement.jpg",
    mimeType: "image/jpeg",
    buffer: await photo("#7788aa"),
  });
  await account.getByRole("button", { name: "Cancel", exact: true }).click();
  expect(
    (await (await page.request.get("/api/auth/me")).json()).user.avatarVersion,
  ).toBe(version);
  await file.setInputFiles({
    name: "replacement.jpg",
    mimeType: "image/jpeg",
    buffer: await photo("#7788aa"),
  });
  await account
    .getByRole("button", { name: "Save photo", exact: true })
    .click();
  await expect
    .poll(
      async () =>
        (await (await page.request.get("/api/auth/me")).json()).user
          .avatarVersion,
    )
    .not.toBe(version);
  await account
    .getByRole("button", { name: "Remove photo", exact: true })
    .click();
  await expect(account.locator(".account-avatar-preview img")).toHaveCount(0);
  expect((await page.request.get(url)).status()).toBe(404);
  expect((await (await page.request.get("/api/state")).json()).state).toEqual(
    before.state,
  );
  await page.reload();
  await expect(
    page.locator(".header-settings .profile-avatar img"),
  ).toHaveCount(0);
});

test("avatar reads and writes stay private to the authenticated owner", async ({
  request,
  browser,
}) => {
  expect((await request.get("/api/avatar?ownerId=any")).status()).toBe(401);
  expect(
    (await request.post("/api/avatar", { headers, data: {} })).status(),
  ).toBe(401);
  const owner = (
    await (
      await request.post("/api/auth/signup", {
        headers,
        data: {
          name: "Photo Owner",
          email: `owner-${randomUUID()}@replog.test`,
          password,
        },
      })
    ).json()
  ).user;
  const image = (await photo()).toString("base64");
  expect(
    (
      await request.post("/api/avatar", {
        headers: { origin: "https://untrusted.example" },
        data: { ownerId: owner.id, image },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await request.post("/api/avatar", {
        headers,
        data: { ownerId: owner.id, image },
      })
    ).ok(),
  ).toBe(true);
  const other = await browser.newContext();
  await other.request.post("http://127.0.0.1:3109/api/auth/signup", {
    headers,
    data: {
      name: "Other",
      email: `other-${randomUUID()}@replog.test`,
      password,
    },
  });
  expect(
    (
      await other.request.get(
        `http://127.0.0.1:3109/api/avatar?ownerId=${owner.id}`,
      )
    ).status(),
  ).toBe(404);
  for (const method of ["post", "delete"] as const)
    expect(
      (
        await other.request[method]("http://127.0.0.1:3109/api/avatar", {
          headers,
          data: { ownerId: owner.id, image },
        })
      ).status(),
    ).toBe(401);
  const invalid = await request.post("/api/avatar", {
    headers,
    data: { ownerId: owner.id, image: "not an image" },
  });
  expect(invalid.status()).toBe(400);
  expect((await request.get(`/api/avatar?ownerId=${owner.id}`)).ok()).toBe(
    true,
  );
  await other.close();
});
