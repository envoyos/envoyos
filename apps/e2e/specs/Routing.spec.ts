import { expect, test } from "@playwright/test"

import { closePanel, openPanel } from "../fixtures/ConsolePreview.ts"
import { previewTest } from "../fixtures/Isolation.ts"
import { origins } from "../fixtures/Origins.ts"

for (
  const { app, url } of [
    { app: "alpha", url: origins.api + "/alpha/example" },
    { app: "beta", url: origins.beta + "/api/example" }
  ] as const
) {
  test(app + " sends a typed request and reopens a deep link", async ({ page }) => {
    const first = page.waitForResponse(url)
    await page.goto(origins[app])
    expect(await (await first).json()).toMatchObject({ id: app })
    await expect(page.locator("output")).toHaveAttribute("data-state", "ready")

    const live = url.replace("/example", "/live?resource=settings")
    expect((await page.request.get(live, { headers: { origin: origins[app] } })).status()).toBe(401)

    await page.getByRole("textbox").fill("Round trip")
    await page.getByRole("button").click()
    await expect(page.locator("output")).toHaveText("Round trip")

    await page.getByRole("link", { name: "Request details" }).click()
    await expect(page.locator("section span")).not.toBeEmpty()

    await page.reload()
    await expect(page.locator("section pre")).toContainText("\"id\": \"" + app + "\"")
  })
}

test("Home serves one entry and protects the sign-in route", async ({ request }) => {
  const home = origins.api.replace("api.", "")
  const response = await request.get(home + "/auth")
  expect(response.headers()["cache-control"]).toContain("no-store")
  expect(response.headers()["referrer-policy"]).toBe("no-referrer")
  const desktop = await request.get(home + "/")
  expect(desktop.headers()["content-security-policy"]).toContain("frame-ancestors 'none'")
  expect(desktop.headers()["content-security-policy"]).toMatch(/script-src 'self'( 'sha256-[\w+/=]+')*;/)
  expect(response.headers()["content-security-policy"]).toContain("default-src 'none'")
  const consoleSite = await request.get(origins.api.replace("api.", "console.") + "/")
  expect(consoleSite.headers()["content-security-policy"]).toMatch(/script-src 'self'( 'sha256-[\w+/=]+')*;/)
  expect(consoleSite.headers()["content-security-policy"]).toContain("frame-ancestors 'none'")
  // `/auth` has its own document so it can preload the sign-in chunks. It differs from `/` only in those links.
  const preloads = /<link rel="modulepreload"[^>]*>/g
  const signIn = await response.text()
  expect(signIn.replace(preloads, "")).toBe((await desktop.text()).replace(preloads, ""))
  expect(signIn).toMatch(/<link rel="modulepreload" crossorigin href="\/assets\/auth-[\w-]+\.js">/)
  const script = (await desktop.text()).match(/src="(\/assets\/[^"]+\.js)"/)?.[1]
  expect(script).toBeTruthy()
  const asset = await request.get(home + script!)
  expect(asset.headers()["cache-control"]).toContain("immutable")
  expect(asset.headers()["x-asset-release"]).toMatch(/^[a-f0-9]{24}$/)
  expect(asset.headers()["x-asset-release"]).toBe(desktop.headers()["x-asset-release"])
  const range = await request.get(home + script!, { headers: { range: "bytes=2-9", "accept-encoding": "gzip" } })
  expect(range.status()).toBe(206)
  expect(range.headers()["content-encoding"]).toBeUndefined()
  expect(await range.body()).toEqual((await asset.body()).subarray(2, 10))
  expect((await request.get(home + "/assets/missing-12345678.js")).status()).toBe(404)
  expect((await request.get(home + "/auth.html")).status()).toBe(404)
})

test("the static host has no API proxy or fallback for missing assets", async ({ request }) => {
  const home = origins.api.replace("api.", "")
  for (
    const [host, page, id] of [[home, "/auth", "auth"], [origins.api.replace("api.", "share."), "/", "share"]] as const
  ) {
    const response = await request.get(host + page)
    expect(response.status()).toBe(200)
    expect(response.headers()["content-security-policy"]).toContain("frame-ancestors 'none'")
    expect(response.headers()["x-request-id"]).toBeUndefined()
    const manifest = await request.get(host + "/assets/" + id + ".webmanifest")
    expect(manifest.headers()["content-type"]).toContain("application/manifest+json")
    expect((await manifest.json()).start_url).toBe(page)
  }
  expect((await request.get(origins.alpha + "/api/example")).status()).toBe(404)
  expect((await request.get(origins.alpha + "/assets/absent.js")).status()).toBe(404)
})

test("Scalar renders the central contract", async ({ page }) => {
  await page.goto(origins.api + "/docs")
  await expect(page.getByRole("heading", { name: "workspace API" })).toBeVisible()

  await page.getByRole("link", { name: "alpha", exact: true }).click()
  await expect(page.locator("body")).toContainText("/alpha/example")
})

