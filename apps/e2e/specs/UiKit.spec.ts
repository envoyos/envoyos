import { globSync } from "node:fs"

import { expect, test } from "@playwright/test"

import { kit } from "../fixtures/KitServer.ts"

test("a destructive hold requires uninterrupted primary input", async ({ page }) => {
  await page.goto(kit + "/components/alert-dialog")
  await page.getByRole("button", { name: "Erase data", exact: true }).click()
  const hold = page.getByRole("button", { name: "Hold to erase" })
  await hold.focus()
  await page.clock.install()

  await page.keyboard.down("Space")
  await page.keyboard.press("Shift+Tab")
  await page.keyboard.up("Space")
  await page.clock.fastForward(2000)
  await expect(hold).toBeVisible()

  await hold.hover()
  await page.mouse.down({ button: "right" })
  await page.clock.fastForward(2000)
  await page.mouse.up({ button: "right" })
  await expect(hold).toBeVisible()

  await hold.focus()
  await page.keyboard.down("Space")
  await page.clock.fastForward(2000)
  await page.keyboard.up("Space")
  await expect(page.getByText("No files", { exact: true })).toBeVisible()
})

test("a loading button also blocks native form submission", async ({ page }) => {
  await page.goto(kit + "/controls.html")
  const attempts = page.getByLabel("Attempts")
  await page.getByRole("button", { name: "Busy" }).evaluate((button: HTMLButtonElement) => button.click())
  await expect(attempts).toHaveText("0")

  await page.getByRole("button", { name: "Ready" }).click()
  await expect(attempts).toHaveText("1")
})

test("smooth chart lines stay between the first and last values of a steep rise", async ({ page }) => {
  await page.goto(kit + "/controls.html")
  const bounds = await page.locator("[aria-label=\"Samples\"] path").evaluate((path: SVGPathElement) => {
    const { y, height } = path.getBBox()
    return [y, y + height]
  })

  expect(bounds).toEqual([0, 100])
})

test("time slots include the last valid minute of the day for each step", async ({ page }) => {
  await page.goto(kit + "/controls.html")

  // The pickers share one value, and each also lists that value when it falls between its own steps.
  for (
    const [step, count, last, minutes] of [
      [7, 206, "23:55", 1435],
      [0, 97, "23:45", 1425],
      [1441, 2, "00:00", 0]
    ] as const
  ) {
    await page.getByLabel("Step " + step, { exact: true }).first().click()
    await expect(page.getByRole("option")).toHaveCount(count)
    await page.getByRole("option", { name: last, exact: true }).click()
    await expect(page.getByLabel("Minutes")).toHaveText(String(minutes))
  }
})

test("a theme choice survives a system change when browser storage is full", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" })
  await page.goto(kit + "/controls.html")
  await page.evaluate(() => {
    for (let size = 8 * 1024 * 1024; size >= 1; size /= 2) {
      try {
        localStorage.setItem(String(size), "x".repeat(size))
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "QuotaExceededError")) throw error
      }
    }
  })

  const dark = page.getByLabel("Dark", { exact: true })
  await dark.click()
  await page.emulateMedia({ colorScheme: "dark" })
  await page.emulateMedia({ colorScheme: "light" })

  expect(await page.evaluate(() => localStorage.getItem("workspace-theme"))).toBeNull()
  await expect(page.locator("html")).toHaveClass(/dark/)
  await expect(dark).toHaveAttribute("aria-checked", "true")
})

test("editing during validation invalidates that submission", async ({ page }) => {
  await page.goto(kit + "/controls.html")
  const draft = page.getByLabel("Draft")
  const submit = page.getByRole("button", { name: "Save", exact: true })
  const finish = page.getByRole("button", { name: "Finish validation" })

  await draft.fill("First")
  await submit.click()
  await draft.fill("Revised")
  await finish.click()
  await expect(submit).toBeEnabled()
  await expect(page.getByLabel("Saved")).toBeEmpty()

  await submit.click()
  await finish.click()
  await expect(page.getByLabel("Saved")).toHaveText("Revised")
})

