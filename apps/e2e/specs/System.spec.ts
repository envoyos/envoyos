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
  const chart = page.getByRole("region", { name: "Runs by status" })
  await chart.getByRole("button", { name: /failed/i }).click()
  await expect(page.locator("main tbody tr")).toHaveCount(1)
  await page.locator("main tbody tr [data-record]").first().click()
  const properties = page.getByLabel("Properties", { exact: true })
  await properties.getByRole("button", { name: "Retry run" }).click()
  await page.getByRole("dialog").getByRole("button", { name: "Retry run" }).click()
  await expect(properties).toContainText(/completed/i)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await properties.getByRole("button", { name: "Back" }).click()
  await page.getByRole("button", { name: "Open navigation" }).click()
  await page.getByRole("button", { name: "Platform", exact: true }).click()
  await page.getByRole("link", { name: "Applications", exact: true }).click()
  await expect(page.getByRole("heading", { name: "Applications", exact: true })).toBeVisible()
  expect(requests).toEqual([])
})

test("run cards let you copy an ID and follow a trace independently", async ({ page }) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"])
  await page.goto(origins.api.replace("api.", "console.") + "/runs?preview")
  await page.getByRole("button", { name: "Display options" }).click()
  const layouts = page.getByRole("group", { name: "Layout" })
  await expect(layouts.getByRole("button", { name: "Table" })).toHaveAttribute("aria-pressed", "true")
  await layouts.getByRole("button", { name: "Timeline" }).click()
  await page.reload()
  await page.getByRole("button", { name: "Display options" }).click()
  await expect(layouts.getByRole("button", { name: "Timeline" })).toHaveAttribute("aria-pressed", "true")
  await page.getByRole("button", { name: "Reset to default" }).click()
  await expect(page.locator("main table")).toBeVisible()
  await layouts.getByRole("button", { name: "Board" }).click()
  const properties = page.getByRole("group", { name: "Display properties" })
  for (const name of ["ID", "Trace"]) {
    await properties.getByRole("button", { name, exact: true }).click()
  }
  await page.keyboard.press("Escape")
  const id = page.locator("main a[title=\"run-8241\"]")
  await id.locator("..").getByRole("button", { name: "Copy ID" }).click()
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe("run-8241")
  await expect(page).toHaveURL(/\/runs\?/)
  await page.locator("main a[href^=\"/traces/\"]").first().click()
  await expect(page).toHaveURL(/\/traces\//)
})

test("reviewing event deliveries does not replay the event until confirmed", async ({ page }) => {
  await page.goto(origins.api.replace("api.", "console.") + "/events?preview")
  await page.locator("tbody [data-record]").first().click()
  await page.getByRole("button", { name: "Replay event" }).click()

  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("Reason for retry").fill("Review failed sync")
  await dialog.getByRole("button", { name: "Review deliveries" }).click()

  await expect(dialog.getByText("Retry deliveries for Search index")).toBeVisible()
  await expect(page.getByText("Change saved")).toHaveCount(0)

  await dialog.getByRole("button", { name: "Replay event" }).click()
  await expect(page.getByText("Change saved")).toBeVisible()
})

test("Console keeps empty artwork bounded and filters inbox messages in place", async ({ page }) => {
  const consoleOrigin = origins.api.replace("api.", "console.")
  await page.goto(consoleOrigin + "/inbox?preview=empty")
  await expect(page.getByRole("heading", { name: "Inbox zero" })).toBeInViewport()
  const illustration = page.locator("main section svg[viewBox=\"0 0 96 96\"]")
  await expect(illustration).toBeVisible()
  expect((await illustration.boundingBox())!.width).toBeLessThanOrEqual(100)

  await page.goto(consoleOrigin + "/inbox?preview")
  await page.getByRole("button", { name: "Display options" }).click()
  await expect(page.getByRole("button", { name: "Table", exact: true })).toHaveAttribute("aria-pressed", "true")
  await page.keyboard.press("Escape")
  await page.getByRole("button", { name: "Collapse sidebar" }).click()
  await page.reload()
  await expect(page.getByRole("button", { name: "Expand sidebar" })).toBeVisible()
  await page.getByRole("button", { name: "Add filter" }).click()
  await page.getByRole("menuitem", { name: "Status" }).hover()
  await page.getByRole("menuitemcheckbox", { name: "Read", exact: true }).click()
  await page.getByRole("menuitemcheckbox", { name: "Unread", exact: true }).click()
  await expect(page.getByRole("button", { name: "Edit Status filter" })).toHaveText("2 statuses")
  await page.getByRole("menuitemcheckbox", { name: "Unread", exact: true }).click()
  await page.keyboard.press("Escape")
  await page.keyboard.press("Escape")
  await expect(page.locator("[data-record]").filter({ hasText: "Account sync failed" })).toBeHidden()
  await page.getByRole("button", { name: "Remove Status filter" }).click()
  const notice = page.locator("[data-record]").filter({ hasText: "Account sync failed" })
  await notice.click()
  const row = page.getByRole("row").filter({ has: notice })
  await expect(row.getByText("Read", { exact: true })).toBeVisible()
  await expect(row.getByRole("link", { name: "Tide" })).toHaveAttribute("href", /applications\/tide/)
  await page.getByRole("button", { name: "Columns" }).click()
  await page.getByRole("menuitemcheckbox", { name: "ID", exact: true }).click()
  await expect(row.getByRole("link", { name: "notice-0" })).toHaveAttribute("href", /runs\/run-8241/)
  await expect(row.getByRole("button", { name: "Copy ID" })).toBeVisible()
  await expect(page).not.toHaveURL(/id=notice/)
})

