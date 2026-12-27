import { expect } from "@playwright/test"

import { previewAct } from "../fixtures/ConsolePreview.ts"
import { previewTest } from "../fixtures/Isolation.ts"
import { origins } from "../fixtures/Origins.ts"
import { policyTest } from "../fixtures/Policy.ts"

const consoleOrigin = origins.console

previewTest("Console resumes one suspended service after the owner reviews it", async ({ page }) => {
  await page.goto(consoleOrigin + "/backups?preview=household")
  // A restore suspends every service's credentials until the owner resumes them.
  await previewAct(page, "Data", "Restore a point")
  const suspended = page.getByRole("region", { name: "Suspended credentials" })
  await expect(suspended).toContainText("Agent keys")
  await expect(suspended).toContainText("2 credentials suspended")
  await expect(suspended).toContainText("Program keys")

  await suspended.getByRole("group", { name: "Agent keys" }).getByRole("button", { name: "Resume" }).click()
  const dialog = page.getByRole("dialog", { name: "Resume agent keys?" })
  await expect(dialog).toContainText("2 credentials work again. The other services stay suspended.")
  await dialog.getByRole("button", { name: "Resume" }).click()

  await expect(dialog).toHaveCount(0)
  await expect(suspended).not.toContainText("Agent keys")
  await expect(suspended).toContainText("Program keys")
})

previewTest("Console rebuilds search only after confirming", async ({ page }) => {
  await page.goto(consoleOrigin + "/cache?preview=household")
  // The recorder treats a document load of /search as Core search, so open the screen inside the app.
  await page.getByRole("navigation", { name: "Database pages" }).getByRole("link", { name: "Search index" }).click()
  await page.getByRole("button", { name: "Rebuild history" }).click()
  // One row per rebuild under the header row.
  const rebuilds = page.getByRole("table", { name: "Rebuilds" }).getByRole("row")
  await expect(rebuilds).toHaveCount(2)

  await page.getByRole("button", { name: "Rebuild", exact: true }).click()
  const dialog = page.getByRole("dialog", { name: "Rebuild search?" })
  await dialog.getByRole("button", { name: "Cancel" }).click()
  await expect(rebuilds).toHaveCount(2)

  await page.getByRole("button", { name: "Rebuild", exact: true }).click()
  await dialog.getByRole("button", { name: "Rebuild" }).click()
  await expect(dialog).toHaveCount(0)
  await expect(rebuilds).toHaveCount(3)
})

policyTest(
  "Console pages storage with the server cursor and offers Next page only when one exists",
  async ({ page }) => {
    const headers = { "access-control-allow-origin": consoleOrigin, "access-control-allow-credentials": "true" }
    const owner = crypto.randomUUID()
    const allocation = (app: string) => ({
      id: crypto.randomUUID(),
      app,
      objects: 3,
      bytes: 1000,
      reserved: 0,
      limit: 10000,
      retained: 0,
      principals: []
    })
    const cursors: Array<string | null> = []

    await page.route(origins.api + "/**", (route) => {
      const request = route.request()
      const url = new URL(request.url())
      if (request.method() === "OPTIONS") {
        return route.fulfill({
          status: 204,
          headers: {
            ...headers,
            "access-control-allow-methods": "GET, POST",
            "access-control-allow-headers": request.headers()["access-control-request-headers"] ?? ""
          }
        })
      }
      if (url.pathname === "/system/bootstrap/console") {
        return route.fulfill({
          headers,
          json: {
            version: 1,
            origin: origins.api,
            revision: "test",
            grants: ["console"],
            csrf: "fixture",
            actor: { id: owner, kind: "owner", fresh: true },
            display: { revision: 1, values: {} },
            format: { hourCycle: "h23" }
          }
        })
      }
      if (url.pathname !== "/system/storage/allocations") return route.fulfill({ status: 503, headers })

      const before = url.searchParams.get("before")
      cursors.push(before)
      return route.fulfill({
        headers,
        json: before === "tide"
          ? { items: [allocation("notes")], next: null }
          : { items: [allocation("tide")], next: "tide" }
      })
    })

    await page.goto(consoleOrigin + "/storage?preview=off")
    await expect(page.getByRole("table", { name: "Storage by app" })).toBeVisible()
    await page.getByRole("link", { name: "Next page" }).click()

    await expect(page).toHaveURL(/storage\?.*before=tide/)
    await expect(page.getByRole("link", { name: "Newest" })).toBeVisible()
    await expect(page.getByRole("link", { name: "Next page" })).toHaveCount(0)
    expect(cursors).toEqual([null, "tide"])

    await page.getByRole("link", { name: "Newest" }).click()
    await expect(page).not.toHaveURL(/before=/)
    await expect(page.getByRole("link", { name: "Newest" })).toHaveCount(0)
  }
)
