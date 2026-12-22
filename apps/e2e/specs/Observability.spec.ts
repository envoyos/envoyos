/**
 * Cross-panel comparisons and partially overlapping trace spans in Console.
 * @stability unstable
 * @since 0.0.1
 */
import { expect } from "@playwright/test"

import { previewTest } from "../fixtures/Isolation.ts"
import { origins } from "../fixtures/Origins.ts"

const consoleOrigin = origins.api.replace("api.", "console.")

previewTest("metrics compare the same trace bucket and retain at least one series", async ({ page, baseURL }) => {
  await page.goto((baseURL ?? consoleOrigin) + "/metrics?preview=household")

  const latency = page.getByRole("slider", { name: "Trace latency" })
  const operations = page.getByRole("slider", { name: "Traces by operation" })

  await latency.press("Home")
  await expect(operations).toHaveAttribute("aria-valuenow", "0")
  await latency.press("ArrowRight")
  await expect(operations).toHaveAttribute("aria-valuenow", "1")

  await page.getByRole("button", { name: "P50", exact: true }).click()
  await page.getByRole("button", { name: "P95", exact: true }).click()
  await expect(page.getByRole("button", { name: "P99", exact: true })).toBeDisabled()
  await expect(latency).not.toHaveAttribute("aria-valuetext", /P50/)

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

previewTest("the inspector counts overlapping children once and filters database fields", async ({ page, baseURL }) => {
  await page.goto((baseURL ?? consoleOrigin) + "/traces?preview=household")
  await page.locator("[data-record]").first().click()

  const waterfall = page.getByRole("region", { name: "Trace waterfall" })
  const inspector = waterfall.getByRole("complementary", { name: "Span inspector" })

  await waterfall.getByRole("button", { name: /^Google.fetchMessages/ }).click()
  await expect(inspector.getByText("Self 23.45 ms")).toBeVisible()
  await waterfall.getByRole("button", { name: /^Read account/ }).click()

  const filter = inspector.getByLabel("Filter span fields")
  await filter.fill("slowest")
  await expect(inspector.getByText("Slowest query")).toBeVisible()
  await expect(inspector.getByText("Total time")).toBeHidden()

  await filter.fill("missing-field")
  await expect(inspector.getByText("No matching fields")).toBeVisible()
})

previewTest("a keyboard-selected log interval opens its trace on a narrow screen", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 360, height: 760 })
  await page.goto((baseURL ?? consoleOrigin) + "/logs?preview=household")
  const histogram = page.getByRole("region", { name: "Signal distribution" })
  const results = page.getByRole("table", { name: "Log entries" })
  const buckets = histogram.getByRole("button", { name: /records/ })

  await expect(results).toBeVisible()
  const count = await results.locator("[data-record]").count()

  await buckets.first().press("End")
  await page.keyboard.press("Enter")
  await expect(histogram.getByRole("button", { name: "Clear range" })).toBeVisible()
  expect(await results.locator("[data-record]").count()).toBeLessThan(count)

  await results.getByRole("link", { name: "Open trace" }).first().click()
  await expect(page.getByRole("complementary", { name: "Span inspector" })).toBeVisible()
})

previewTest("a trace's logs include other apps and the trace renders after reload", async ({ page, baseURL }) => {
  await page.goto((baseURL ?? consoleOrigin) + "/traces?preview=household&app=tide")
  await page.locator("[data-record]").first().click()

  const waterfall = page.getByRole("region", { name: "Trace waterfall" })
  const inspector = waterfall.getByRole("complementary", { name: "Span inspector" })

  await inspector.getByRole("button", { name: "Logs", exact: true }).click()
  // Drive logged this line in Tide's account sync trace.
  await expect(inspector.getByRole("link", { name: /Thumbnail generated/ })).toBeVisible()
  await expect(inspector.getByRole("link", { name: /All logs in trace/ })).not.toHaveAttribute("href", /app=/)

  await page.reload()
  await expect(waterfall).toBeVisible()
  await expect(waterfall.getByRole("button", { name: /^Sync account/ }).first()).toBeVisible()
})

previewTest("shows trace and log times on the same clock", async ({ page, baseURL }) => {
  const clock = /^\d{2}:\d{2}:\d{2}$/

  await page.goto((baseURL ?? consoleOrigin) + "/logs?preview=household")
  await expect(page.getByRole("table", { name: "Log entries" }).locator("time").first()).toHaveText(clock)

  await page.goto((baseURL ?? consoleOrigin) + "/traces?preview=household")
  await page.locator("[data-record]").first().click()
  await expect(page.getByRole("region", { name: "Trace waterfall" }).locator("time").first()).toHaveText(clock)
})
