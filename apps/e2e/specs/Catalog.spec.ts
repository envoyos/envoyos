/**
 * The UI kit catalog the edge serves: themes, deep links, search and component pages.
 */
import { expect } from "@playwright/test"

import { previewTest } from "../fixtures/Isolation.ts"
import { origins } from "../fixtures/Origins.ts"
import { policyTest } from "../fixtures/Policy.ts"

// Each test builds its own state, in a preview world, with mocked routes or on a page no other test changes, so the
// file's tests run across workers instead of one after another.
previewTest.describe.configure({ mode: "parallel" })

policyTest("catalog keeps the selected theme across deep links and reloads", async ({ page }) => {
  await page.goto(origins.kit + "/components/button")
  await expect(page).toHaveTitle("Button, UI kit")
  await page.getByLabel("Dark", { exact: true }).click()
  await page.reload()

  await expect(page.locator("html")).toHaveCSS("background-color", "lch(5.52 0.4 272)")
  await expect(page.getByRole("button", { name: "Show code" }).first()).toBeVisible()
  const inset = page.getByRole("main").first()
  await inset.evaluate((element) => element.scrollTop = 200)
  await expect.poll(() => inset.evaluate((element) => element.scrollTop)).toBeGreaterThan(0)
  expect(await page.evaluate(() => window.scrollY)).toBe(0)

  await page.getByRole("button", { name: "Show code" }).first().click()
  await expect(page.getByRole("button", { name: "Hide code" })).toBeVisible()

  await page.getByLabel("Light", { exact: true }).click()
  await expect(page.locator("html")).toHaveCSS("background-color", "lch(97.94 0.5 282)")
})

previewTest("catalog reports a blocked clipboard without claiming success", async ({ page }) => {
  await page.context().grantPermissions([], { origin: origins.kit })
  await page.goto(origins.kit + "/foundations/icons?preview")
  const copy = page.getByRole("button", { name: "Copy code" })

  await copy.click()

  await expect(page.getByText("Couldn’t copy", { exact: true })).toBeVisible()
  await expect(copy).toBeVisible()
})

previewTest("carousel page targets remain distinct after a selection", async ({ page }) => {
  await page.goto(origins.kit + "/components/carousel?preview")
  const tabs = page.getByLabel("Workspaces", { exact: true }).getByRole("tab")

  for (const index of [1, 2, 0]) {
    const tab = tabs.nth(index)

    await tab.click()
    await expect(tab).toHaveAttribute("aria-selected", "true")
  }
})

policyTest("mobile catalog search opens a page and returns focus on Escape", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 720 })
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto(origins.kit + "/components/button")

  const open = page.getByRole("button", { name: "Open navigation" })
  await open.click()
  await page.getByLabel("Search pages").fill("Colors")
  await page.getByRole("link", { name: "Colors", exact: true }).click()

  await expect(page).toHaveURL(origins.kit + "/foundations/colors")
  await expect(page.getByText("Indigo", { exact: true })).toBeVisible()
  await expect(page.locator("body")).toHaveJSProperty("scrollWidth", 360)

  await open.click()
  await page.keyboard.press("Escape")
  await expect(open).toBeFocused()
})
