/**
 * Console runs, queues, workflows and machine attempts in preview.
 */
import { expect } from "@playwright/test"

import { previewTest } from "../fixtures/Isolation.ts"
import { origins } from "../fixtures/Origins.ts"

// Each test builds its own state, in a preview world, with mocked routes or on a page no other test changes, so the
// file's tests run across workers instead of one after another.
previewTest.describe.configure({ mode: "parallel" })

previewTest(
  "Console preview retries a failed run locally and keeps the mobile inspector within the viewport",
  async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(origins.console + "/runs?preview=household")
    const chart = page.getByRole("region", { name: "Runs by status" })
    await chart.getByRole("button", { name: /failed/i }).click()
    // The household has three failed runs, one of them Journal's event delivery; Drive thumbnails is the newest.
    await expect(page.locator("main tbody tr")).toHaveCount(3)
    await page.locator("main tbody tr [data-record]").first().click()
    const properties = page.getByLabel("Properties", { exact: true })
    await expect(properties.getByRole("link", { name: "View logs" })).toHaveAttribute(
      "href",
      /\/logs\?.*trace=00000004000040008000000000000001/
    )
    await properties.getByRole("button", { name: "Retry run" }).click()
    await page.getByRole("dialog").getByRole("button", { name: "Retry run" }).click()
    // A retry queues a new run that links the failed one.
    await expect(properties).toContainText(/queued/i)
    await expect(properties.getByRole("link", { name: "Parent run" })).toBeVisible()
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
    await page.getByRole("button", { name: "Back" }).click()
    await page.getByRole("button", { name: "Open navigation" }).click()
    await page.getByRole("link", { name: "Apps", exact: true }).click()
    await expect(page.getByRole("heading", { name: "Apps", exact: true })).toBeVisible()
  }
)

previewTest("Console shows a reconciling run as waiting for the owner", async ({ page }) => {
  await page.goto(
    origins.console + "/runs/00000004-0000-4000-8000-000000000004?preview=household"
  )

  const main = page.getByRole("main")

  await expect(main.getByText("Needs your check").first()).toBeVisible()
  await expect(main).toContainText("Check whether the provider finished the Deliver step.")
})

previewTest("a queue row's cancel changes that run alone, and a run opens directly after reload", async ({ page }) => {
  await page.goto(origins.console + "/queues?preview=household")
  const running = page.getByRole("button", { name: "Cancel run Tide mail sync" })
  const queued = page.getByRole("button", { name: "Cancel run Tide people stats" })
  await running.click()
  await page.getByRole("dialog").getByRole("button", { name: "Cancel run", exact: true }).click()
  await expect(page.getByRole("region", { name: "Notifications" })).toContainText("Cancellation requested")
  await expect(running).toHaveCount(0)
  await expect(queued).toBeEnabled()
  await expect(queued).not.toHaveAttribute("data-loading")

  await page.goto(origins.console + "/runs/00000004-0000-4000-8000-000000000005?preview=household")
  await page.reload()
  const properties = page.getByLabel("Properties", { exact: true })
  await expect(properties.getByRole("heading", { name: "Tide people stats" })).toBeVisible()
  await expect(properties.getByRole("button", { name: "Cancel run" })).toBeVisible()
})

previewTest("run cards let you copy an ID and open the run independently", async ({ page }) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"])
  await page.goto(origins.console + "/runs?preview=household")
  const rail = page.getByRole("navigation", { name: "Console", exact: true })
  await expect(rail.getByRole("link", { name: "Automations", exact: true })).toHaveAttribute("aria-current", "page")
  const tabs = page.getByRole("navigation", { name: "Automations pages" })
  await expect(tabs.getByRole("link", { name: "Runs", exact: true })).toHaveAttribute("aria-current", "page")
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
  await page.getByRole("group", { name: "Display properties" }).getByRole("button", { name: "ID", exact: true }).click()
  await page.keyboard.press("Escape")
  // A run lists no trace of its own, so the card's ID link opens the run and the run links its trace.
  const run = "00000004-0000-4000-8000-000000000000"
  const id = page.locator(`main a[title="${run}"]`)
  await id.locator("..").getByRole("button", { name: "Copy ID" }).click()
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(run)
  await expect(page).toHaveURL(/\/runs\?/)
  await id.click()
  await expect(page).toHaveURL(new RegExp("/runs/" + run))
  await page.getByLabel("Properties", { exact: true }).getByRole("link", { name: "View trace" }).click()
  await expect(page).toHaveURL(/\/traces\//)
})

