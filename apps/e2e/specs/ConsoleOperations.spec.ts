/**
 * Console host operations: first setup, uploads, restore, domains and host settings.
 */
import { expect } from "@playwright/test"

import { previewAct } from "../fixtures/ConsolePreview.ts"
import { previewTest } from "../fixtures/Isolation.ts"
import { origins, previewOrigins } from "../fixtures/Origins.ts"
import { policyTest } from "../fixtures/Policy.ts"

// Each test builds its own state, in a preview world, with mocked routes or on a page no other test changes, so the
// file's tests run across workers instead of one after another.
previewTest.describe.configure({ mode: "parallel" })

previewTest(
  "Console guides a fresh owner through the selected installation without contacting a host in preview",
  async ({ page }) => {
    await page.goto(origins.console + "/?preview=fresh")
    const checklist = page.getByRole("button", { name: "Setup checklist" })
    await expect(checklist).toBeVisible()
    if (await checklist.getAttribute("aria-expanded") === "false") await checklist.click()
    await page.getByRole("button", { name: "Open setup guide" }).click()

    const guide = page.getByRole("region", { name: "Installation guide" })
    const next = guide.getByRole("button", { name: "Next" })
    await expect(guide).toContainText("envoyos setup")
    await guide.getByLabel("I installed through Dokploy").check()
    await expect(guide).toContainText("/opt/agent.mjs setup")
    await next.click()
    await expect(guide.getByRole("link", { name: "Open Backups" })).toHaveAttribute("href", /\/backups/)
    await expect(guide).toContainText("Verify saved kit")
    await next.click()
    await expect(guide).toContainText("Test recovery")
    await next.click()
    await expect(guide).toContainText("optional")
    await next.click()
    await expect(guide.getByRole("link", { name: "Applications" })).toBeVisible()
    await guide.getByRole("button", { name: "Finish" }).click()
    await expect(guide).toBeHidden()
  }
)

previewTest("Console shows a focus ring on its icon buttons", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(origins.console + "/overview?preview=household")
  const search = page.getByRole("button", { name: "Search Console" })
  await expect(search).toBeVisible()

  for (let stop = 0; stop < 20 && !await search.evaluate((element) => element === document.activeElement); stop++) {
    await page.keyboard.press("Tab")
  }

  const ring = await search.evaluate((element) => {
    const style = getComputedStyle(element)
    return { focused: element.matches(":focus-visible"), style: style.outlineStyle, width: style.outlineWidth }
  })

  expect(ring.focused).toBe(true)
  expect(ring.style).not.toBe("none")
  expect(Number.parseFloat(ring.width)).toBeGreaterThan(0)
})

previewTest("Uploads filters uploads and processing jobs and opens a retry", async ({ page }) => {
  await page.goto("/uploads?preview=household")
  const activity = page.getByRole("region", { name: "Upload activity" })
  const file = activity.getByRole("row", { name: /Archive.zip/ })
  await expect(file).toContainText("392.9 MB")
  await activity.getByRole("button", { name: /Uploading/ }).click()
  // The household has two pending uploads: Drive's archive and Library's upload.
  await expect(activity.getByRole("link")).toHaveCount(2)
  await expect(file).toContainText("Expires")
  await activity.getByRole("button", { name: /Processing/ }).click()
  await expect(file).toHaveCount(0)
  const search = activity.getByRole("searchbox", { name: "Search uploads" })
  await search.fill("sharp")
  await expect(activity.getByRole("link")).toHaveCount(1)
  await expect(activity.getByRole("link")).toContainText("Thumbnail")
  await activity.getByRole("button", { name: /Needs attention/ }).click()
  await expect(activity.getByRole("status")).toHaveText("No matching uploads.")
  await activity.getByRole("button", { name: "Clear search", exact: true }).click()
  const retry = activity.getByRole("link", { name: /Text recognition/ })
  await expect(retry).toContainText("2 attempts")
  await retry.press("Enter")
  await expect(page).toHaveURL(/uploads\?.*id=00000028-0000-4000-8000-000000000002/)
  await page.getByRole("button", { name: "More details" }).click()
  await expect(page.getByText("tesseract", { exact: true })).toBeVisible()
})

