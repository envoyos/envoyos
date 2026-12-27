/**
 * Home's desktop in preview and signed out: wallpapers, widgets, the dock, clocks and shortcuts.
 */
import { expect, type Page } from "@playwright/test"

import { openPanel } from "../fixtures/ConsolePreview.ts"
import { openOnLoad } from "../fixtures/HomePreview.ts"
import { previewTest } from "../fixtures/Isolation.ts"
import { origins, previewOrigins } from "../fixtures/Origins.ts"
import { policyTest } from "../fixtures/Policy.ts"

// Each test builds its own state, in a preview world, with mocked routes or on a page no other test changes, so the
// file's tests run across workers instead of one after another.
previewTest.describe.configure({ mode: "parallel" })

policyTest("signed-out Home restores browser preferences and opens apps from the dock", async ({ page }) => {
  // The parallel enrollment journey may still be claiming its fresh installation.
  await page.route("**/public/owner.json", (route) => route.fulfill({
    json: { setup: "complete", name: null, image: null }
  }))
  const downloads: Array<string> = []
  page.on("request", (request) => {
    if (request.url().endsWith(".zip")) downloads.push(request.url())
  })

  await page.goto(origins.home)
  await expect(page.locator("time")).toBeVisible()
  await page.getByRole("navigation", { name: "Dock" }).getByRole("button", { name: "Personalization" }).click()
  const settings = page.getByRole("dialog", { name: "Personalization" })
  const gargantua = settings.getByRole("button", { name: "Gargantua" })

  await expect(settings.getByRole("button", { name: "Dusk" })).toHaveAttribute("aria-pressed", "true")
  await expect(page.locator("[data-scene] canvas")).toHaveCount(0)

  await gargantua.click()
  const library = page.getByRole("dialog", { name: "Wallpapers" })
  const download = library.getByRole("button", { name: "Download", exact: true })

  await expect(download).toBeVisible()
  expect(downloads).toHaveLength(0)

  await download.click()
  await library.getByRole("button", { name: "Set wallpaper" }).click()
  await library.getByRole("button", { name: "Close window" }).click()
  await page.reload()

  await expect(gargantua).toHaveAttribute("aria-pressed", "true")
  await expect(page.locator("[data-scene='horizon'] img")).toBeVisible()
  await settings.getByRole("button", { name: "Close window" }).click()
  await page.keyboard.press("ControlOrMeta+k")
  await expect(page.getByRole("dialog", { name: "Search apps", exact: true })).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Open app search" })).toHaveCount(0)
  await page.getByRole("navigation", { name: "Dock" }).getByRole("link", { name: "UI kit" }).click()
  await expect(page).toHaveURL(origins.kit + "/")

  await page.goto(origins.home + "/auth")
  await expect(page.locator("[data-scene='horizon'] img")).toBeVisible()

  expect(downloads).toHaveLength(1)

  await page.goto(origins.home + "/auth?preview")
  await expect(page.locator("[data-scene='still'] img")).toBeVisible()
})

previewTest("Home drops shortcuts into the visible scrolled column", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 600 })
  await page.addInitScript(() => {
    const items = Array.from({ length: 65 }, (_, i) => ({
      id: "folder-" + i,
      name: "Folder " + i,
      folder: true,
      href: ""
    }))
    sessionStorage.setItem(
      "workspace.preview.home",
      JSON.stringify({
        "home.v2.layout": { items, parents: {}, names: {}, cells: {}, dock: [], hidden: [] }
      })
    )
  })
  await page.goto(origins.home + "/?preview")
  const grid = page.getByRole("listbox", { name: "Desktop shortcuts" })
  const source = grid.getByRole("option", { name: "Folder 0", exact: true })
  const target = grid.getByRole("option", { name: "Folder 62", exact: true })
  await target.scrollIntoViewIfNeeded()
  expect(await grid.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0)
  const destination = await target.evaluate((node) => [node.style.gridColumn, node.style.gridRow])
  const box = (await target.boundingBox())!
  await grid.evaluate((element, { x, y }) => {
    const dataTransfer = new DataTransfer()
    dataTransfer.setData("application/x-envoyos-app", "folder-0")
    element.dispatchEvent(new DragEvent("drop", { dataTransfer, bubbles: true, clientX: x + 10, clientY: y + 10 }))
  }, box)
  await expect.poll(() => source.evaluate((node) => [node.style.gridColumn, node.style.gridRow])).toEqual(destination)
})