test("the focused table owns row shortcuts while another is hovered", async ({ page }) => {
  await page.goto(kit + "/controls.html")
  const first = page.getByRole("region", { name: "First" })
  const second = page.getByRole("region", { name: "Second" })

  await first.getByRole("button").first().focus()
  await second.hover()
  await page.keyboard.press("j")

  await expect(first.locator("tr[data-focused]")).toHaveCount(1)
  await expect(second.locator("tr[data-focused]")).toHaveCount(0)
})

test("a range slider names its thumbs Start and End by default", async ({ page }) => {
  await page.goto(kit + "/controls.html")

  await expect(page.getByRole("slider", { name: "Start" })).toHaveValue("20")
  await expect(page.getByRole("slider", { name: "End" })).toHaveValue("80")
})

test("bulk actions receive only the selected rows the search shows", async ({ page }) => {
  await page.goto(kit + "/controls.html")
  const bulk = page.getByRole("region", { name: "Bulk" })
  const rows = bulk.getByRole("checkbox", { name: /^Select INV-/ })

  await rows.nth(0).click()
  await rows.nth(1).click()
  await bulk.getByRole("searchbox").fill("INV-1042")
  await expect(bulk.locator("tbody tr")).toHaveCount(1)

  await expect(bulk.getByText("1 selected", { exact: true }).first()).toBeVisible()
  await expect(bulk.getByLabel("Bulk rows")).toHaveText("INV-1042")
})

test("select all on a paginated table selects only the rows on its page", async ({ page }) => {
  await page.goto(kit + "/controls.html")
  const bulk = page.getByRole("region", { name: "Bulk" })

  await bulk.getByRole("checkbox", { name: /^Select all rows/ }).click()

  await expect(bulk.getByText("2 selected", { exact: true }).first()).toBeVisible()
  await expect(bulk.getByLabel("Bulk rows")).toHaveText("INV-1042,INV-1041")
})

test("Escape in a field outside a hovered table keeps its selection", async ({ page }) => {
  await page.goto(kit + "/controls.html")
  const bulk = page.getByRole("region", { name: "Bulk" })
  const rows = bulk.getByRole("checkbox", { name: /^Select INV-/ })

  await rows.nth(0).click()
  await rows.nth(1).click()
  await bulk.locator("tbody").hover()
  await page.getByLabel("Notes").focus()
  await page.keyboard.press("Escape")

  await expect(rows.nth(0)).toBeChecked()
  await expect(rows.nth(1)).toBeChecked()
})

test("Escape closes the Columns menu and keeps the selection", async ({ page }) => {
  await page.goto(kit + "/controls.html")
  const bulk = page.getByRole("region", { name: "Bulk" })
  const rows = bulk.getByRole("checkbox", { name: /^Select INV-/ })

  await rows.nth(0).click()
  await rows.nth(1).click()
  await bulk.getByRole("button", { name: "Columns" }).click()
  await expect(page.getByRole("menu")).toBeVisible()
  await bulk.locator("tbody").hover()
  await page.keyboard.press("Escape")

  await expect(page.getByRole("menu")).toBeHidden()
  await expect(rows.nth(0)).toBeChecked()
  await expect(rows.nth(1)).toBeChecked()
})

test("Escape in the table clears the search first, then the selection", async ({ page }) => {
  await page.goto(kit + "/controls.html")
  const bulk = page.getByRole("region", { name: "Bulk" })
  const search = bulk.getByRole("searchbox")
  const row = bulk.getByRole("checkbox", { name: /^Select INV-/ }).first()

  await row.click()
  await search.fill("INV")
  await search.press("Escape")
  await expect(search).toHaveValue("")
  await expect(row).toBeChecked()

  await row.focus()
  await page.keyboard.press("Escape")
  await expect(row).not.toBeChecked()
})