test("a trace keeps span details available when zoomed", async ({ page }) => {
  await page.goto(origins.api.replace("api.", "console.") + "/traces?preview")
  const chart = page.getByRole("region", { name: "Signal distribution" })
  await expect(page.locator("[data-record]").first()).toBeVisible()
  const count = await page.locator("[data-record]").count()
  await chart.getByRole("button").first().click()
  expect(await page.locator("[data-record]").count()).toBeLessThan(count)
  await chart.getByText("Clear range").click()
  await page.locator("[data-record]").first().click()
  const waterfall = page.getByRole("region", { name: "Trace waterfall" })
  await waterfall.getByRole("button", { name: "Zoom in" }).click()
  await waterfall.getByRole("button", { name: /Read account/ }).click()
  await expect(waterfall.getByText("19 ms", { exact: true })).toBeVisible()
  await waterfall.getByRole("button", { name: "Fit width" }).click()
  await expect(page).toHaveURL(/traces\/[a-f0-9]+\?.*span=span-2/)
  await page.reload()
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

test("sidebar preferences survive reload and workflow details preserve the grid", async ({ page }) => {
  await page.goto(origins.api.replace("api.", "console.") + "/workflows?preview")
  await page.getByRole("button", { name: "Customize sidebar" }).click()
  const customize = page.getByRole("dialog")
  await customize.getByRole("button", { name: /^Platform/ }).click()
  await customize.getByRole("button", { name: "Hide Deployments" }).click()
  await page.getByRole("button", { name: "Done" }).click()
  await page.reload()

  const rail = page.getByRole("navigation", { name: "Console", exact: true })
  await expect(rail).toBeVisible()
  await rail.getByRole("button", { name: "Platform", exact: true }).click()
  await expect(rail.getByRole("link", { name: "Applications" })).toBeVisible()
  await expect(rail.getByRole("link", { name: "Deployments" })).toHaveCount(0)
  await rail.getByRole("button", { name: "Settings", exact: true }).click()
  await expect(rail.getByRole("link", { name: "Delivery rules" })).toBeVisible()

  const cards = page.locator("[data-record]")
  await expect(cards.last()).toBeVisible()
  const position = await cards.last().boundingBox()
  await cards.first().click()
  await expect(page).toHaveURL(/workflows\/Sync%20account\?/)
  await expect(page.getByRole("heading", { name: "Recent runs" })).toBeVisible()
  await expect(page.locator("main [inert] a[href^=\"/applications/\"]").first()).toHaveCSS("visibility", "hidden")
  await page.keyboard.press("Escape")
  await expect(cards.first()).toBeFocused()
  expect(await cards.last().boundingBox()).toEqual(position)
})

test("machine attempts link to the run and preserve preview on reload", async ({ page }) => {
  await page.goto(origins.api.replace("api.", "console.") + "/machines?preview")
  await page.getByRole("link", { name: /vps-primary/ }).click()
  await expect(page).toHaveURL(/machines\/worker-1\?/)
  await page.getByRole("button", { name: "Edit machine name and icon" }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("Display name").fill("Build worker")
  await dialog.getByRole("button", { name: "Cloud" }).click()
  await dialog.getByRole("button", { name: "Save" }).click()
  await expect(page.getByRole("heading", { name: "Build worker" }).last()).toBeVisible()
  await page.reload()

  const properties = page.getByLabel("Properties", { exact: true })
  await expect(properties.getByRole("heading", { name: "Build worker" })).toBeVisible()
  await expect(properties.getByText("Eligible").locator("..")).toContainText("3")
  await properties.getByRole("link", { name: /Verify checksums/ }).first().click()
  await expect(page).toHaveURL(/runs\/run-8236\?.*preview/)
  await expect(properties.getByRole("link", { name: "View workflow" })).toBeVisible()

  await page.goBack()
  await expect(properties.getByText("Recent attempts")).toBeVisible()
})

test("Tide client preview shows the token once and allows revocation", async ({ page }) => {
  await page.goto(origins.api.replace("api.", "console.") + "/mcp?preview")
  const create = page.getByRole("button", { name: "New Tide client" })
  await create.click()
  await page.getByLabel("Client name").fill("Weekly review")
  await page.getByRole("button", { name: "Access, Read only" }).click()
  await page.getByRole("menuitemradio", { name: "Read and write" }).click()
  await page.getByRole("button", { name: "Create client" }).click()
  await expect(page.getByLabel("Bearer token")).toHaveValue("preview-only")
  await page.getByRole("button", { name: "Done" }).click()
  await create.click()
  await expect(page.getByLabel("Client name")).toHaveValue("")
  await expect(page.getByLabel("Bearer token")).toHaveCount(0)
  await page.getByRole("button", { name: "Cancel" }).click()
  await page.getByRole("link", { name: /Weekly review/ }).click()
  await page.getByRole("button", { name: "Revoke client" }).click()
  await page.getByRole("dialog").getByRole("button", { name: "Revoke client" }).click()
  await expect(page.getByRole("button", { name: "Revoke client" })).toHaveCount(0)
})
