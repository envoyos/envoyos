import type { Page } from "@playwright/test"

/**
 * Leaves Home's setup from its last step without setting anything up, which opens the desktop.
 */
export async function finishSetup(page: Page) {
  const steps = page.getByRole("navigation", { name: "Setup steps" })
  await steps.getByRole("button", { name: "Finish", exact: true }).click()
  await page.getByRole("button", { name: "Open Home", exact: true }).click()
}