policyTest("Console repairs the exact blocked restore even when the app inventory is missing", async ({ page }) => {
  const origin = origins.console
  const headers = { "access-control-allow-origin": origin, "access-control-allow-credentials": "true" }
  const owner = crypto.randomUUID()
  const target = { id: crypto.randomUUID(), slug: "tide", revision: 3, ticket: crypto.randomUUID() }
  const at = Date.now()
  const restore = {
    ...target,
    at,
    point: crypto.randomUUID(),
    generation: 1,
    candidate: 2,
    requiredBytes: 0,
    stage: "blocked",
    scheduled: 0,
    removed: 0,
    suppressed: 0,
    uncertain: 1,
    quarantined: 0
  }
  const requests: Array<unknown> = []
  const id = crypto.randomUUID()

  await page.route(origins.api + "/**", (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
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
    if (path === "/system/bootstrap/console") {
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
    if (path === "/system/installations" || path === "/system/applications") return route.fulfill({ headers, json: [] })
    if (path !== "/system/application-host") return route.fulfill({ status: 503, headers })

    if (request.method() === "POST") {
      requests.push(request.postDataJSON())
      restore.stage = "recovered"
      return route.fulfill({ headers, json: { id } })
    }

    const history = requests.length
      ? [{ id, at, owner, action: "repairRestore tide", phase: "complete", message: "Recovered", claimed: false }]
      : []
    return route.fulfill({
      headers,
      json: {
        at,
        offline: false,
        checkedAt: at,
        history,
        domain: "os.localhost",
        capacity: 5,
        catalog: [],
        review: null,
        managed: [],
        restores: [restore]
      }
    })
  })

  await page.goto(origin + "/applications?preview=off")
  await page.getByRole("button", { name: "Repair recovery" }).click()
  const dialog = page.getByRole("dialog")
  const repair = dialog.getByRole("button", { name: "Retry recovery" })
  await dialog.getByRole("textbox").fill("wrong")
  await repair.click()
  await expect(dialog).toBeVisible()
  await dialog.getByRole("textbox").fill("tide")
  await repair.click()

  await expect(page.getByText(/Recovered from the safety copy/)).toBeVisible()
  expect(requests).toEqual([{ ...target, action: "repairRestore", confirm: "tide" }])
})

policyTest("Console resends a failed domain step with the same operation id", async ({ page }) => {
  const origin = origins.console
  const headers = { "access-control-allow-origin": origin, "access-control-allow-credentials": "true" }
  const at = Date.now()
  const domain = "example.com"
  const requests: Array<{ readonly operation?: unknown }> = []
  let resolveRetry = () => {}
  const retried = new Promise<void>((resolve) => {
    resolveRetry = resolve
  })

  await page.route(origins.api + "/**", (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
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
    if (path === "/system/bootstrap/console") {
      return route.fulfill({
        headers,
        json: {
          version: 1,
          origin: origins.api,
          revision: "test",
          grants: ["console"],
          csrf: "fixture",
          actor: { id: crypto.randomUUID(), kind: "owner", fresh: true },
          display: { revision: 1, values: {} },
          format: { hourCycle: "h23" }
        }
      })
    }
    if (path !== "/system/application-host") return route.fulfill({ status: 503, headers })

    if (request.method() === "POST") {
      requests.push(request.postDataJSON())
      // The first attempt fails, so the owner retries the same reviewed step.
      if (requests.length === 1) return route.fulfill({ status: 503, headers })
      resolveRetry()
      return route.fulfill({ headers, json: { id: requests[0]?.operation } })
    }

    return route.fulfill({
      headers,
      json: {
        at,
        domain,
        setup: {
          method: "dokploy",
          routing: "explicit",
          hosts: [domain, ...["api", "console", "share", "mcp"].map((label) => label + "." + domain)]
        },
        capacity: 5,
        review: null,
        managed: [],
        history: [],
        catalog: [],
        offline: false,
        checkedAt: at
      }
    })
  })

  await page.goto(origin + "/settings?area=domains&preview=off")
  await page.getByRole("button", { name: "Change domain" }).click()
  await page.getByPlaceholder("example.com").fill("house.example.org")
  await page.getByLabel("DNS target", { exact: true }).fill("192.0.2.8")
  await page.getByRole("button", { name: "Review addresses" }).click()
  const start = page.getByRole("button", { name: "Start verification" })
  await start.click()
  await expect(page.getByRole("alert").filter({ hasText: "Couldn’t start this step" })).toBeVisible()
  await start.click()

  await retried
  expect(requests).toHaveLength(2)
  expect(requests[0]?.operation).toEqual(expect.any(String))
  expect(requests[1]?.operation).toBe(requests[0]?.operation)
})

previewTest(
  "host settings review and restore distinguish live changes and server restarts",
  async ({ page }) => {
    const origin = previewOrigins.console

    await page.goto(origin + "/settings?preview=household")
    const refresh = page.getByRole("spinbutton", { name: /Host refresh interval/ })
    await refresh.fill("75")
    await page.getByRole("button", { name: "Review changes" }).press("Enter")
    const dialog = page.getByRole("dialog")
    await expect(dialog).toContainText("No restart needed")
    await dialog.getByRole("button", { name: "Apply changes" }).click()
    // The household host starts at revision 2.
    await expect(page.getByText("Applied revision 3")).toBeVisible()
    const mcp = page.getByRole("spinbutton", { name: /MCP requests/ })
    await mcp.fill("240")
    await page.getByRole("button", { name: "Review changes" }).click()
    await expect(dialog).toContainText("The server will restart")
    await dialog.getByRole("button", { name: "Approve restart and apply" }).press("Enter")
    await page.getByText("Revision history", { exact: true }).click()
    await page.getByRole("button", { name: "Restore revision 3" }).click()
    await dialog.getByRole("button", { name: "Approve restart and apply" }).click()
    await expect(page.getByText("Applied revision 5")).toBeVisible()
    await expect(mcp).toHaveValue("120")
    await expect(refresh).toHaveValue("75")

    await page.getByRole("link", { name: "Manage domains" }).click()
    await page.getByRole("button", { name: "Change domain" }).click()
    await page.getByPlaceholder("example.com").fill("house.example.org")
    await page.getByLabel("DNS target", { exact: true }).fill("192.0.2.8")
    await page.getByRole("button", { name: "Review addresses" }).click()

    await expect(page.getByRole("row").filter({ hasText: "drive.house.example.org" })).toContainText("192.0.2.8")

    await page.getByRole("button", { name: "Start verification" }).click()
    await page.getByRole("button", { name: "Check again" }).click()
    await page.getByRole("button", { name: "Check again" }).click()
    // The new Home lives on another origin, so the panel stands in for the owner's visit there.
    await expect(page.getByRole("button", { name: "Open new Home" })).toBeVisible()
    await previewAct(page, "Platform", "Switch")
    await page.getByRole("button", { name: "Confirm new address" }).click()

    await expect(page.getByRole("button", { name: "Copy console.house.example.org" })).toBeVisible()
    expect(new URL(page.url()).origin).toBe(origin)

    // A fresh install has no host setup, so Console lists the addresses it serves without offering a move.
    await page.goto(origin + "/settings?preview=fresh&area=domains")

    await expect(page.getByRole("button", { name: "Copy " + new URL(origin).hostname })).toBeVisible()
    await expect(page.getByRole("button", { name: "Change domain" })).toHaveCount(0)
  }
)