previewTest("Home widgets isolate app actions, restore stacks and save personal designs", async ({ page }) => {
  await openOnLoad(page, "gallery")
  await page.goto(origins.home + "/?preview=owner")
  const button = (name: string) => page.getByRole("button", { name, exact: true })
  await button("Favorite Digital clock").click()
  await button("Favorites").click()
  await button("Add Digital clock").click()
  await button("All widgets").click()
  await button("Add Analog clock").click()
  await button("Preview Journal Writing goal").click()
  await page.getByLabel("Notebook", { exact: true }).click()
  await page.getByRole("option", { name: "Travel" }).click()
  await button("Add widget").click()

  await button("Create widget").click()
  await page.getByRole("radio", { name: "JSON" }).click()
  await page.getByLabel("Layout JSON").fill("[{\"kind\":\"text\",\"id\":\"bad\",\"parent\":\"missing\"}]")
  await expect(button("Add to desktop")).toBeDisabled()
  await page.getByRole("radio", { name: "AI draft" }).click()
  await page.getByLabel("Describe a widget").fill("Show my inbox and checklist")
  await button("Generate draft").click()
  await button("Use draft").click()
  await button("Add to desktop").click()
  await button("Close window").click()

  const widgets = page.getByRole("region", { name: "Widgets" })
  await expect(widgets.getByText("180 of 500 words")).toBeVisible()
  await widgets.getByLabel("Wrote today").click()
  await expect(widgets.getByText("500 of 500 words")).toBeVisible()
  await widgets.getByLabel("Plan the day").click()
  await button("Configure Digital clock").click()
  await page.getByLabel("Stack with", { exact: true }).click()
  await page.getByRole("option", { name: "Stack with Analog clock" }).click()
  await button("Save").click()

  await page.reload()
  // Home saves the board after a quiet moment. A change followed at once by a reload must still be kept.
  await button("Favorite Analog clock").click()
  await page.reload()
  await expect(button("Favorite Analog clock")).toHaveAttribute("aria-pressed", "true")
  await button("Close window").click()
  await expect(widgets.getByLabel("Plan the day")).toBeChecked()
  await button("Next widget").click()
  await expect(button("Configure Analog clock")).toBeVisible()
})

previewTest("Home skips the desktop background when tabbing", async ({ page }) => {
  await page.goto(origins.home + "/?preview=owner")
  await expect(page.getByRole("listbox", { name: "Desktop shortcuts" })).toBeVisible()

  for (let step = 0; step < 30; step++) {
    await page.keyboard.press("Tab")
    expect(await page.evaluate(() => document.activeElement?.hasAttribute("data-desktop-background"))).toBe(false)
  }
})

previewTest("Home names the dock item after the window it opens", async ({ page }) => {
  await page.goto(origins.home + "/?preview=owner")
  await page.getByRole("navigation", { name: "Dock" }).getByRole("button", { name: "Personalization" }).click()
  await expect(page.getByRole("dialog", { name: "Personalization" })).toBeVisible()
})

previewTest("Home keeps apps on the desktop and says when the server is unreachable", async ({ page }) => {
  await page.goto(origins.home + "/?preview=owner")
  const journal = page.getByRole("listbox", { name: "Desktop shortcuts" }).getByRole("option", { name: "Journal" })
  await expect(journal).toBeVisible()

  const panel = await openPanel(page, "Network")
  await panel.getByLabel("Every area").selectOption("offline")
  await panel.getByRole("button", { name: "Close preview controls" }).click()
  // Home reads its summary again when the page becomes visible.
  await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")))

  await expect(page.getByText("Can’t reach your server.")).toBeVisible()
  await expect(journal).toBeVisible()
})

previewTest.describe("in Tokyo", () => {
  previewTest.use({ timezoneId: "Asia/Tokyo" })

  previewTest("Home shows the desktop clock in the device zone", async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-12-22T00:30:00Z"))
    await page.goto(origins.home + "/?preview=owner")
    await expect(page.locator("header time")).toContainText("09:30")
  })
})

