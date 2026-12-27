/**
 * Console activity: audit records, event deliveries, the inbox, usage, provider checks and traces.
 */
import { expect } from "@playwright/test"

import { previewTest } from "../fixtures/Isolation.ts"
import { origins } from "../fixtures/Origins.ts"

// Each test builds its own state, in a preview world, with mocked routes or on a page no other test changes, so the
// file's tests run across workers instead of one after another.
previewTest.describe.configure({ mode: "parallel" })

previewTest("Console reaches older audit records and events after local expansion", async ({ page }) => {
  const next = page.getByRole("link", { name: "Next page" })

  // Heavy holds 1,000 audit records in pages of 50 and 2,000 events in pages of 100, newest first.
  await page.goto(origins.console + "/audit?preview=heavy")
  await next.click()
  await expect(page).toHaveURL(/before=00000027-0000-4000-8000-000000000031/)
  await next.click()
  await expect(page).toHaveURL(/before=00000027-0000-4000-8000-000000000063/)
  await page.goto(origins.console + "/audit?preview=heavy&before=00000027-0000-4000-8000-000000000383")
  await next.click()
  await expect(page).toHaveURL(/before=00000027-0000-4000-8000-0000000003b5/)
  await expect(page.locator("[data-record]")).toHaveCount(50)
  await expect(next).toBeHidden()

  const timeline = page.getByRole("region", { name: "Timeline" })
  const events = timeline.getByRole("button", { name: / \d+,/, expanded: false })
  await page.goto(origins.console + "/activity?preview=heavy")
  await page.getByRole("button", { name: "Show more" }).click()
  await next.click()
  await expect(page).toHaveURL(/before=00000020-0000-4000-8000-000000000063/)
  await expect(events).toHaveCount(50)
  await page.goto(origins.console + "/activity?preview=heavy&before=00000020-0000-4000-8000-00000000076b")
  await page.getByRole("button", { name: "Show more" }).click()
  await expect(events).toHaveCount(100)
  await expect(next).toBeHidden()
})

