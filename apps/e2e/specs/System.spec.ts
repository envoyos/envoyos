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
  await page.keyboard.press("ArrowDown")
  await expect(page.getByRole("link", { name: "UI kit" })).toBeFocused()
  await page.keyboard.press("ArrowUp")
  await expect(page.getByRole("textbox")).toBeFocused()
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

test("screen previews are linkable and cannot submit live operations", async ({ page }) => {
  const requests: Array<string> = []

  page.on("request", (request) => {
    if (request.method() !== "GET" || request.url().includes("/identity/")) requests.push(request.url())
  })

  await page.goto(kit + "/?preview=auth")
  await expect(page.getByRole("button", { name: "Sign out" })).toBeHidden()
  await expect(page.locator("select[aria-label='Preview screen'] option[value^='product/']")).toHaveCount(0)
  await page.getByRole("button", { name: "Sign in", exact: true }).click()
  await expect(page.getByRole("status")).toHaveText("Signed in.")

  await page.getByLabel("Preview screen").selectOption("share")
  await page.getByRole("button", { name: "Open shared item" }).click()
  await expect(page).toHaveURL(kit + "/?preview=file")
  await page.reload()
  await expect(page.getByText("Lake at dawn.txt")).toBeVisible()
  expect(requests).toEqual([])
})

test("a failed workflow keeps its identifier readable and restores keyboard focus", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 720 })
  await page.goto(kit + "/components/workflow?preview")

  const retry = page.getByRole("button", { name: "Retry", exact: true })
  await retry.focus()
  await retry.press("Enter")
  await expect(page.getByRole("dialog")).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(retry).toBeFocused()
  await expect(page.locator("body")).toHaveJSProperty("scrollWidth", 360)
  await retry.click()
  await page.getByRole("button", { name: "Retry run" }).click()
  await expect(page.getByRole("main").getByRole("status")).toContainText("Retry queued")
})
