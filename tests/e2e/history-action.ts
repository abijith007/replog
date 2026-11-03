import type { Page } from "@playwright/test";

export async function historyAction(page: Page, name: string) {
  const action = page.getByRole("button", { name, exact: true });
  if (!(await action.isVisible()))
    await page
      .getByRole("button", { name: "More history actions", exact: true })
      .click();
  await page.getByRole("button", { name, exact: true }).click();
}