previewTest(
  "Home keeps imported images private, restores favorites and switches to a timed wallpaper",
  async ({ page, liveRequests }) => {
    liveRequests.allow(
      origins.home + "/dist/wallpapers",
      "Home downloads wallpaper packs from the static files beside its build, not from Core"
    )
    await openOnLoad(page, "wallpapers")
    await page.goto(origins.home + "/?preview=owner")
    const library = page.getByRole("dialog", { name: "Wallpapers" })
    const wallpaper = library.getByRole("button", { name: /^space/ })

    await library.getByRole("button", { name: /^Kamakura crossing/ }).click()
    await library.getByRole("button", { name: "Download", exact: true }).click()
    await expect(library.getByRole("button", { name: "Set wallpaper" })).toBeVisible()

    await library.getByLabel("Import wallpapers").setInputFiles(
      new URL("../../home/src/wallpapers/space.webp", import.meta.url).pathname
    )
    await expect(wallpaper).toHaveAttribute("aria-pressed", "true")
    await expect(library.getByText("Stored on this device")).toBeVisible()
    await library.getByRole("button", { name: "Set wallpaper" }).click()
    await library.getByRole("button", { name: "Favorite", exact: true }).click()
    await page.reload()

    await expect(wallpaper).toHaveAttribute("aria-pressed", "true")
    await expect(library.getByRole("button", { name: "Favorite", exact: true })).toHaveAttribute("aria-pressed", "true")
    await library.getByRole("button", { name: "Rotation", exact: true }).click()
    await library.getByRole("radio", { name: "Schedule", exact: true }).click()
    await library.getByRole("combobox", { name: "Scheduled wallpaper" }).click()
    await page.getByRole("option", { name: "Kamakura crossing" }).click()
    await library.getByRole("combobox", { name: "Local time minute" }).click()
    await page.getByRole("option", { name: "07", exact: true }).click()
    await library.getByRole("button", { name: "Set time" }).click()

    await expect(library.getByRole("button", { name: "Remove 08:07" })).toBeVisible()

    await library.getByRole("button", { name: "Start schedule" }).click()

    await expect(page.locator("[data-scene='garden'] canvas[data-ready]")).toBeAttached()
  }
)

previewTest("Home shows times on the owner's chosen clock", async ({ page }) => {
  await page.goto(origins.home + "/?preview")
  const clock = page.locator("time").first()
  // The clock shows the date first, as in "Tue, Dec 22" and "20:55".
  await expect(clock).toHaveText(/\d{2}:\d{2}$/)
  await expect(clock).not.toHaveText(/AM|PM/)

  await page.getByRole("navigation", { name: "Dock" }).getByRole("button", { name: "Personalization" }).click()
  const settings = page.getByRole("dialog", { name: "Personalization" })
  await settings.getByText("Desktop", { exact: true }).click()
  await settings.getByText("12-hour", { exact: true }).click()

  await expect(clock).toHaveText(/\d{1,2}:\d{2}\s?(AM|PM)/)
  await page.reload()
  await expect(page.locator("time").first()).toHaveText(/\d{1,2}:\d{2}\s?(AM|PM)/)
})

