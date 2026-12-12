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

test("catalog examples stay usable on small screens", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 720 })
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto(kit + "/Workflow")

  const retry = page.getByRole("button", { name: "Retry", exact: true })
  await retry.click()
  await page.keyboard.press("Escape")
  await expect(retry).toBeFocused()
  await retry.click()
  await page.getByLabel("Reason").fill("Storage restored")
  await page.getByRole("button", { name: "Retry run" }).click()
  await expect(page.getByText("Queued")).toBeVisible()

  await page.getByLabel("Theme").selectOption("dark")
  await page.getByRole("link", { name: "States" }).click()
  await expect(page.locator("body")).toHaveJSProperty("scrollWidth", 360)

  await page.getByRole("link", { name: "Navigation" }).click()
  await page.getByRole("button", { name: "Newest" }).click()
  await page.getByRole("menuitem", { name: "Oldest" }).click()
  await expect(page.getByRole("button", { name: "Oldest" })).toBeVisible()

  await page.getByRole("link", { name: "Activity" }).click()
  await expect(page.getByRole("table")).toContainText("Thu39")
  await expect(page.locator("body")).toHaveJSProperty("scrollWidth", 360)
})