previewTest("an event with a failed delivery is sent again only after confirming", async ({ page }) => {
  // An older page of the household's activity, after its tenth event.
  const before = "00000020-0000-4000-8000-000000000009"
  await page.goto(origins.console + "/activity?preview=household&before=" + before)
  await page.getByRole("button", { name: "Display options" }).click()
  await page.getByRole("button", { name: "ID", exact: true }).click()
  await page.keyboard.press("Escape")
  await page.getByRole("button", { name: /^Storage upload completed, /, expanded: false }).first().click()
  await page.getByRole("link", { name: "00000020-0000-4000-8000-00000000000b", exact: true }).click()
  await expect(page).toHaveURL(new RegExp("before=" + before))
  await expect(page.getByRole("heading", { name: "Storage upload completed" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Send again" })).toHaveCount(0)

  await page.goto(origins.console + "/events?preview=household&id=00000020-0000-4000-8000-000000000000")
  await page.getByRole("button", { name: "Send again" }).click()

  const dialog = page.getByRole("dialog")
  await expect(dialog).toContainText("goes to Inbox again")
  await expect(page.getByText("Event sent again")).toHaveCount(0)

  await dialog.getByRole("button", { name: "Send again" }).click()
  await expect(page.getByRole("region", { name: "Notifications" })).toContainText("Event sent again")
  await expect(page.getByRole("button", { name: "Send again" })).toHaveCount(0)
})

previewTest("Console keeps empty artwork bounded and filters inbox messages in place", async ({ page }) => {
  await page.goto(origins.console + "/inbox?preview=fresh")
  await expect(page.getByRole("heading", { name: "Your inbox is empty" })).toBeInViewport()
  const illustration = page.locator("main section svg[viewBox=\"0 0 96 96\"]")
  await expect(illustration).toBeVisible()
  expect((await illustration.boundingBox())!.width).toBeLessThanOrEqual(100)

  await page.goto(origins.console + "/inbox?preview=household")
  await page.getByRole("button", { name: "Display options" }).click()
  await expect(page.getByRole("button", { name: "Table", exact: true })).toHaveAttribute("aria-pressed", "true")
  await page.keyboard.press("Escape")
  const edge = page.locator("[data-slot=\"sidebar-edge\"]")
  const bounds = await edge.boundingBox()
  if (!bounds) throw new Error("Missing sidebar edge")
  await page.mouse.move(bounds.x + bounds.width / 2, 160)
  await page.mouse.down()
  await page.mouse.move(45, 160, { steps: 6 })
  await page.mouse.up()
  await expect(page.getByRole("navigation", { name: "Console", exact: true })).toBeHidden()
  await page.reload()
  await expect(page.getByRole("button", { name: "Expand sidebar" })).toBeVisible()
  await expect(page.locator("main")).toHaveCSS("margin-left", "8px")
  await page.mouse.move(2, 160)
  await page.mouse.down()
  await page.mouse.move(210, 160, { steps: 6 })
  await page.mouse.up()
  await expect(page.getByRole("button", { name: "Collapse sidebar" })).toBeVisible()
  await page.getByRole("button", { name: "Add filter" }).click()
  await page.getByRole("menuitem", { name: "Status" }).hover()
  await page.getByRole("menuitemcheckbox", { name: "Read", exact: true }).click()
  await page.getByRole("menuitemcheckbox", { name: "Unread", exact: true }).click()
  await expect(page.getByRole("button", { name: "Edit Status filter" })).toHaveText("2 statuses")
  await page.getByRole("menuitemcheckbox", { name: "Unread", exact: true }).click()
  await page.keyboard.press("Escape")
  await page.keyboard.press("Escape")
  // The newest message is unread: Drive's failed thumbnails run.
  const row = page.getByRole("row").filter({ hasText: "A run failed" }).filter({
    has: page.getByRole("link", { name: "Drive", exact: true })
  })
  const notice = row.locator("[data-record]")
  const run = /runs\/00000004-0000-4000-8000-000000000001/
  await expect(row).toBeHidden()
  await page.getByRole("button", { name: "Remove Status filter" }).click()
  await notice.click()
  const message = page.getByRole("dialog", { name: "A run failed" })
  await expect(message.getByRole("link", { name: "View run" })).toHaveAttribute("href", run)
  await page.keyboard.press("Escape")
  await expect(row.getByText("Read", { exact: true })).toBeVisible()
  await expect(row.getByRole("link", { name: "Drive" })).toHaveAttribute("href", /applications\/drive/)
  await page.getByRole("button", { name: "Display options" }).click()
  await page.getByRole("button", { name: "ID", exact: true }).click()
  await page.keyboard.press("Escape")
  await expect(row.getByRole("link", { name: "00000005-0000-4000-8000-000000000000" })).toHaveAttribute("href", run)
  await expect(row.getByRole("button", { name: "Copy ID" })).toBeVisible()
  await expect(page).not.toHaveURL(/id=00000005/)

  await page.goto(origins.console + "/inbox?preview=household&id=00000005-0000-4000-8000-000000000004")
  const review = page.getByRole("dialog", { name: "Review Drive access" })
  const history = review.getByRole("button", { name: "Delivery history" })
  await expect(history).toHaveAttribute("aria-expanded", "false")
  await history.click()
  await expect(review.getByRole("list", { name: "Delivery history" })).toBeVisible()

  await page.goto(origins.console + "/inbox?preview=household&id=missing")
  await expect(page.getByText("This message is outside the current page.", { exact: false })).toBeVisible()
  await page.getByRole("link", { name: "Clear selection" }).click()
  await expect(page).not.toHaveURL(/id=missing/)
})

previewTest("Console scopes the usage breakdown to the selected application", async ({ page }) => {
  await page.goto(origins.console + "/applications/tide?preview=household")
  await page.getByRole("article").getByRole("link", { name: "Intelligence", exact: true }).click()
  await expect(page.getByRole("link", { name: "Manage access" })).toHaveAttribute(
    "href",
    // Model access names an installed app by its installation id.
    /ai-access.*app=c1a7e0b2-3d4f-4a5b-8c6d-7e8f9a0b1c2d/
  )
  await page.getByRole("link", { name: "View usage breakdown" }).click()
  await expect(page.getByRole("region", { name: "Daily usage" })).toBeVisible()
  await expect(page.getByRole("table")).toContainText("Tide")
  await expect(page.getByRole("table")).not.toContainText("Drive")
  await page.getByRole("button", { name: "Group by, Application" }).click()
  await page.getByRole("menuitemradio", { name: "Role" }).click()
  await expect(page.getByRole("table")).toContainText("Drafting")
  await expect(page.getByRole("table")).toContainText("Classification")
  await page.getByRole("button", { name: /^Tokens / }).click()
  await page.getByRole("button", { name: "Remove application filter, Tide" }).click()
  await expect(page.getByRole("table", { name: "Tokens by role" })).toBeVisible()
  await expect(page.getByRole("button", { name: /^Tokens / })).toHaveAttribute("aria-pressed", "true")

  await page.getByRole("button", { name: "Filters", exact: true }).click()
  const application = page.getByRole("menuitem", { name: "Application", exact: true })
  const role = page.getByRole("menuitem", { name: "Role", exact: true })
  const position = await role.evaluate((item: HTMLElement) => item.offsetTop)

  await application.hover()
  await expect(application).toHaveAttribute("aria-expanded", "true")
  await expect(role).toHaveJSProperty("offsetTop", position)
})

previewTest("Console isolates incomplete provider checks and opens failed traces", async ({ page }) => {
  const origin = origins.console

  await page.goto(origin + "/services?preview=household")
  const search = page.getByPlaceholder("Search services")

  await search.fill("Cloudflare")

  await expect(page.getByText("Bucket reachable")).toBeVisible()
  await expect(page.getByText("Add a Sentry DSN to send error reports.")).toBeHidden()

  await page.getByRole("button", { name: /Needs attention/ }).click()

  await expect(page.getByText("No matching services.")).toBeVisible()

  await search.clear()

  await expect(page.getByText("Bucket reachable")).toBeHidden()
  await expect(page.getByText("Add a Sentry DSN to send error reports.")).toBeVisible()

  await page.goto(origin + "/errors?preview=household")
  await page.locator("[data-record]").first().click()
  await page.getByRole("button", { name: "Logs", exact: true }).click()
  await page.getByRole("link", { name: /All logs in trace/ }).click()
  await expect(page).toHaveURL(/logs\?.*trace=[a-f0-9]+/)
  await expect(page.locator("[data-record]").first()).toBeVisible()
})

previewTest("a trace keeps span details available when zoomed", async ({ page }) => {
  await page.goto(origins.console + "/traces?preview=household")
  const chart = page.getByRole("region", { name: "Signal distribution" })
  await expect(page.locator("[data-record]").first()).toBeVisible()
  const count = await page.locator("[data-record]").count()
  await chart.getByRole("button").first().click()
  await expect.poll(() => page.locator("[data-record]").count()).toBeLessThan(count)
  await chart.getByText("Clear range").click()
  await page.locator("[data-record]").first().click()
  const waterfall = page.getByRole("region", { name: "Trace waterfall" })
  await waterfall.getByRole("button", { name: "Collapse Google.fetchMessages" }).click()
  await expect(waterfall.getByText("Messages.normalize", { exact: false })).toHaveCount(0)
  await waterfall.getByRole("button", { name: "Expand all" }).click()
  await expect(waterfall.getByText("Messages.normalize", { exact: false })).toBeVisible()
  await waterfall.getByRole("button", { name: /^Sync account/ }).press("ArrowDown")
  await expect(waterfall.getByRole("button", { name: /^Bindings.resolve/ })).toHaveAttribute("aria-pressed", "true")
  await waterfall.getByRole("button", { name: "Zoom in" }).click()
  await waterfall.getByRole("button", { name: /^Read account/ }).click()
  await expect(waterfall.getByText("19 ms", { exact: true })).toBeVisible()
  await waterfall.getByRole("button", { name: "Fit width" }).click()
  await expect(page).toHaveURL(/traces\/[a-f0-9]+\?.*span=000000000000000002/)
  await page.reload()
  await expect(waterfall.getByRole("button", { name: /^Read account/ })).toHaveAttribute("aria-pressed", "true")
})
