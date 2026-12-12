import { expect, test } from "@playwright/test"

import { origins } from "../fixtures/Origins.ts"

const home = origins.api.replace("api.", "")
const kit = origins.api.replace("api.", "ui.")

test("launcher supports keyboard navigation and app filtering", async ({ page }) => {
  await page.goto(home)
  await expect(page.locator("time")).toBeVisible()
  await page.getByRole("button", { name: "Open" }).click()
  await page.keyboard.press("ArrowDown")
  await expect(page.getByRole("dialog").getByRole("link", { name: "UI kit" })).toBeFocused()
  await page.keyboard.press("ArrowUp")
  await expect(page.getByRole("textbox")).toBeFocused()
  await page.getByRole("textbox").fill("kit")
  await page.getByRole("dialog").getByRole("link", { name: "UI kit" }).click()
  await expect(page).toHaveURL(kit + "/")
})

test("catalog keeps the selected theme across deep links and reloads", async ({ page }) => {
  await page.goto(kit + "/components/button")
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

test("catalog reports a blocked clipboard without claiming success", async ({ page }) => {
  await page.context().grantPermissions([], { origin: kit })
  await page.goto(kit + "/foundations/icons?preview")
  const copy = page.getByRole("button", { name: "Copy code" })

  await copy.click()

  await expect(page.getByText("Couldn’t copy", { exact: true })).toBeVisible()
  await expect(copy).toBeVisible()
})

test("carousel page targets remain distinct after a selection", async ({ page }) => {
  await page.goto(kit + "/components/carousel?preview")
  const tabs = page.getByLabel("Workspaces", { exact: true }).getByRole("tab")

  for (const index of [1, 2, 0]) {
    const tab = tabs.nth(index)

    await tab.click()
    await expect(tab).toHaveAttribute("aria-selected", "true")
  }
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

  const auth = origins.api.replace("api.", "auth.")
  const share = origins.api.replace("api.", "share.")

  await page.goto(auth + "/?preview")
  await expect(page.getByText("Manage owner access")).toBeHidden()
  const track = page.getByRole("radiogroup", { name: "Theme" })
  expect(await track.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
  await page.getByRole("button", { name: "Sign in with passkey" }).click()
  await expect(page.getByRole("status")).toHaveText("Signed in.")

  await page.keyboard.press("Control+.")
  await page.getByRole("link", { name: "Recovery codes" }).click()
  await expect(page.locator("#codes")).not.toBeEmpty()
  await page.goto(auth + "/")
  await expect(page.locator("#codes")).not.toBeEmpty()
  await page.goto(auth + "/?preview=off")
  await expect(page.locator("#login")).toBeVisible()
  await expect(page.getByRole("button", { name: "Preview controls" })).toHaveCount(0)

  await page.goto(share + "/?preview")
  await page.getByRole("button", { name: "Open shared item" }).click()
  await expect(page).toHaveURL(share + "/?preview=file")
  await page.reload()
  await expect(page.getByText("Project notes.txt")).toBeVisible()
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

test("Console preview retries a failed run locally and keeps the mobile inspector within the viewport", async ({ page }) => {
  const requests: Array<string> = []
  page.on("request", (request) => {
    if (request.url().startsWith(origins.api)) requests.push(request.url())
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(origins.api.replace("api.", "console.") + "/runs?preview")
  await page.locator("[data-record]").filter({ hasText: /failed/i }).first().click()
  const properties = page.getByLabel("Properties", { exact: true })
  await properties.getByRole("button", { name: "Retry run" }).click()
  await page.getByRole("dialog").getByRole("button", { name: "Retry run" }).click()
  await expect(properties).toContainText(/completed/i)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await page.getByRole("button", { name: "Close properties" }).click()
  await page.getByRole("button", { name: "Open navigation" }).click()
  await page.getByRole("link", { name: "Applications", exact: true }).click()
  await expect(page.getByRole("heading", { name: "Applications", exact: true })).toBeVisible()
  expect(requests).toEqual([])
})

test("reviewing event deliveries does not replay the event until confirmed", async ({ page }) => {
  await page.goto(origins.api.replace("api.", "console.") + "/events?preview")
  await page.locator("[data-record]").first().click()
  await page.getByRole("button", { name: "Replay event" }).click()

  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("Reason for retry").fill("Review failed sync")
  await dialog.getByRole("button", { name: "Review deliveries" }).click()

  await expect(dialog.getByText("Retry deliveries for Search index")).toBeVisible()
  await expect(page.getByText("Preview updated")).toHaveCount(0)

  await dialog.getByRole("button", { name: "Replay event" }).click()
  await expect(page.getByText("Preview updated")).toBeVisible()
})

test("Console keeps empty artwork bounded and filters inbox messages in place", async ({ page }) => {
  const consoleOrigin = origins.api.replace("api.", "console.")
  await page.goto(consoleOrigin + "/inbox?preview=empty")
  await expect(page.getByRole("heading", { name: "Inbox zero" })).toBeInViewport()
  const illustration = page.locator("main section svg[viewBox=\"0 0 96 96\"]")
  await expect(illustration).toBeVisible()
  expect((await illustration.boundingBox())!.width).toBeLessThanOrEqual(100)

  await page.goto(consoleOrigin + "/inbox?preview")
  await page.getByRole("button", { name: "Collapse sidebar" }).click()
  await page.reload()
  await expect(page.getByRole("button", { name: "Expand sidebar" })).toBeVisible()
  await page.getByRole("button", { name: "Add filter" }).click()
  await page.getByRole("menuitem", { name: "Status" }).hover()
  await page.getByRole("menuitemradio", { name: "Read", exact: true }).click()
  await expect(page.locator("summary[data-record]").filter({ hasText: "Account sync failed" })).toBeHidden()
  await page.getByRole("button", { name: "Remove Status filter" }).click()
  await expect(page.locator("summary[data-record]").filter({ hasText: "Account sync failed" })).toBeVisible()
})

test("a trace keeps span details available when zoomed", async ({ page }) => {
  await page.goto(origins.api.replace("api.", "console.") + "/traces?preview")
  await page.locator("[data-record]").first().click()
  const waterfall = page.getByRole("region", { name: "Trace waterfall" })
  await waterfall.getByRole("button", { name: "Zoom in" }).click()
  await waterfall.getByRole("button", { name: /Read account/ }).click()
  await expect(waterfall.getByText(/totalMs 19/)).toBeVisible()
  await waterfall.getByRole("button", { name: "Fit width" }).click()
  await expect(waterfall.getByRole("button", { name: /Read account/ })).toHaveAttribute("aria-pressed", "true")
})

test("application links survive reload and command search keeps its height", async ({ page }) => {
  const consoleOrigin = origins.api.replace("api.", "console.")
  await page.goto(consoleOrigin + "/applications?preview")
  await page.locator("[data-record]").filter({ hasText: "Tide" }).click()
  await expect(page).toHaveURL(/applications\/tide\?/)
  await page.reload()
  const app = page.getByRole("article")
  await expect(app.getByText("account.expired")).toBeVisible()
  await expect(app.getByText("Index documents")).toHaveCount(0)

  await page.keyboard.press("ControlOrMeta+k")
  const dialog = page.getByRole("dialog", { name: "Open", exact: true })
  await expect(dialog).toBeVisible()
  const size = await dialog.boundingBox()
  await dialog.getByRole("textbox").fill("zzzz")
  await expect(dialog.getByRole("status")).toBeVisible()
  expect(await dialog.boundingBox()).toEqual(size)
  await page.keyboard.press("Escape")
  await app.getByText("account.expired").click()
  await expect(page).toHaveURL(/events\?.*id=event-0/)
})
