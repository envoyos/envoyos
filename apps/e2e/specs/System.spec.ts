import { expect, test } from "@playwright/test"

import { origins } from "../fixtures/Origins.ts"

const home = origins.api.replace("api.", "")
const kit = origins.api.replace("api.", "ui.")

test("launcher, motion and keyboard navigation survive refresh", async ({ page }) => {
  await page.goto(home)
  await expect(page.locator("time")).toBeVisible()
  await page.getByRole("button", { name: "Pause motion" }).click()
  await page.reload()
  await expect(page.getByRole("button", { name: "Resume motion" })).toBeVisible()

  await page.getByRole("button", { name: "Open" }).click()
  await page.getByRole("textbox").fill("kit")
  await page.getByRole("link", { name: "UI kit" }).click()
  await expect(page).toHaveURL(kit + "/")
})

test("catalog keeps the selected theme across deep links and reloads", async ({ page }) => {
  await page.goto(kit + "/components/button")
  await page.getByLabel("Dark", { exact: true }).click()
  await page.reload()

  await expect(page.locator("html")).toHaveCSS("background-color", "rgb(14, 14, 16)")
  await page.getByRole("button", { name: "Show code" }).first().click()
  await expect(page.getByRole("button", { name: "Hide code" })).toBeVisible()

  await page.getByLabel("Light", { exact: true }).click()
  await expect(page.locator("html")).toHaveCSS("background-color", "rgb(255, 255, 255)")
})

test("mobile catalog search opens a page and returns focus on Escape", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 720 })
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto(kit + "/components/button")

  const open = page.getByRole("button", { name: "Open navigation" })
  await open.click()
  await page.getByLabel("Search pages").fill("Colors")
  await page.getByRole("link", { name: "Colors", exact: true }).click()

  await expect(page).toHaveURL(kit + "/foundations/colors")
  await expect(page.getByText("Indigo", { exact: true })).toBeVisible()
  await expect(page.locator("body")).toHaveJSProperty("scrollWidth", 360)

  await open.click()
  await page.keyboard.press("Escape")
  await expect(open).toBeFocused()
})
