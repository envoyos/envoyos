import { expect, test } from "@playwright/test"

const kit = "http://localhost:4167"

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

  for (const [step, count, minutes] of [[7, 206, 1435], [0, 96, 1425], [1441, 1, 0]] as const) {
    await page.getByLabel("Step " + step, { exact: true }).first().click()
    const options = page.getByRole("option")
    await expect(options).toHaveCount(count)
    await options.last().click()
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
  const rows = bulk.getByRole("checkbox", { name: "Select row" })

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
