import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";

test.use({
  browserName: process.env.MOBILE_ENGINE === "webkit" ? "webkit" : "chromium",
});

const headers = { origin: "http://127.0.0.1:3109" };
const password = "Username-login-test-2026";

test("email and username sign in to the same account; username edits preserve data and sessions", async ({
  page,
  browser,
}) => {
  const username = "athlete_" + randomUUID().slice(0, 8);
  const email = username + "@replog.test";
  const signup = await page.request.post("/api/auth/signup", {
    headers,
    data: {
      name: "Username Athlete",
      email,
      password,
      username: username.toUpperCase(),
    },
  });
  expect(signup.ok()).toBe(true);
  const owner = (await signup.json()).user;
  expect(owner.username).toBe(username);
  const before = await (await page.request.get("/api/state")).json();
  const loginContext = await browser.newContext();
  const loginPage = await loginContext.newPage();
  await loginPage.goto("/");
  await loginPage.getByRole("button", { name: "Sign in", exact: true }).click();
  const identifier = loginPage.getByLabel("Email or username", { exact: true });
  await expect(identifier).toHaveAttribute("type", "text");
  await mkdir("artifacts/account-profile", { recursive: true });
  for (const width of [320, 390]) {
    await loginPage.setViewportSize({ width, height: 844 });
    expect(
      await loginPage.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await loginPage.screenshot({
      path: `artifacts/account-profile/${process.env.MOBILE_ENGINE ?? "chromium"}-${width}-username-login.png`,
    });
  }
  await identifier.fill(" " + username.toUpperCase() + " ");
  await loginPage.getByLabel("Password", { exact: true }).fill(password);
  await loginPage.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(loginPage.locator(".app-shell")).toBeVisible();
  expect(
    (
      await (
        await loginContext.request.get("http://127.0.0.1:3109/api/auth/me")
      ).json()
    ).user.id,
  ).toBe(owner.id);
  await page.goto("/");
  await page
    .getByRole("button", { name: "Open settings", exact: true })
    .click();
  await page
    .locator("#account-settings")
    .getByRole("button", { name: "Edit profile", exact: true })
    .click();
  const next = username + "_new";
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Username", { exact: true }).fill(next.toUpperCase());
  await dialog
    .getByRole("button", { name: "Save profile", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator("#account-settings")).toContainText(next);
  expect(
    (
      await (
        await loginContext.request.get("http://127.0.0.1:3109/api/auth/me")
      ).json()
    ).user.username,
  ).toBe(next);
  const after = await (await page.request.get("/api/state")).json();
  expect(after).toEqual(before);
  for (const identity of [email.toUpperCase(), next.toUpperCase()]) {
    const login = await page.request.post("/api/auth/login", {
      headers,
      data: { identifier: identity, password },
    });
    expect(login.ok()).toBe(true);
    expect((await login.json()).user.id).toBe(owner.id);
  }
  for (const data of [
    { identifier: username, password },
    { identifier: next, password: "wrong" },
    { identifier: "missing_athlete", password },
  ]) {
    const login = await page.request.post("/api/auth/login", { headers, data });
    expect(login.status()).toBe(401);
    expect((await login.json()).error).toBe(
      "Email, username, or password is incorrect.",
    );
  }
  await loginContext.close();
});

test("username uniqueness and validation protect signup and profile edits", async ({
  request,
}) => {
  const username = "unique_" + randomUUID().slice(0, 8);
  const email = username + "@replog.test";
  const owner = (
    await (
      await request.post("/api/auth/signup", {
        headers,
        data: { name: "Owner", email, password, username },
      })
    ).json()
  ).user;
  const duplicate = await request.post("/api/auth/signup", {
    headers,
    data: {
      name: "Duplicate",
      email: "other_" + email,
      password,
      username: username.toUpperCase(),
    },
  });
  expect(duplicate.status()).toBe(400);
  expect((await duplicate.json()).error).toBe(
    "That username is already taken.",
  );
  const other = (
    await (
      await request.post("/api/auth/signup", {
        headers,
        data: { name: "Other", email: "second_" + email, password },
      })
    ).json()
  ).user;
  for (const [value, status] of [
    [username.toUpperCase(), 409],
    ["has spaces", 400],
    ["a@b.test", 400],
    ["ab", 400],
  ] as const) {
    const response = await request.post("/api/auth/profile", {
      headers,
      data: {
        ownerId: other.id,
        name: other.name,
        email: other.email,
        username: value,
      },
    });
    expect(response.status()).toBe(status);
  }
  expect((await (await request.get("/api/auth/me")).json()).user).toEqual(
    other,
  );
  const login = await request.post("/api/auth/login", {
    headers,
    data: { email, password },
  });
  expect((await login.json()).user.id).toBe(owner.id);
  const legacyEdit = await request.post("/api/auth/profile", {
    headers,
    data: { ownerId: owner.id, name: "Renamed", email },
  });
  expect((await legacyEdit.json()).user.username).toBe(username);
});