previewTest("Home restores desktop preferences and launches registered actions", async ({ page, liveRequests }) => {
  liveRequests.allow(
    origins.home + "/dist/wallpapers",
    "Home downloads wallpaper packs from the static files beside its build, not from Core"
  )
  await page.goto(origins.home + "/?preview")
  const dock = page.getByRole("navigation", { name: "Dock" })
  await dock.getByRole("button", { name: "Personalization" }).click()
  const settings = page.getByRole("dialog", { name: "Personalization" })
  const traffic = settings.getByRole("button", { name: "Traffic", exact: true })

  const wallpapers = page.getByRole("dialog", { name: "Wallpapers" })

  async function install(name: string) {
    await settings.getByRole("button", { name }).click()
    await wallpapers.getByRole("button", { name: "Download", exact: true }).click()
    await wallpapers.getByRole("button", { name: "Set wallpaper" }).click()
    await wallpapers.getByRole("button", { name: "Close window" }).click()
  }

  await install("Kamakura crossing")
  await expect(traffic).toHaveAttribute("aria-pressed", "true")

  await traffic.click()

  await expect(traffic).toHaveAttribute("aria-pressed", "false")

  await install("Orbital Dawn")
  await expect(settings.getByRole("button", { name: "Sunrise", exact: true })).toHaveAttribute("aria-pressed", "true")
  await expect(page.locator("[data-scene='orbit'] img")).toBeVisible()

  // Exercise the animation clock even on browser runners without WebGPU.
  await settings.getByRole("button", { name: "Kamakura crossing" }).click()
  const crossing = page.locator("[data-scene='garden'] canvas[data-ready]")
  const snapshot = () => crossing.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL("image/webp", 0.3))

  await page.emulateMedia({ reducedMotion: "reduce" })
  await expect.poll(async () => {
    const start = await snapshot()
    await crossing.evaluate(() => new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    }))

    return await snapshot() === start
  }).toBe(true)

  const frozen = await snapshot()
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await expect.poll(async () => await snapshot() !== frozen).toBe(true)
  await expect(settings.getByRole("button", { name: "Train", exact: true })).toHaveAttribute("aria-pressed", "true")
  await settings.getByText("Widgets", { exact: true }).click()
  await settings.getByLabel("Show Journal Writing", { exact: true }).click()
  await settings.getByLabel("Show Journal Quick links").click()
  await settings.getByRole("button", { name: "Sticky note" }).click()
  const editor = page.getByRole("dialog", { name: "Add sticky note" })
  await editor.getByLabel("Title").fill("Weekend")
  await editor.getByLabel("Note", { exact: true }).fill("Pack hiking gear")
  await editor.getByRole("button", { name: "Add widget" }).click()
  await page.reload()
  await expect(settings.getByRole("button", { name: "Kamakura crossing" })).toHaveAttribute("aria-pressed", "true")
  await expect(traffic).toHaveAttribute("aria-pressed", "false")
  await settings.getByRole("button", { name: "Close window" }).click()
  const rail = page.getByRole("region", { name: "Widgets" })
  await expect(rail.getByText("Pack hiking gear")).toBeVisible()
  await expect(rail.getByRole("link", { name: /Journal Writing/ }).getByRole("img")).toBeVisible()
  await expect(rail.getByRole("link", { name: "Favorites" })).toHaveAttribute(
    "href",
    "https://journal.example.com/favorites"
  )

  await dock.getByRole("button", { name: "Apps" }).click()
  await page.getByRole("button", { name: "New folder", exact: true }).click()
  const folder = page.getByRole("dialog", { name: "New folder" })
  await folder.getByLabel("Name").fill("Reading")
  await folder.getByRole("button", { name: "Create" }).click()
  await expect(page.getByRole("listbox", { name: "Desktop shortcuts" }).getByText("Reading")).toBeVisible()
  const library = page.getByRole("dialog", { name: "Apps", exact: true })
  await expect(library.getByRole("link", { name: /Write an entry/ }))
    .toHaveAttribute("href", "https://journal.example.com/new")
  await library.getByRole("button", { name: /Reading Folder/ }).click()
  await page.getByRole("dialog", { name: "Reading" }).getByRole("button", { name: "New shortcut" }).click()
  const shortcut = page.getByRole("dialog", { name: "New shortcut" })
  await shortcut.getByLabel("Name").fill("Chapter one")
  await shortcut.getByLabel("Address").fill("https://example.com/chapter")
  await library.getByRole("button", { name: "Actions for Reading" }).focus()
  await page.keyboard.press("Enter")
  await page.getByRole("menuitem", { name: "Delete folder" }).click()
  await library.getByRole("button", { name: "Delete", exact: true }).click()
  await shortcut.getByRole("button", { name: "Create" }).focus()
  await page.keyboard.press("Enter")
  await expect(page.getByRole("listbox", { name: "Desktop shortcuts" }).getByText("Chapter one")).toBeVisible()
})