previewTest("sidebar preferences survive reload and workflow details preserve the grid", async ({ page }) => {
  await page.goto(origins.console + "/workflows?preview=household")
  await page.getByRole("button", { name: "Customize sidebar" }).click()
  const customize = page.getByRole("dialog")
  await customize.getByRole("button", { name: /^Tools/ }).click()
  // The section below still slides over this row for a moment after it opens, and can take the press.
  await expect(async () => {
    await customize.getByRole("button", { name: "Hide Files and backups" }).click({ timeout: 1000 })
    await expect(customize.getByRole("button", { name: "Show Files and backups" })).toBeVisible({ timeout: 1000 })
  }).toPass()
  await page.getByRole("button", { name: "Done" }).click()
  await page.reload()

  const rail = page.getByRole("navigation", { name: "Console", exact: true })
  await expect(rail).toBeVisible()
  await expect(rail.getByRole("link", { name: "Apps", exact: true })).toBeVisible()
  await expect(rail.getByRole("link", { name: "Files and backups", exact: true })).toHaveCount(0)
  await rail.getByRole("link", { name: "Connections" }).click()
  await page.getByRole("navigation", { name: "Connections pages" }).getByRole("link", { name: "Webhooks" }).click()
  await expect(page).toHaveURL(/webhooks\?/)
  await page.goBack()
  await page.goBack()
  await expect(page).toHaveURL(/workflows\?/)
  await page.getByRole("link", { name: "Settings", exact: true }).click()
  const settings = page.getByRole("navigation", { name: "Settings", exact: true })
  await expect(settings.getByRole("link", { name: "General", exact: true })).toBeVisible()
  await settings.getByRole("link", { name: "Domains", exact: true }).click()
  await expect(page).toHaveURL(/area=domains/)
  await page.getByRole("link", { name: "Back to Console" }).click()
  await expect(page).toHaveURL(/workflows\?/)
  await expect(rail.getByRole("link", { name: "Apps", exact: true })).toBeVisible()

  const cards = page.locator("[data-record]")
  await expect(cards.last()).toBeVisible()
  const position = await cards.last().boundingBox()
  await cards.first().click()
  await expect(page).toHaveURL(/workflows\/system\/search\.repair\?/)
  await expect(page.getByRole("heading", { name: "Recent runs" })).toBeVisible()
  await expect(page.locator("main [inert] a[href^=\"/workflows/\"]").first()).toHaveCSS("visibility", "hidden")
  await page.keyboard.press("Escape")
  await expect(cards.first()).toBeFocused()
  await expect.poll(() => cards.last().boundingBox()).toEqual(position)
})

previewTest("machine attempts link to the run and preserve preview on reload", async ({ page }) => {
  await page.goto(origins.console + "/machines?preview=household")
  await page.getByRole("link", { name: /vps-primary/ }).click()
  await expect(page).toHaveURL(/machines\/00000010-0000-4000-8000-000000000000\?/)
  await page.getByRole("button", { name: "Edit machine name and icon" }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("Display name").fill("Build worker")
  await dialog.getByRole("button", { name: "Cloud" }).click()
  await dialog.getByRole("button", { name: "Save" }).click()
  await expect(page.getByRole("heading", { name: "Build worker" }).last()).toBeVisible()
  await page.reload()

  const properties = page.getByLabel("Properties", { exact: true })
  await expect(properties.getByRole("heading", { name: "Build worker" })).toBeVisible()
  await expect(properties.getByText("Runs at once", { exact: true }).locator("..")).toContainText("1 job of 2")
  // The machine works for Drive; its newest attempt is Drive's failed thumbnails run.
  await properties.getByRole("link", { name: /Drive thumbnails/ }).first().click()
  await expect(page).toHaveURL(/runs\/00000004-0000-4000-8000-000000000001\?.*preview/)
  await expect(properties.getByRole("link", { name: "View workflow" })).toBeVisible()

  await page.goBack()
  await expect(properties.getByText("Recent jobs")).toBeVisible()
})

previewTest("returns focus after retrying a run", async ({ page }) => {
  // Drive thumbnails, the household's newest failed run.
  await page.goto(
    origins.console + "/runs/00000004-0000-4000-8000-000000000001?preview=household"
  )
  const retry = page.getByLabel("Properties", { exact: true }).getByRole("button", { name: "Retry run" })
  await retry.click()
  await page.getByRole("dialog").getByRole("button", { name: "Retry run" }).click()
  await expect(page.getByRole("dialog")).toHaveCount(0)

  // The retry starts a new run and opens it, so focus lands on the new run's name rather than the page.
  const properties = page.getByLabel("Properties", { exact: true })
  await expect(properties.getByRole("link", { name: "Parent run" })).toBeVisible()
  await expect(properties.getByRole("heading", { level: 1 })).toBeFocused()
})
