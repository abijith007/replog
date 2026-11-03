import type { Page } from "@playwright/test";

/** Use the current navigation contract while keeping regression tests about their domain. */
export async function visitSection(page: Page, name: string) {
  await page
    .getByRole("button", { name: "Open settings", exact: true })
    .waitFor({ state: "visible" });
  const mobile = await page.evaluate(
    () => matchMedia("(max-width:760px)").matches,
  );
  if (!mobile) {
    await page
      .locator("#main-navigation")
      .getByRole("button", { name, exact: true })
      .click();
    return;
  }
  const tabs = page.locator(".bottom-nav");
  if (name === "Overview" || name === "Home") {
    await tabs.getByRole("button", { name: "Home", exact: true }).click();
    return;
  }
  if (name === "Workout") {
    await tabs.getByRole("button", { name: "Workout", exact: true }).click();
    return;
  }
  if (name === "Profile") {
    await tabs.getByRole("button", { name: "Profile", exact: true }).click();
    return;
  }
  if (name === "History" || name === "Progress") {
    await tabs.getByRole("button", { name, exact: true }).click();
    return;
  }
  await page
    .getByRole("button", { name: "Open navigation", exact: true })
    .click();
  await page
    .locator("#main-navigation")
    .getByRole("button", { name, exact: true })
    .click();
}

export async function workoutControl(page: Page, name: string) {
  if (
    name === "Focus mode" &&
    (await page.locator(".focus-exercise-picker").isVisible())
  )
    return;
  const button = page.getByRole("button", { name, exact: true });
  if (await button.isVisible()) {
    await button.click();
    return;
  }
  await page
    .getByRole("button", { name: "Workout controls", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", {
      name: name === "Focus mode" ? "Focus on one exercise" : name,
      exact: true,
    })
    .click();
}