previewTest("Console loads a sidebar destination while the pointer rests on it", async ({ page }) => {
  await page.goto(origins.api.replace("api.", "console.") + "/?preview")
  const data = page.getByRole("navigation", { name: "Console", exact: true }).getByRole("link", {
    name: "Data",
    exact: true
  })
  await expect(data).toBeVisible()

  // Vite serves the split route module in development and a hashed chunk in a build, under `preview-` in preview.
  const chunk = page.waitForRequest((request) =>
    /\/(preview-)?database(\.tsx\?tsr-split|-[\w-]+\.js$)/.test(request.url())
  )
  await data.hover()
  await chunk

  await expect(data).not.toHaveAttribute("aria-current", "page")
})

previewTest("Console gives the overview one URL", async ({ page }) => {
  await page.goto(origins.api.replace("api.", "console.") + "/overview?preview")

  await expect(page).toHaveURL(/\/\?preview/)
  await expect(page.getByRole("navigation", { name: "Console", exact: true })).toBeVisible()
})

previewTest("the Console 404 link navigates without loading a new document", async ({ page }) => {
  const documents: Array<string> = []
  page.on("request", (request) => {
    if (request.resourceType() === "document") documents.push(request.url())
  })
  await page.goto(origins.api.replace("api.", "console.") + "/missing?preview")
  // The unknown page renders inside the shell, so the navigation is already there.
  await expect(page.getByRole("navigation", { name: "Console", exact: true })).toBeVisible()
  await expect(page.getByRole("heading", { name: "This page doesn’t exist." })).toBeVisible()
  await page.getByRole("link", { name: "Go to the overview" }).click()

  await expect(page).toHaveURL(/\/\?(.+&)?preview/)
  expect(documents).toHaveLength(1)
})

previewTest("shows a missing run inside the shell with a way back", async ({ page }) => {
  await page.goto(origins.api.replace("api.", "console.") + "/runs/does-not-exist?preview=household")

  await expect(page.getByRole("navigation", { name: "Console", exact: true }).getByRole("link").first()).toBeVisible()
  await expect(page.getByRole("heading", { name: "We couldn’t find this run" })).toBeVisible()
  await page.getByRole("main").getByRole("link", { name: "Back to runs" }).click()
  await expect(page).toHaveURL(/\/runs\?.*preview=household/)
})

previewTest("offers a retry when the workspace is slow to open", async ({ page }) => {
  await page.goto(origins.api.replace("api.", "console.") + "/runs?preview=household")
  const panel = await openPanel(page, "Network")
  await panel.getByRole("combobox", { name: "Runs and jobs" }).selectOption("loading")
  await closePanel(page)

  // The setting persists for the scenario, so the reload's first read never answers. The wait is real: a fake clock
  // that jumps runs ahead of the document timeline, and the preview sheet's slide then waits out the difference.
  await page.reload()
  const main = page.getByRole("main")
  await expect(page.getByRole("navigation", { name: "Console", exact: true }).getByRole("link").first()).toBeVisible()
  await expect(main.getByText("Still connecting…")).toHaveCount(0)

  const retry = main.getByRole("button", { name: "Try again" })
  await expect(main.getByText("Still connecting…")).toBeVisible({ timeout: 15_000 })
  await expect(retry).toBeVisible()

  // Trying again asks once more, so the notice waits out a fresh delay.
  await retry.click()
  await expect(main.getByText("Still connecting…")).toHaveCount(0)

  // A preview setting change refreshes every read, so the workspace opens once the network answers.
  const restore = await openPanel(page, "Network")
  await restore.getByRole("combobox", { name: "Runs and jobs" }).selectOption("normal")
  await closePanel(page)
  await expect(main.getByRole("region", { name: "Runs by status" })).toBeVisible()
})

previewTest("opens mobile navigation as a dialog", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(origins.api.replace("api.", "console.") + "/runs?preview=household")
  const open = page.getByRole("button", { name: "Open navigation" })
  await open.click()

  const drawer = page.getByRole("dialog", { name: "Console" })
  await expect(drawer).toBeVisible()
  // Focus moves into the drawer, onto its first control.
  await expect.poll(() => drawer.evaluate((element) => element.contains(document.activeElement))).toBe(true)
  // The scrim takes pointer dismissal only, so Tab stays on the drawer's own controls.
  for (let stop = 0; stop < 30; stop++) {
    await page.keyboard.press("Tab")
    expect(await drawer.evaluate((element) => element.contains(document.activeElement))).toBe(true)
  }

  await page.keyboard.press("Escape")
  await expect(drawer).toHaveCount(0)
  await expect(open).toBeFocused()
})

previewTest("names the command palette", async ({ page }) => {
  await page.goto(origins.api.replace("api.", "console.") + "/?preview=household")
  await expect(page.getByRole("navigation", { name: "Console", exact: true })).toBeVisible()
  await page.keyboard.press("ControlOrMeta+k")

  const palette = page.getByRole("dialog", { name: "Search Console" })
  await expect(palette).toBeVisible()
  await palette.getByRole("textbox").fill("no such thing")
  await expect(palette.getByRole("status")).toHaveText("No matches for “no such thing”. Try a page name or a run ID.")
})
