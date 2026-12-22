import { AxeBuilder } from "@axe-core/playwright"
import { expect, type Page } from "@playwright/test"
import { readFileSync } from "node:fs"

import { environment } from "../fixtures/Environment.ts"
import { previewTest } from "../fixtures/Isolation.ts"
import { previewOrigins } from "../fixtures/Origins.ts"

const { console: consoleOrigin, home, share } = previewOrigins

const themes = ["light", "dark"] as const

// The Console pages split into this many tests per theme, so Playwright's workers scan them in parallel.
const shards = 4

// Every Console page without a record parameter, read from the router's generated tree so a new page joins the scan.
const routeTree = readFileSync(new URL("../../console/src/routeTree.gen.ts", import.meta.url), "utf8")
const routes = routeTree.slice(routeTree.indexOf("fullPaths:"), routeTree.indexOf("fileRoutesByTo:"))
const consolePages = [
  ...new Set([...routes.matchAll(/"(\/[^"$]*)"/g)].map(([, path]) => path!.replace(/(.)\/$/, "$1")))
]
  // `/overview` redirects to `/`, which the list already has.
  .filter((path) => path !== "/overview")
  .sort()

// Serious and critical WCAG 2.2 AA violations fail the scan. Minor and moderate ones are review items, not gates.
async function scan(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze()

  return violations
    .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
    .map((violation) =>
      new URL(page.url()).pathname + ": " + violation.id + " (" + violation.impact + ") " +
      violation.nodes.slice(0, 3).map((node) => node.html.slice(0, 160)).join(" | ")
    )
}

// Content fades in, and a colour read mid-fade has less contrast than the one the page settles on. Spinners repeat
// forever, so only animations with an end are awaited.
const settle = (page: Page) =>
  page.waitForFunction(() =>
    document.getAnimations().every((animation) =>
      animation.playState !== "running" || animation.effect?.getComputedTiming().endTime === Infinity
    )
  )

async function violations(page: Page) {
  // A preview page is ready once it has rendered text and nothing is still loading.
  await page.waitForFunction(() => document.body.innerText.trim() !== "")
  await expect(page.locator("[aria-busy='true']")).toHaveCount(0)
  await settle(page)
  const found = await scan(page)
  if (found.length === 0) return found

  // A fade can start after the first wait, as when late data swaps a control. A real violation is still there after
  // the page settles again.
  await settle(page)
  return scan(page)
}

// Moves to `path` the way a link in the app does, without reloading. A reload would rebuild the preview, which costs
// about 20 times more than the route change, and the preview world stays the same in this tab either way.
async function visit(page: Page, path: string) {
  const [before, title] = await page.evaluate(() => [location.pathname, document.title])
  if (path === before) return

  // The app handles links inside its own tree only, and `main` can be swapped out mid-render, so the click happens in
  // the same browser step that finds `main`, retried until it exists.
  await page.waitForFunction((path) => {
    const main = document.querySelector("main")
    if (!main) return false

    const link = document.createElement("a")
    link.href = path
    main.append(link)
    link.click()
    link.remove()
    return true
  }, path)
  // The URL changes before the route's code loads, and the old screen stays until then. Each page sets its own title
  // once it renders, so the title says the new page is on screen.
  await page.waitForFunction((title) => document.title !== title, title)
}

// `TEST_A11Y_PATHS` checks only the listed pages while fixing a known failure.
const chosen = environment.accessibilityPaths.split(",").map((path) => path.trim()).filter(Boolean)

for (const theme of themes) {
  previewTest.describe(theme + " theme", () => {
    previewTest.describe.configure({ mode: "parallel" })
    previewTest.use({ colorScheme: theme })

    for (let shard = 0; shard < shards; shard++) {
      previewTest(
        "Console pages, part " + (shard + 1) + " of " + shards + ", have no serious accessibility violations",
        async ({ page }) => {
          const paths = (chosen.length ? chosen : consolePages).filter((_, index) => index % shards === shard)
          const found: Array<string> = []
          await page.goto(consoleOrigin + "/?preview=household")
          // The first move compares titles, so the starting page must have rendered and set its own.
          await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toBeVisible()
          for (const path of paths) {
            await visit(page, path)
            found.push(...await violations(page))
          }
          expect(found).toEqual([])
        }
      )
    }

    previewTest("Home and Auth have no serious accessibility violations", async ({ page }) => {
      previewTest.setTimeout(120_000)
      const found: Array<string> = []
      for (const scenario of ["owner", "household", "heavy", "fresh"]) {
        for (const path of ["/", "/auth"]) {
          await page.goto(home + path + "?preview=" + scenario)
          found.push(...(await violations(page)).map((entry) => scenario + " " + entry))
        }
      }
      expect(found).toEqual([])
    })

    previewTest("Share has no serious accessibility violations", async ({ page }) => {
      const found: Array<string> = []
      for (const scenario of ["file", "document", "drop", "expired"]) {
        await page.goto(share + "/?preview=" + scenario)
        found.push(...(await violations(page)).map((entry) => scenario + " " + entry))
      }
      expect(found).toEqual([])
    })
  })
}