test("a data refresh keeps the current page", async ({ page }) => {
  await page.goto(kit + "/controls.html")
  const bulk = page.getByRole("region", { name: "Bulk" })
  const current = bulk.getByRole("navigation", { name: "Pagination" }).locator("[aria-current=page]")

  await bulk.getByRole("button", { name: "Next page" }).click()
  await expect(current).toHaveText("2")
  await page.getByRole("button", { name: "Reload rows" }).click()

  await expect(current).toHaveText("2")
  await expect(bulk.getByRole("cell", { name: "INV-1040", exact: true })).toBeVisible()
})

test("a new search returns the table to its first page", async ({ page }) => {
  await page.goto(kit + "/controls.html")
  const bulk = page.getByRole("region", { name: "Bulk" })
  const current = bulk.getByRole("navigation", { name: "Pagination" }).locator("[aria-current=page]")

  await bulk.getByRole("button", { name: "Next page" }).click()
  await expect(current).toHaveText("2")
  await bulk.getByRole("searchbox").fill("INV")

  await expect(current).toHaveText("1")
  await expect(bulk.getByRole("cell", { name: "INV-1042", exact: true })).toBeVisible()
})

test("a server error that arrives after an edit is still shown", async ({ page }) => {
  await page.goto(kit + "/controls.html")
  const handle = page.getByLabel("Handle")

  await handle.fill("envoy")
  await page.getByRole("button", { name: "Claim" }).click()
  await handle.pressSequentially("s")
  await page.getByRole("button", { name: "Finish submit" }).click()

  await expect(page.getByText("That handle is taken.")).toBeVisible()
  await expect(handle).toHaveAttribute("aria-invalid", "true")
})

test("a trigger rendered as a secondary button looks like one", async ({ page }) => {
  await page.goto(kit + "/controls.html")
  const look = (element: Element) => {
    const style = getComputedStyle(element)
    return [style.color, style.backgroundColor]
  }

  const plain = await page.getByRole("button", { name: "Plain secondary" }).evaluate(look)
  const rendered = await page.getByRole("button", { name: "Rendered secondary" }).evaluate(look)

  expect(rendered).toEqual(plain)
})

test("an illustration on a card covers its own lines with the card colour, not the page background", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" })
  await page.goto(kit + "/components/carousel")
  const drawing = page.getByLabel("Release notes").locator("svg[viewBox=\"0 0 96 96\"]").first()
  await expect(drawing).toBeVisible()

  const { fills, card, background } = await drawing.evaluate((svg) => {
    const probe = document.createElementNS("http://www.w3.org/2000/svg", "path")
    probe.setAttribute("fill", "var(--color-bg)")
    svg.append(probe)
    const background = getComputedStyle(probe).fill
    probe.remove()

    return {
      fills: Array.from(svg.querySelectorAll("[fill]:not([fill=none])"), (shape) => getComputedStyle(shape).fill),
      card: getComputedStyle(svg.parentElement!).backgroundColor,
      background
    }
  })

  expect(fills.length).toBeGreaterThan(0)
  expect(fills).not.toContain(background)
  expect(new Set(fills)).toEqual(new Set([card]))
})

// One test per page, so a slow first compile on the dev server stays inside each test's timeout and a failure names
// its page. The pages are the registry's: every file under apps/uikit/src/pages/<section>/.
const catalogPages = globSync("*/*.tsx", { cwd: new URL("../../uikit/src/pages/", import.meta.url) })
  .map((file) => "/" + file.replace(/\.tsx$/, ""))
  .sort()

test("the catalog has pages to render", () => {
  expect(catalogPages.length).toBeGreaterThan(80)
})

for (const path of catalogPages) {
  test("renders every catalog page without console errors: " + path, async ({ page }) => {
    const errors: Array<string> = []
    page.on("pageerror", (error) => errors.push(error.message))
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text())
    })

    await page.goto(kit + path)

    // Examples may render their own h1, so check the catalog page heading.
    await expect(page.locator("article h1").first()).toBeVisible()
    expect(errors).toEqual([])
  })
}
