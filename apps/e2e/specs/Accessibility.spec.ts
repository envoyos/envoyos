import { AxeBuilder } from "@axe-core/playwright"
import { expect, type Page } from "@playwright/test"

import { previewTest } from "../fixtures/Isolation.ts"
import { origins } from "../fixtures/Origins.ts"

const consoleOrigin = origins.api.replace("api.", "console.")
const home = origins.api.replace("api.", "")
const share = origins.api.replace("api.", "share.")

const themes = ["light", "dark"] as const

// Serious and critical WCAG 2.2 AA violations fail the scan. Minor and moderate ones are review items, not gates.
async function violations(page: Page) {
  // A preview page is ready once it has rendered text and nothing is still loading.
  await page.waitForFunction(() => document.body.innerText.trim() !== "")
  await expect(page.locator("[aria-busy='true']")).toHaveCount(0)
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

// The Console's pages are the links in its navigation landmarks, read from the page so new pages join the scan.
async function consolePages(page: Page) {
  const paths = new Set<string>(["/"])
  const read = async () => {
    for (
      const href of await page.getByRole("navigation").locator("a[href^=\"/\"]").evaluateAll((links) =>
        links.map((link) => link.getAttribute("href")!)
      )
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

for (const theme of themes) {
  previewTest.describe(theme + " theme", () => {
    previewTest.use({ colorScheme: theme })

    previewTest("Console pages have no serious accessibility violations", async ({ page }) => {
      previewTest.setTimeout(300_000)
      const found: Array<string> = []
      for (const path of await consolePages(page)) {
        await page.goto(consoleOrigin + path + "?preview=household")
        found.push(...await violations(page))
      }
      expect(found).toEqual([])
    })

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
