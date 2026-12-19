/**
 * Exercise the installed build using the disposable launch fixture with Chromium's normal cache.
 * Logs exclude query strings, cookies, private paths and response bodies.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeServices } from "@effect/platform-node"
import { Effect } from "effect"
import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"

import { launch, origin, requireFixture, seed } from "./fixture.ts"
import { loadSettings } from "./Settings.ts"

const fixture = await loadSettings.pipe(
  Effect.flatMap(requireFixture),
  Effect.provide(NodeServices.layer),
  Effect.runPromise
)
const browser = await launch(fixture)
try {
  if (!existsSync(fixture.dir + "/seed.json")) await seed(fixture, browser)
  const { state } = JSON.parse(readFileSync(fixture.dir + "/seed.json", "utf8"))
  for (const colorScheme of ["light", "dark"] as const) {
    const context = await browser.newContext({
      colorScheme,
      storageState: state,
      ignoreHTTPSErrors: true,
      viewport: colorScheme === "dark" ? { width: 390, height: 844 } : { width: 1440, height: 900 }
    })
    const page = await context.newPage()
    for (const app of ["home", "tide"] as const) {
      const path = app === "home" ? "/" : "/calendar"
      const seen = new Set<string>()
      for (const pass of ["cold", "warm"]) {
        const response = await page.goto(origin(app) + path)
        assert.equal(response?.status(), 200)
        const release = response?.headers()["x-asset-release"]
        assert.match(release ?? "", /^[a-f0-9]{24}$/)
        assert.match(response?.headers()["cache-control"] ?? "", /no-cache/)
        await page.getByRole(app === "home" ? "button" : "heading", {
          name: app === "home" ? "Open app search" : "Calendar",
          exact: true
        }).first().waitFor({ timeout: 10000 })

        const rows = await page.evaluate(() => performance.getEntriesByType("resource").flatMap((entry) => {
          const url = new URL(entry.name)
          if (url.origin !== location.origin || !/^\/assets\/[\w.-]+\.(js|css|woff2|webp)$/.test(url.pathname)) {
            return []
          }
          const item = entry as PerformanceResourceTiming
          return [{
            file: url.pathname,
            at: Math.round(item.startTime),
            bytes: item.transferSize,
            decoded: item.decodedBodySize
          }]
        }))
        const repeated = rows.filter((row) => seen.has(row.file))
        const transferred = rows.reduce((sum, row) => sum + row.bytes, 0)
        process.stdout.write(
          JSON.stringify({ app, colorScheme, pass, release, transferred, reused: repeated.length, rows }) + "\n"
        )
        if (pass === "warm") {
          assert.ok(repeated.length > 0)
          assert.deepEqual(repeated.filter((row) => row.bytes !== 0 || !row.decoded), [])
        }
        for (const row of rows) seen.add(row.file)
        await page.goto("about:blank")
      }
    }
    await context.close()
  }
} finally {
  await browser.close()
}
