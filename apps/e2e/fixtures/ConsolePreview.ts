/**
 * Helpers for Console preview journeys, which reach a state through the preview panel as a reviewer would.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { expect, type Locator, type Page } from "@playwright/test"

/**
 * Opens the preview panel on `section` and returns the panel. Close it with `closePanel` before using the page.
 *
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export async function openPanel(page: Page, section: string): Promise<Locator> {
  await page.getByRole("button", { name: /^Preview controls/ }).click()
  const panel = page.getByRole("dialog", { name: "Preview" })
  await panel.getByRole("navigation", { name: "Preview sections" }).getByRole("button", { name: section, exact: true })
    .click()

  return panel
}

/**
 * Closes the preview panel.
 *
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export async function closePanel(page: Page) {
  const panel = page.getByRole("dialog", { name: "Preview" })
  await panel.getByRole("button", { name: "Close preview controls" }).click()
  await expect(panel).toHaveCount(0)
}

/**
 * Runs the panel action `action` in `section`, then closes the panel. The pill counts the change, so the action has
 * applied when this returns.
 *
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export async function previewAct(page: Page, section: string, action: string) {
  const pill = page.getByRole("button", { name: /^Preview controls/ })
  const before = await pill.textContent()
  const panel = await openPanel(page, section)
  await panel.getByRole("button", { name: action, exact: true }).click()
  await expect(pill).not.toHaveText(before ?? "")
  await closePanel(page)
}
