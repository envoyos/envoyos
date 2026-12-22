import { AxeBuilder } from "@axe-core/playwright"
import { expect, type Page } from "@playwright/test"

import { environment } from "../fixtures/Environment.ts"
import { previewTest } from "../fixtures/Isolation.ts"
import { previewOrigins } from "../fixtures/Origins.ts"

const { console: consoleOrigin, home, share } = previewOrigins

const themes = ["light", "dark"] as const

// The Console pages split into this many tests per theme, so Playwright's workers scan them in parallel.
const shards = 6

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

// The Console's pages are the links in its navigation landmarks, read from the page so new pages join the scan.
async function consolePages(page: Page) {
  const paths = new Set<string>(["/"])
  const read = async () => {
    const links = page.getByRole("navigation").locator("a[href^=\"/\"]")
    // The shell renders after the session opens, so an early read would find only the overview.
    await expect(links.first(), page.url()).toBeVisible()
    for (
      const href of await links.evaluateAll((links) => links.map((link) => link.getAttribute("href")!))
    ) paths.add(href.split("?")[0]!)
  }

  await page.goto(consoleOrigin + "/?preview=household")
  await read()
  // A set visits what joins it while it is iterated, so this follows section links found on each page.
  for (const path of paths) {
    await page.goto(consoleOrigin + path + "?preview=household")
    await read()
  }

  return [...paths].sort()
}

// `TEST_A11Y_PATHS` checks only the listed pages, which skips the walk while fixing a known failure.
const chosen = environment.accessibilityPaths.split(",").map((path) => path.trim()).filter(Boolean)

for (const theme of themes) {
  previewTest.describe(theme + " theme", () => {
    previewTest.describe.configure({ mode: "parallel" })
    previewTest.use({ colorScheme: theme })

    for (let shard = 0; shard < shards; shard++) {
      previewTest(
        "Console pages, part " + (shard + 1) + " of " + shards + ", have no serious accessibility violations",
        async ({ page, liveRequests }) => {
          previewTest.setTimeout(120_000)
          liveRequests.allow(
            consoleOrigin + "/search",
            "The Console's search page shares its path with Core's search API, and the scan opens it as a document"
          )
          const paths = chosen.length ? chosen : await consolePages(page)
          const found: Array<string> = []
          for (const path of paths.filter((_, index) => index % shards === shard)) {
            await page.goto(consoleOrigin + path + "?preview=household")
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