previewTest("Home sends text an app shares to the app the owner picks, once", async ({ page }) => {
  const intent = previewOrigins.home + "/intent/00000000-0000-4000-8000-000000000401"
  const heading = page.getByRole("heading", { level: 1 })
  const apps = page.getByRole("list", { name: "Apps" })

  // The page names the source app from the world, whatever the address claims.
  await page.goto(intent + "?preview=household&source=Tide")
  await expect(heading).toHaveText("Journal wants to share text")
  await expect(page.getByText("Milk, eggs, flour and two lemons")).toBeVisible()
  await expect(apps.getByRole("button")).toContainText(["Add as a task", "Save as a recipe"])

  await apps.getByRole("button", { name: /Add as a task/ }).click()
  await expect(heading).toHaveText("Sent to Tide")

  await page.reload()
  await expect(heading).toHaveText("This request was already sent")
  await expect(apps).toHaveCount(0)

  await page.goto(previewOrigins.home + "/intent/00000000-0000-4000-8000-000000000402?preview=household")
  await expect(heading).toHaveText("This request expired")
})

previewTest.describe("Home's palette", () => {
  const desktop = previewOrigins.home + "/?preview=household"
  const search = (page: Page) => page.getByRole("combobox", { name: "Search apps, records and actions" })

  // The palette loads on first use, so typing waits until its field has focus.
  async function openPalette(page: Page) {
    await page.goto(desktop)
    await expect(page.getByRole("listbox", { name: "Desktop shortcuts" })).toBeVisible()
    await page.keyboard.press("ControlOrMeta+k")
    await expect(search(page)).toBeFocused()
  }

  previewTest("finds a record and opens it from the keyboard alone", async ({ page, liveRequests }) => {
    liveRequests.allow("https://journal.example.com", "the fixture record's page, answered by a route")
    await page.route("https://journal.example.com/**", (route) => route.fulfill({ body: "Journal" }))
    await openPalette(page)
    const palette = page.getByRole("dialog", { name: "Search Home" })
    await page.keyboard.type("Lisbon")
    await expect(palette.getByRole("option", { name: /Lisbon trip notes/ }).first()).toBeVisible()
    await expect(palette.getByRole("group", { name: "Open with" }).getByRole("option")).not.toHaveCount(0)
    await page.keyboard.press("Enter")

    await expect(page).toHaveURL("https://journal.example.com/entries/lisbon")
  })

  previewTest("runs an action with no input and says when it finished", async ({ page }) => {
    await openPalette(page)
    await page.keyboard.type("Sync notebooks")
    await page.keyboard.press("Enter")

    await expect(page.getByText("Sync notebooks finished.", { exact: true })).toBeVisible()
    await expect(page.getByRole("dialog", { name: "Search Home" })).toHaveCount(0)
  })

  previewTest("captures text to the app chosen for quick capture", async ({ page }) => {
    await openPalette(page)
    await page.keyboard.type("Quick capture")
    await page.keyboard.press("Enter")
    const capture = page.getByRole("dialog", { name: "Quick capture" })
    await capture.getByLabel("Capture").fill("Call the plumber")
    await capture.getByRole("button", { name: "Send to Tide" }).click()

    await expect(page.getByText("Sent to Tide.", { exact: true })).toBeVisible()
  })

  previewTest.describe("on a phone", () => {
    previewTest.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

    previewTest("opens from the desktop menu", async ({ page }) => {
      await page.goto(desktop)
      await page.getByRole("menubar", { name: "Desktop menu" }).getByRole("menuitem").first().click()
      await page.getByRole("menuitem", { name: "Search…" }).click()

      await expect(page.getByRole("dialog", { name: "Search Home" })).toBeVisible()
      await expect(search(page)).toBeFocused()
    })
  })
})

previewTest("Home lists what happened across apps, by the records' titles", async ({ page }) => {
  await page.goto(previewOrigins.home + "/activity?preview=household")

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Activity")
  const event = page.getByRole("listitem").filter({ hasText: "Entry created in Journal" }).first()
  await expect(event).toBeVisible()
  await expect(event.getByText("Lisbon trip notes")).toBeVisible()

  await page.reload()
  await expect(event).toBeVisible()
})
