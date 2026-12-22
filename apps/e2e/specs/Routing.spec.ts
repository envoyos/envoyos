import { expect, test } from "@playwright/test"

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
  await page.getByRole("link", { name: "Back to overview" }).click()

  await expect(page.getByRole("navigation", { name: "Console", exact: true })).toBeVisible()
  expect(documents).toHaveLength(1)
})
