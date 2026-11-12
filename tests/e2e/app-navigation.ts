import type { Page } from "@playwright/test";

/** Use the current navigation contract while keeping regression tests about their domain. */
export async function visitSection(page: Page, name: string) {
  name = name === "Overview" ? "Home" : name === "Routines" ? "Workout" : name;
  const leaveWorkout = page.getByRole("button", {
    name: "Save and leave workout",
    exact: true,
  });
  if (await leaveWorkout.isVisible()) await leaveWorkout.click();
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
    (await page.locator(".workout-page.focus-mode").isVisible())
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

export async function chooseWorkoutExercise(page: Page, name: string) {
  await page.getByRole("button", { name: /^Choose exercise:/ }).click();
  await page
    .getByRole("button", { name: new RegExp(`^Show ${name}:`) })
    .click();
}

export async function workoutExerciseAction(
  page: Page,
  name: string,
  action: "Swap" | "Remove",
) {
  await page
    .getByRole("button", { name: `${name} exercise options`, exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: `${action} ${name}`, exact: true })
    .click();
}
