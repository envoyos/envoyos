/**
 * Cross-panel comparisons and partially overlapping trace spans in Console.
 * @stability unstable
 * @since 0.0.1
 */
import { expect } from "@playwright/test"

import { previewTest } from "../fixtures/Isolation.ts"

previewTest("metrics compare the same trace bucket and retain at least one series", async ({ page }) => {
  await page.goto("/metrics?preview=household")

  const latency = page.getByRole("slider", { name: "Trace duration" })
  const operations = page.getByRole("slider", { name: "Traces by operation" })

  await latency.press("Home")
  await expect(operations).toHaveAttribute("aria-valuenow", "0")
  await latency.press("ArrowRight")
  await expect(operations).toHaveAttribute("aria-valuenow", "1")

  await page.getByRole("button", { name: "Typical", exact: true }).click()
  await page.getByRole("button", { name: "Slowest 5%", exact: true }).click()
  await expect(page.getByRole("button", { name: "Slowest 1%", exact: true })).toBeDisabled()
  await expect(latency).not.toHaveAttribute("aria-valuetext", /Typical/)

  const dashboards = page.getByRole("navigation", { name: "Dashboards" })
  await dashboards.getByRole("link", { name: "Tide" }).click()
  const app = page.getByRole("region", { name: "App dashboard" })
  await expect(app.getByRole("slider", { name: "Account sync time" })).toBeVisible()
  await expect(app.getByText("Account syncs").locator("..")).toContainText("2")
  await expect(page.getByText("Worker slots")).toHaveCount(0)
  await dashboards.getByRole("link", { name: "Drive" }).click()
  await expect(app.getByRole("slider", { name: "Indexing time" })).toBeVisible()
  await expect(app.getByText("Account syncs")).toHaveCount(0)
  await dashboards.getByRole("link", { name: "System" }).click()
  await expect(app.getByRole("slider", { name: "Warning activity" })).toBeVisible()
  await dashboards.getByRole("link", { name: "Workspace" }).click()
  await expect(page.getByText("Worker slots")).toBeVisible()
})

previewTest("a step's details count overlapping steps once and filter its fields", async ({ page }) => {
  await page.goto("/traces?preview=household")
  await page.locator("[data-record]").first().click()

  const waterfall = page.getByRole("region", { name: "Trace waterfall" })
  const details = waterfall.getByRole("complementary", { name: "Step details" })

  await waterfall.getByRole("button", { name: /^Google.fetchMessages/ }).click()
  await expect(details.getByText("Itself 23 ms")).toBeVisible()
  await waterfall.getByRole("button", { name: /^Read account/ }).click()

  await expect(details.getByText("Slowest query")).toBeVisible()

  await details.getByRole("button", { name: "All fields" }).click()
  const filter = details.getByLabel("Filter fields")
  await filter.fill("step id")
  await expect(details.getByText("Parent step ID")).toBeVisible()
  await expect(details.getByText("Trace ID")).toBeHidden()

  await filter.fill("missing-field")
  await expect(details.getByText("No matching fields")).toBeVisible()
})

previewTest("a keyboard-selected log interval opens its trace on a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 760 })
  await page.goto("/logs?preview=household")
  const histogram = page.getByRole("region", { name: "Signal distribution" })
  const results = page.getByRole("table", { name: "Log entries" })
  const buckets = histogram.getByRole("button", { name: /records/ })

  await expect(results).toBeVisible()
  const count = await results.locator("[data-record]").count()

  await buckets.first().press("End")
  await page.keyboard.press("Enter")
  await expect(histogram.getByRole("button", { name: "Clear range" })).toBeVisible()
  await expect.poll(() => results.locator("[data-record]").count()).toBeLessThan(count)

  await results.getByRole("link", { name: "Open trace" }).first().click()
  await expect(page.getByRole("complementary", { name: "Step details" })).toBeVisible()
})

previewTest("a trace's logs include other apps and the trace renders after reload", async ({ page }) => {
  await page.goto("/traces?preview=household&app=tide")
  await page.locator("[data-record]").first().click()

  const waterfall = page.getByRole("region", { name: "Trace waterfall" })
  const details = waterfall.getByRole("complementary", { name: "Step details" })

  await details.getByRole("button", { name: "Logs", exact: true }).click()
  // Drive logged this line in Tide's account sync trace.
  await expect(details.getByRole("link", { name: /Thumbnail generated/ })).toBeVisible()
  await expect(details.getByRole("link", { name: /All logs of this trace/ })).not.toHaveAttribute("href", /app=/)

  await page.reload()
  await expect(waterfall).toBeVisible()
  await expect(waterfall.getByRole("button", { name: /^Sync account/ }).first()).toBeVisible()
})

previewTest("shows trace and log times on the same clock", async ({ page }) => {
  const clock = /^\d{2}:\d{2}:\d{2}$/

  await page.goto("/logs?preview=household")
  await expect(page.getByRole("table", { name: "Log entries" }).locator("time").first()).toHaveText(clock)
  // Search filters only the loaded page, so the box says how far it reaches.
  await expect(page.getByPlaceholder("Search the newest 100 entries")).toBeVisible()

  await page.goto("/traces?preview=household")
  await expect(page.getByPlaceholder("Search the newest 100 traces")).toBeVisible()
  await page.locator("[data-record]").first().click()
  await expect(page.getByRole("main").locator("time").first()).toHaveText(/ \d{2}:\d{2}:\d{2}$/)
})
