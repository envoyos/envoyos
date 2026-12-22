import { expect } from "@playwright/test"
import { generateKeyPairSync, sign } from "node:crypto"

import { openPanel, previewAct } from "../fixtures/ConsolePreview.ts"
import { openOnLoad } from "../fixtures/HomePreview.ts"
import { previewTest } from "../fixtures/Isolation.ts"
import { origins } from "../fixtures/Origins.ts"
import { policyTest } from "../fixtures/Policy.ts"
import { apiOAuthJourney, toolsJourney } from "../fixtures/Tools.ts"

const home = origins.api.replace("api.", "")
const kit = origins.api.replace("api.", "ui.")

policyTest("signed-out Home restores browser preferences and opens apps from the dock", async ({ page }) => {
  // The parallel enrollment journey may still be claiming its fresh installation.
  await page.route("**/public/owner.json", (route) => route.fulfill({
    json: { setup: "complete", name: null, image: null }
  }))
  const downloads: Array<string> = []
  page.on("request", (request) => {
    if (request.url().endsWith(".zip")) downloads.push(request.url())
  })

  await page.goto(home)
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
  await expect(page.locator("[data-scene='Gargantua'] img")).toBeVisible()
  await settings.getByRole("button", { name: "Close window" }).click()
  await page.keyboard.press("ControlOrMeta+k")
  await expect(page.getByRole("dialog", { name: "Search apps", exact: true })).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Open app search" })).toHaveCount(0)
  await page.getByRole("navigation", { name: "Dock" }).getByRole("link", { name: "UI kit" }).click()
  await expect(page).toHaveURL(kit + "/")

  await page.goto(home + "/auth")
  await expect(page.locator("[data-scene='Gargantua'] img")).toBeVisible()

  expect(downloads).toHaveLength(1)

  await page.goto(home + "/auth?preview")
  await expect(page.locator("[data-scene='Dusk'] img")).toBeVisible()
})

policyTest("Home preserves codes across failed requests and ignores revoke links", async ({ page }) => {
  await page.route("**/public/owner.json", (route) => route.fulfill({
    json: { setup: "complete", name: null, image: null }
  }))
  await page.route("**/identity/**", (route) => route.fulfill({ status: 503 }))
  await page.goto(home + "/auth?preview=off")
  await page.getByRole("button", { name: "More options" }).click()
  await page.getByText("Join a workspace").click()
  const invitation = page.getByLabel("Invitation code", { exact: true })
  await invitation.fill("test-invitation")
  await page.locator("#claim").click()
  await expect(page.locator("#status")).toContainText("Could not claim")
  await expect(invitation).toHaveValue("test-invitation")
  await page.getByText("Join a workspace").click()
  await page.getByText("Recover access").click()
  const recovery = page.getByLabel("Recovery code", { exact: true })
  await expect(recovery).toHaveValue("")
  // Home refuses a malformed recovery code before sending, so this one has the 43-character shape.
  const code = "test-recovery-".padEnd(43, "0")
  await recovery.fill(code)
  await page.locator("[data-mode=recover]").click()
  await expect(page.locator("#status")).toContainText("Couldn’t verify your identity")
  await expect(recovery).toHaveValue(code)
  await page.getByText("Recover access").click()
  await page.getByText("Pair a device").click()
  const pairing = page.locator("#pairing")
  await pairing.fill("ABCD-EF01-2345-6789")
  await page.locator("#inspect").click()
  await expect(page.locator("#status")).toContainText("Check the pairing code")
  await expect(pairing).toHaveValue("ABCD-EF01-2345-6789")
  await expect(page.locator("#verify-pairing")).toBeVisible()
  await page.route("**/identity/inspect", (route) => route.fulfill({
    json: {
      label: "Test",
      resource: null,
      kind: "device",
      app: "alpha",
      actions: ["read"],
      pairUntil: Date.now() + 60000
    }
  }))
  await page.locator("#inspect").click()
  await expect(page.locator("#approve")).toBeVisible()
  await expect(pairing).toHaveValue("")
  await expect(invitation).toHaveValue("")
  await expect(recovery).toHaveValue("")
  await page.goto(home + "/auth?revoke=revoke&id=79efb8ed-cb82-4ff8-b58e-4d74106d3d4d")
  await expect(page.locator("#passkeys")).toBeVisible()
  await expect(page.locator("#review")).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Revoke access" })).toHaveCount(0)
  await expect(page.locator("#status")).toBeEmpty()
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
  await page.goto(home + "/?preview")
  const grid = page.getByRole("listbox", { name: "Desktop shortcuts" })
  const source = grid.getByRole("option", { name: "Folder 0", exact: true })
  const target = grid.getByRole("option", { name: "Folder 62", exact: true })
  await target.scrollIntoViewIfNeeded()
  expect(await grid.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0)
  const destination = await target.evaluate((node) => [node.style.gridColumn, node.style.gridRow])
  await grid.evaluate((element) => {
    const destination = element.querySelector("[aria-label=\"Folder 62\"]")!.getBoundingClientRect()
    const dataTransfer = new DataTransfer()
    dataTransfer.setData("application/x-envoyos-app", "folder-0")
    element.dispatchEvent(new DragEvent("drop", {
      dataTransfer,
      bubbles: true,
      clientX: destination.left + 10,
      clientY: destination.top + 10
    }))
  })
  await expect.poll(() => source.evaluate((node) => [node.style.gridColumn, node.style.gridRow])).toEqual(destination)
})

previewTest("Home widgets isolate app actions, restore stacks and save personal designs", async ({ page }) => {
  await openOnLoad(page, "gallery")
  await page.goto(home + "/?preview=owner")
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
  await button("JSON").click()
  await page.getByLabel("Layout JSON").fill("[{\"kind\":\"text\",\"id\":\"bad\",\"parent\":\"missing\"}]")
  await expect(button("Add to desktop")).toBeDisabled()
  await button("AI draft").click()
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
  await page.goto(home + "/?preview=owner")
  await expect(page.getByRole("listbox", { name: "Desktop shortcuts" })).toBeVisible()

  for (let step = 0; step < 30; step++) {
    await page.keyboard.press("Tab")
    expect(await page.evaluate(() => document.activeElement?.hasAttribute("data-desktop-background"))).toBe(false)
  }
})

previewTest("Home names the dock item after the window it opens", async ({ page }) => {
  await page.goto(home + "/?preview=owner")
  await page.getByRole("navigation", { name: "Dock" }).getByRole("button", { name: "Personalization" }).click()
  await expect(page.getByRole("dialog", { name: "Personalization" })).toBeVisible()
})

previewTest("Home keeps apps on the desktop and says when the server is unreachable", async ({ page }) => {
  await page.goto(home + "/?preview=owner")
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
    await page.goto(home + "/?preview=owner")
    await expect(page.locator("header time")).toContainText("09:30")
  })
})

previewTest(
  "Home keeps imported images private, restores favorites and switches to a timed wallpaper",
  async ({ page, liveRequests }) => {
    liveRequests.allow(
      home + "/dist/wallpapers",
      "Home downloads wallpaper packs from the static files beside its build, not from Core"
    )
    await openOnLoad(page, "wallpapers")
    await page.goto(home + "/?preview=owner")
    const library = page.getByRole("dialog", { name: "Wallpapers" })
    const wallpaper = library.getByRole("button", { name: "Preview space", exact: true })

    await library.getByRole("button", { name: "Preview Kamakura crossing" }).click()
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
    await library.getByRole("button", { name: "Schedule", exact: true }).click()
    await library.getByRole("combobox", { name: "Scheduled wallpaper" }).click()
    await page.getByRole("option", { name: "Kamakura crossing" }).click()
    await library.getByRole("combobox", { name: "Local time minute" }).click()
    await page.getByRole("option", { name: "07", exact: true }).click()
    await library.getByRole("button", { name: "Set time" }).click()

    await expect(library.getByRole("button", { name: "Remove 08:07" })).toBeVisible()

    await library.getByRole("button", { name: "Start schedule" }).click()

    await expect(page.locator("[data-scene='Kamakura crossing'] canvas[data-ready]")).toBeAttached()
  }
)

previewTest("Home shows times on the owner's chosen clock", async ({ page }) => {
  await page.goto(home + "/?preview")
  const clock = page.locator("time").first()
  await expect(clock).toHaveText(/\b\d{2}:\d{2}\b/)
  await expect(clock).not.toHaveText(/AM|PM/)

  await page.getByRole("navigation", { name: "Dock" }).getByRole("button", { name: "Settings" }).click()
  const settings = page.getByRole("dialog", { name: "Personalization" })
  await settings.getByText("Desktop", { exact: true }).click()
  await settings.getByText("12-hour", { exact: true }).click()

  await expect(clock).toHaveText(/\d{1,2}:\d{2}\s?(AM|PM)/)
  await page.reload()
  await expect(page.locator("time").first()).toHaveText(/\d{1,2}:\d{2}\s?(AM|PM)/)
})

previewTest("Home restores desktop preferences and launches registered actions", async ({ page, liveRequests }) => {
  liveRequests.allow(
    home + "/dist/wallpapers",
    "Home downloads wallpaper packs from the static files beside its build, not from Core"
  )
  await page.goto(home + "/?preview")
  const dock = page.getByRole("navigation", { name: "Dock" })
  await dock.getByRole("button", { name: "Settings" }).click()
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
  await expect(page.locator("[data-scene='Orbital Dawn'] img")).toBeVisible()

  // Exercise the animation clock even on browser runners without WebGPU.
  await settings.getByRole("button", { name: "Kamakura crossing" }).click()
  const crossing = page.locator("[data-scene=\"Kamakura crossing\"] canvas[data-ready]")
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

  await dock.getByRole("button", { name: "Applications" }).click()
  await page.getByRole("button", { name: "New folder", exact: true }).click()
  const folder = page.getByRole("dialog", { name: "New folder" })
  await folder.getByLabel("Name").fill("Reading")
  await folder.getByRole("button", { name: "Create" }).click()
  await expect(page.getByRole("listbox", { name: "Desktop shortcuts" }).getByText("Reading")).toBeVisible()
  const library = page.getByRole("dialog", { name: "Applications", exact: true })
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

policyTest("catalog keeps the selected theme across deep links and reloads", async ({ page }) => {
  await page.goto(kit + "/components/button")
  await expect(page).toHaveTitle("Button")
  await page.getByLabel("Dark", { exact: true }).click()
  await page.reload()

  await expect(page.locator("html")).toHaveCSS("background-color", "lch(5.52 0.4 272)")
  await expect(page.getByRole("button", { name: "Show code" }).first()).toBeVisible()
  const inset = page.getByRole("main").first()
  await inset.evaluate((element) => element.scrollTop = 200)
  await expect.poll(() => inset.evaluate((element) => element.scrollTop)).toBeGreaterThan(0)
  expect(await page.evaluate(() => window.scrollY)).toBe(0)

  await page.getByRole("button", { name: "Show code" }).first().click()
  await expect(page.getByRole("button", { name: "Hide code" })).toBeVisible()

  await page.getByLabel("Light", { exact: true }).click()
  await expect(page.locator("html")).toHaveCSS("background-color", "lch(97.94 0.5 282)")
})

previewTest("catalog reports a blocked clipboard without claiming success", async ({ page }) => {
  await page.context().grantPermissions([], { origin: kit })
  await page.goto(kit + "/foundations/icons?preview")
  const copy = page.getByRole("button", { name: "Copy code" })

  await copy.click()

  await expect(page.getByText("Couldn’t copy", { exact: true })).toBeVisible()
  await expect(copy).toBeVisible()
})

previewTest("carousel page targets remain distinct after a selection", async ({ page }) => {
  await page.goto(kit + "/components/carousel?preview")
  const tabs = page.getByLabel("Workspaces", { exact: true }).getByRole("tab")

  for (const index of [1, 2, 0]) {
    const tab = tabs.nth(index)

    await tab.click()
    await expect(tab).toHaveAttribute("aria-selected", "true")
  }
})

policyTest("mobile catalog search opens a page and returns focus on Escape", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 720 })
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto(kit + "/components/button")

  const open = page.getByRole("button", { name: "Open navigation" })
  await open.click()
  await page.getByLabel("Search pages").fill("Colors")
  await page.getByRole("link", { name: "Colors", exact: true }).click()

  await expect(page).toHaveURL(kit + "/foundations/colors")
  await expect(page.getByText("Indigo", { exact: true })).toBeVisible()
  await expect(page.locator("body")).toHaveJSProperty("scrollWidth", 360)

  await open.click()
  await page.keyboard.press("Escape")
  await expect(open).toBeFocused()
})

previewTest("screen previews are linkable and cannot submit live operations", async ({ page, liveRequests }) => {
  const widgets = page.getByRole("region", { name: "Widgets" })
  const journal = page.getByRole("navigation", { name: "Dock" }).getByRole("link", { name: "Journal" })
  const panel = page.getByRole("dialog", { name: "Preview" })

  // A fresh install has no owner yet, so Home sends the browser to first setup.
  await page.goto(home + "/?preview=fresh")
  await expect(page).toHaveURL(home + "/auth")
  await expect(page.getByRole("button", { name: "Set up workspace", exact: true })).toBeVisible()

  await page.goto(home + "/?preview=owner")
  await expect(journal).toBeVisible()
  await expect(widgets).toContainText(/Unread\s*1\s*Approvals\s*0\s*Recent runs\s*1\b/, { useInnerText: true })

  // An offline dashboard keeps the calendar but has no summary to count.
  await page.keyboard.press("Control+.")
  await panel.getByRole("button", { name: "Network", exact: true }).click()
  await panel.getByRole("combobox", { name: "Dashboard" }).selectOption("offline")
  await page.reload()
  await expect(widgets.getByRole("button", { name: /^Open Calendar,/ })).toBeVisible()
  await expect(widgets.getByText("Unread")).toHaveCount(0)

  await page.keyboard.press("Control+.")
  await panel.getByRole("button", { name: "Network", exact: true }).click()
  await panel.getByRole("combobox", { name: "Dashboard" }).selectOption("normal")
  await expect(widgets).toContainText(/Unread\s*1\s*Approvals\s*0\s*Recent runs\s*1\b/, { useInnerText: true })

  await page.goto(home + "/auth?preview")
  await expect(page.getByText("Manage owner access")).toBeHidden()
  await expect(page.getByRole("radiogroup", { name: "Theme" })).toHaveCount(0)
  await expect(page.locator("#welcome [name=username]")).toBeVisible()

  // The owner scenario's first recovery code, typed into the real form, ends on new codes.
  await page.getByRole("button", { name: "More options" }).click()
  await page.getByText("Recover access").click()
  await page.getByLabel("Recovery code", { exact: true }).fill("recovery-1-1-".padEnd(43, "0"))
  const recover = page.locator("[data-password=recover]")
  await recover.getByLabel("Username", { exact: true }).fill("alex")
  await recover.getByLabel("New password", { exact: true }).fill("a-new-preview-password")
  await recover.getByLabel("Repeat password", { exact: true }).fill("a-new-preview-password")
  await recover.getByRole("button", { name: "Reset with recovery code" }).click()
  await expect(page.locator("#codes")).not.toBeEmpty()

  liveRequests.allow(home + "/public/owner.json", "The last step turns preview off and page.route answers the request")
  await page.route("**/public/owner.json", (route) => route.fulfill({
    json: { setup: "complete", name: null, image: null }
  }))
  await page.goto(home + "/auth?preview=off")
  await expect(page.locator("#login")).toBeVisible()
  await expect(page.getByRole("button", { name: /^Preview controls/ })).toHaveCount(0)
})

previewTest("Share redeems a link in preview", async ({ page }) => {
  const share = origins.api.replace("api.", "share.")
  const message = page.locator("#message")

  await page.goto(share + "/?preview=file")
  await page.getByRole("button", { name: "Open shared item" }).click()
  await expect(page.getByRole("heading", { name: "Project notes.txt" })).toBeVisible()
  await expect(page.locator("#preview")).toContainText("Release checklist")

  await page.getByRole("button", { name: /^Preview controls/ }).click()
  await page.getByRole("navigation", { name: "Preview sections" }).getByRole("button", { name: "Go to" }).click()
  await page.getByRole("button", { name: /Budget, with a passphrase/ }).click()

  await page.getByLabel("Passphrase").fill("south-harbor")
  await page.getByRole("button", { name: "Open shared item" }).click()
  await expect(message).toContainText("Couldn’t open this link.")
  await page.getByLabel("Passphrase").fill("north-harbor")
  await page.getByRole("button", { name: "Open shared item" }).click()
  await expect(page.getByRole("heading", { name: "Budget.csv" })).toBeVisible()
})

previewTest("Share previews let recipients pause and resume a file through the served upload API", async ({ page }) => {
  const share = origins.api.replace("api.", "share.")

  await page.goto(share + "/?preview=drop")
  await page.getByRole("button", { name: "Open shared item" }).click()
  await page.getByLabel("File to send").setInputFiles({
    name: "draft.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Private draft")
  })
  await expect(page.getByText("draft.txt")).toBeVisible()
  await page.getByRole("button", { name: "Send file" }).click()
  await page.getByRole("button", { name: "Pause upload" }).click()
  await expect(page.locator("#message")).toHaveText("Upload paused. Resume with the same file or discard it.")
  await page.getByRole("button", { name: "Resume upload" }).click()
  await expect(page.locator("#message")).toHaveText("File sent.")
  await expect(page.getByRole("button", { name: "Send file" })).toBeDisabled()
})

previewTest("a failed workflow keeps its identifier readable and restores keyboard focus", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 720 })
  await page.goto(kit + "/components/workflow?preview")

  const retry = page.getByRole("button", { name: "Retry", exact: true })
  await retry.focus()
  await retry.press("Enter")
  await expect(page.getByRole("dialog")).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(retry).toBeFocused()
  await expect(page.locator("body")).toHaveJSProperty("scrollWidth", 360)
  await retry.click()
  await page.getByRole("button", { name: "Retry run" }).click()
  await expect(page.getByRole("main").getByRole("status")).toContainText("Retry queued")
})

previewTest(
  "Console guides a fresh owner through the selected installation without contacting a host in preview",
  async ({ page }) => {
    await page.goto(origins.api.replace("api.", "console.") + "/?preview=fresh")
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

previewTest(
  "Console preview retries a failed run locally and keeps the mobile inspector within the viewport",
  async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(origins.api.replace("api.", "console.") + "/runs?preview=household")
    const chart = page.getByRole("region", { name: "Runs by status" })
    await chart.getByRole("button", { name: /failed/i }).click()
    // The household has two failed runs; Drive thumbnails is the newest.
    await expect(page.locator("main tbody tr")).toHaveCount(2)
    await page.locator("main tbody tr [data-record]").first().click()
    const properties = page.getByLabel("Properties", { exact: true })
    await expect(properties.getByRole("link", { name: "View logs" })).toHaveAttribute(
      "href",
      /\/logs\?.*trace=00000004000040008000000000000001/
    )
    await properties.getByRole("button", { name: "Retry run" }).click()
    await page.getByRole("dialog").getByRole("button", { name: "Retry run" }).click()
    // A retry queues a new run that links the failed one.
    await expect(properties).toContainText(/queued/i)
    await expect(properties.getByRole("link", { name: "Parent run" })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
    await properties.getByRole("button", { name: "Back" }).click()
    await page.getByRole("button", { name: "Open navigation" }).click()
    await page.getByRole("link", { name: "Applications", exact: true }).click()
    await expect(page.getByRole("heading", { name: "Applications", exact: true })).toBeVisible()
  }
)

previewTest("Console shows a focus ring on its icon buttons", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(origins.api.replace("api.", "console.") + "/overview?preview=household")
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

previewTest("Console shows a reconciling run as waiting for the owner", async ({ page }) => {
  await page.goto(
    origins.api.replace("api.", "console.") + "/runs/00000004-0000-4000-8000-000000000004?preview=household"
  )

  const main = page.getByRole("main")

  await expect(main.getByText("Needs your check").first()).toBeVisible()
  await expect(main).toContainText("Check whether the provider finished the Deliver step.")
})

previewTest("a queue row's cancel changes that run alone, and a run opens directly after reload", async ({ page }) => {
  const consoleOrigin = origins.api.replace("api.", "console.")
  await page.goto(consoleOrigin + "/queues?preview=household")
  const running = page.getByRole("button", { name: "Cancel run Tide mail sync" })
  const queued = page.getByRole("button", { name: "Cancel run Tide people stats" })
  await running.click()
  await page.getByRole("dialog").getByRole("button", { name: "Cancel run", exact: true }).click()
  await expect(page.getByRole("region", { name: "Notifications" })).toContainText("Cancellation requested")
  await expect(running).toHaveCount(0)
  await expect(queued).toBeEnabled()
  await expect(queued).not.toHaveAttribute("data-loading")

  await page.goto(consoleOrigin + "/runs/00000004-0000-4000-8000-000000000005?preview=household")
  await page.reload()
  const properties = page.getByLabel("Properties", { exact: true })
  await expect(properties.getByRole("heading", { name: "Tide people stats" })).toBeVisible()
  await expect(properties.getByRole("button", { name: "Cancel run" })).toBeVisible()
})

previewTest("run cards let you copy an ID and open the run independently", async ({ page }) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"])
  await page.goto(origins.api.replace("api.", "console.") + "/runs?preview=household")
  const rail = page.getByRole("navigation", { name: "Console", exact: true })
  await expect(rail.getByRole("link", { name: "Automations", exact: true })).toHaveAttribute("aria-current", "page")
  const tabs = page.getByRole("navigation", { name: "Automations pages" })
  await expect(tabs.getByRole("link", { name: "Runs", exact: true })).toHaveAttribute("aria-current", "page")
  await page.getByRole("button", { name: "Display options" }).click()
  const layouts = page.getByRole("group", { name: "Layout" })
  await expect(layouts.getByRole("button", { name: "Table" })).toHaveAttribute("aria-pressed", "true")
  await layouts.getByRole("button", { name: "Timeline" }).click()
  await page.reload()
  await page.getByRole("button", { name: "Display options" }).click()
  await expect(layouts.getByRole("button", { name: "Timeline" })).toHaveAttribute("aria-pressed", "true")
  await page.getByRole("button", { name: "Reset to default" }).click()
  await expect(page.locator("main table")).toBeVisible()
  await layouts.getByRole("button", { name: "Board" }).click()
  await page.getByRole("group", { name: "Display properties" }).getByRole("button", { name: "ID", exact: true }).click()
  await page.keyboard.press("Escape")
  // A run lists no trace of its own, so the card's ID link opens the run and the run links its trace.
  const run = "00000004-0000-4000-8000-000000000000"
  const id = page.locator(`main a[title="${run}"]`)
  await id.locator("..").getByRole("button", { name: "Copy ID" }).click()
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(run)
  await expect(page).toHaveURL(/\/runs\?/)
  await id.click()
  await expect(page).toHaveURL(new RegExp("/runs/" + run))
  await page.getByLabel("Properties", { exact: true }).getByRole("link", { name: "View trace" }).click()
  await expect(page).toHaveURL(/\/traces\//)
})

previewTest("Console reaches older audit records and events after local expansion", async ({ page }) => {
  const consoleOrigin = origins.api.replace("api.", "console.")
  const next = page.getByRole("link", { name: "Next page" })

  // Heavy holds 1,000 audit records in pages of 50 and 2,000 events in pages of 100, newest first.
  await page.goto(consoleOrigin + "/audit?preview=heavy")
  await next.click()
  await expect(page).toHaveURL(/before=00000027-0000-4000-8000-000000000031/)
  await next.click()
  await expect(page).toHaveURL(/before=00000027-0000-4000-8000-000000000063/)
  await page.goto(consoleOrigin + "/audit?preview=heavy&before=00000027-0000-4000-8000-000000000383")
  await next.click()
  await expect(page).toHaveURL(/before=00000027-0000-4000-8000-0000000003b5/)
  await expect(page.locator("[data-record]")).toHaveCount(50)
  await expect(next).toBeHidden()

  const timeline = page.getByRole("region", { name: "Timeline" })
  const events = timeline.getByRole("button", { name: / \d+,/, expanded: false })
  await page.goto(consoleOrigin + "/activity?preview=heavy")
  await page.getByRole("button", { name: "Show more" }).click()
  await next.click()
  await expect(page).toHaveURL(/before=00000020-0000-4000-8000-000000000063/)
  await expect(events).toHaveCount(50)
  await page.goto(consoleOrigin + "/activity?preview=heavy&before=00000020-0000-4000-8000-00000000076b")
  await page.getByRole("button", { name: "Show more" }).click()
  await expect(events).toHaveCount(100)
  await expect(next).toBeHidden()
})

previewTest("reviewing event deliveries does not replay the event until confirmed", async ({ page }) => {
  // An older page of the household's activity, after its tenth event.
  const before = "00000020-0000-4000-8000-000000000009"
  await page.goto(origins.api.replace("api.", "console.") + "/activity?preview=household&before=" + before)
  await page.getByRole("button", { name: "Display options" }).click()
  await page.getByRole("button", { name: "ID", exact: true }).click()
  await page.keyboard.press("Escape")
  await page.getByRole("button", { name: /^Storage upload completed,/, expanded: false }).first().click()
  await page.getByRole("link", { name: "00000020-0000-4000-8000-00000000000b", exact: true }).click()
  await expect(page).toHaveURL(new RegExp("before=" + before))
  await page.getByRole("button", { name: "Replay event" }).click()

  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("Reason for retry").fill("Review the upload's deliveries")
  await dialog.getByRole("button", { name: "Review deliveries" }).click()

  await expect(dialog.getByText("Retry deliveries for search, webhooks")).toBeVisible()
  await expect(page.getByText("Replay requested")).toHaveCount(0)

  await dialog.getByRole("button", { name: "Replay event" }).click()
  await expect(page.getByRole("region", { name: "Notifications" })).toContainText("Replay requested")
})

previewTest("Console keeps empty artwork bounded and filters inbox messages in place", async ({ page }) => {
  const consoleOrigin = origins.api.replace("api.", "console.")
  await page.goto(consoleOrigin + "/inbox?preview=fresh")
  await expect(page.getByRole("heading", { name: "Your inbox is empty" })).toBeInViewport()
  const illustration = page.locator("main section svg[viewBox=\"0 0 96 96\"]")
  await expect(illustration).toBeVisible()
  expect((await illustration.boundingBox())!.width).toBeLessThanOrEqual(100)

  await page.goto(consoleOrigin + "/inbox?preview=household")
  await page.getByRole("button", { name: "Display options" }).click()
  await expect(page.getByRole("button", { name: "Table", exact: true })).toHaveAttribute("aria-pressed", "true")
  await page.keyboard.press("Escape")
  const edge = page.locator("[data-slot=\"sidebar-edge\"]")
  const bounds = await edge.boundingBox()
  if (!bounds) throw new Error("Missing sidebar edge")
  await page.mouse.move(bounds.x + bounds.width / 2, 160)
  await page.mouse.down()
  await page.mouse.move(45, 160, { steps: 6 })
  await page.mouse.up()
  await expect(page.getByRole("navigation", { name: "Console", exact: true })).toBeHidden()
  await page.reload()
  await expect(page.getByRole("button", { name: "Expand sidebar" })).toBeVisible()
  await expect(page.locator("main")).toHaveCSS("margin-left", "8px")
  await page.mouse.move(2, 160)
  await page.mouse.down()
  await page.mouse.move(210, 160, { steps: 6 })
  await page.mouse.up()
  await expect(page.getByRole("button", { name: "Collapse sidebar" })).toBeVisible()
  await page.getByRole("button", { name: "Add filter" }).click()
  await page.getByRole("menuitem", { name: "Status" }).hover()
  await page.getByRole("menuitemcheckbox", { name: "Read", exact: true }).click()
  await page.getByRole("menuitemcheckbox", { name: "Unread", exact: true }).click()
  await expect(page.getByRole("button", { name: "Edit Status filter" })).toHaveText("2 statuses")
  await page.getByRole("menuitemcheckbox", { name: "Unread", exact: true }).click()
  await page.keyboard.press("Escape")
  await page.keyboard.press("Escape")
  // The newest message is unread: Drive's failed thumbnails run.
  const row = page.getByRole("row").filter({ hasText: "A run failed" }).filter({
    has: page.getByRole("link", { name: "Drive", exact: true })
  })
  const notice = row.locator("[data-record]")
  const run = /runs\/00000004-0000-4000-8000-000000000001/
  await expect(row).toBeHidden()
  await page.getByRole("button", { name: "Remove Status filter" }).click()
  await notice.click()
  const message = page.getByRole("dialog", { name: "A run failed" })
  await expect(message.getByRole("link", { name: "View run" })).toHaveAttribute("href", run)
  await page.keyboard.press("Escape")
  await expect(row.getByText("Read", { exact: true })).toBeVisible()
  await expect(row.getByRole("link", { name: "Drive" })).toHaveAttribute("href", /applications\/drive/)
  await page.getByRole("button", { name: "Display options" }).click()
  await page.getByRole("button", { name: "ID", exact: true }).click()
  await page.keyboard.press("Escape")
  await expect(row.getByRole("link", { name: "00000005-0000-4000-8000-000000000000" })).toHaveAttribute("href", run)
  await expect(row.getByRole("button", { name: "Copy ID" })).toBeVisible()
  await expect(page).not.toHaveURL(/id=00000005/)

  await page.goto(consoleOrigin + "/inbox?preview=household&id=00000005-0000-4000-8000-000000000004")
  const review = page.getByRole("dialog", { name: "Review Drive access" })
  const history = review.getByRole("button", { name: "Delivery history" })
  await expect(history).toHaveAttribute("aria-expanded", "false")
  await history.click()
  await expect(review.getByRole("list", { name: "Delivery history" })).toBeVisible()

  await page.goto(consoleOrigin + "/inbox?preview=household&id=missing")
  await expect(page.getByText("This message is outside the current page.", { exact: false })).toBeVisible()
  await page.getByRole("link", { name: "Clear selection" }).click()
  await expect(page).not.toHaveURL(/id=missing/)
})

previewTest("Console manages agents and MCP sessions from their rows", async ({ page, baseURL }) => {
  const origin = baseURL ?? origins.api.replace("api.", "console.")
  await page.goto(origin + "/agents?preview=household")
  await page.getByRole("button", { name: "Actions for Research assistant" }).click()
  await page.getByRole("menuitem", { name: "Recent runs" }).click()
  await expect(page.getByRole("dialog").locator("a[href*=\"agent-runs/00000007-0000-4000-8000-000000000001\"]"))
    .toBeVisible()
  await page.keyboard.press("Escape")
  await page.getByRole("button", { name: "New agent" }).click()
  await page.getByRole("button", { name: /Summarize unread mail/ }).click()
  const editor = page.getByRole("dialog")
  // The template suggests one Gmail operation; granting it stays the owner's choice.
  const tool = editor.getByRole("checkbox", { name: /^List Gmail messages/ })
  await expect(tool).not.toBeChecked()
  await editor.getByRole("combobox", { name: "Model role" }).click()
  await page.getByRole("option", { name: /Drafting/ }).click()
  await tool.click()
  await editor.getByLabel("Spend (USD)").fill("0.012345")
  await editor.getByRole("button", { name: "Create agent" }).click()

  const actions = page.getByRole("button", { name: /Actions for inbox-digest/i })
  await actions.click()
  await page.getByRole("menuitem", { name: "Edit agent" }).click()
  await expect(tool).toBeChecked()
  await expect(editor.getByLabel("Spend (USD)")).toHaveValue("0.012345")
  await editor.getByLabel("Agent name").fill("mail-summary")
  await editor.getByRole("button", { name: "Save changes" }).click()
  const updated = page.getByRole("button", { name: /Actions for mail-summary/i })
  await updated.click()
  await page.getByRole("menuitem", { name: "Revoke agent" }).click()
  await editor.getByRole("button", { name: "Revoke agent" }).click()
  await expect(updated).toHaveCount(0)

  await page.goto(origin + "/mcp?preview=household")
  await page.getByRole("button", { name: "Actions for Local editor session" }).click()
  await page.getByRole("menuitem", { name: "Close session" }).click()
  await page.getByRole("button", { name: "Close session", exact: true }).click()
  await expect(page.getByRole("row").filter({ hasText: "Closed" })).toContainText("Local editor")
})

previewTest("Console accepts decimal USD budgets and preserves precision", async ({ page }) => {
  await page.goto(origins.api.replace("api.", "console.") + "/budgets?preview=household")
  // The household caps all applications at $250 a month; Drive has no budget of its own yet.
  await expect(page.getByRole("table")).toContainText("$250.00")
  await page.getByRole("button", { name: "New budget" }).click()
  await page.getByRole("combobox", { name: "Application" }).click()
  await page.getByRole("option", { name: "Drive" }).click()
  await page.getByRole("combobox", { name: "Period" }).click()
  await page.getByRole("option", { name: "day" }).click()
  await page.getByRole("combobox", { name: "Role" }).click()
  await page.getByRole("option", { name: "Drafting" }).click()
  await page.getByText("Advanced limits", { exact: true }).click()
  await page.getByLabel("Per request (USD)").fill("0.05")
  const input = page.getByLabel("Limit (USD)", { exact: true })
  await input.fill("1000000.000001")
  await expect(input).toHaveAttribute("aria-invalid", "true")
  await input.fill("12.340001")
  await page.getByRole("button", { name: "Save budget" }).click()
  await expect(page.getByRole("table")).toContainText("$12.340001")
  const menu = page.getByRole("button", { name: "Actions for Drive" })
  await menu.click()
  await page.getByRole("menuitem", { name: "Edit budget" }).click()
  await expect(input).toHaveValue("12.340001")
  await expect(page.getByRole("combobox", { name: "Period" })).toHaveText("day")
  await expect(page.getByRole("combobox", { name: "Role" })).toHaveText("Drafting")
  await expect(page.getByLabel("Per request (USD)")).toHaveValue("0.05")
  await input.fill("10")
  await page.getByRole("button", { name: "Save budget" }).click()
  await expect(page.getByRole("table")).toContainText("$10.00")
  await menu.click()
  await page.getByRole("menuitem", { name: "Remove budget" }).click()
  await page.getByRole("button", { name: "Remove budget", exact: true }).click()
  await expect(menu).toHaveCount(0)
  await expect(page.getByRole("table")).toContainText("$250.00")
})

previewTest("Console keeps the key rotation form readable in a narrow provider table", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 })
  await page.goto(origins.api.replace("api.", "console.") + "/providers?preview=household")
  await page.getByRole("button", { name: "Actions for Anthropic" }).click()
  await page.getByRole("menuitem", { name: "Rotate key" }).click()
  const dialog = page.getByRole("dialog")
  const field = dialog.getByLabel("New API key")
  await expect(field).toBeVisible()
  await expect.poll(() => field.evaluate((input) => {
    const bounds = input.closest("[role=\"dialog\"]")!.getBoundingClientRect()
    const rect = input.getBoundingClientRect()
    return rect.left >= bounds.left && rect.right <= bounds.right
  })).toBe(true)
})

previewTest("Console limits Google grants to the selected file's permissions", async ({ page }) => {
  await page.goto(origins.api.replace("api.", "console.") + "/bindings?preview=household")
  // The household's Google account starts out needing consent again, so it offers no grants until reauthorized.
  await previewAct(page, "Connections", "Reauthorize")
  await page.getByRole("button", { name: "Grant access" }).click()
  const dialog = page.getByRole("dialog")
  const select = async (label: string, name: string) => {
    await dialog.getByRole("combobox", { name: label, exact: true }).click()
    await page.getByRole("option", { name, exact: true }).click()
  }

  await select("Application", "Tide")
  await dialog.getByLabel("Slot", { exact: true }).fill("test-files")
  await select("Account", "Personal")
  await select("Target type", "file")
  await dialog.getByRole("button", { name: "Discover" }).click()
  await select("Target", "Personal notes")
  await dialog.getByText("Rename the selected file").click()
  const edit = dialog.getByRole("checkbox", { name: /Rename the selected file/ })
  await expect(edit).toBeChecked()
  await select("Target", "Personal site")
  await expect(edit).toHaveCount(0)
  await expect(dialog.getByText("Read metadata for the bound file")).toBeVisible()
  await select("Target", "Personal notes")
  await expect(edit).not.toBeChecked()

  await dialog.getByText("Read metadata for the bound file").click()
  await dialog.getByRole("switch", { name: "Set expiration" }).click()
  await dialog.getByRole("button", { name: "Choose expiration date" }).click()
  await page.keyboard.press("ArrowRight")
  await page.keyboard.press("Enter")
  await select("Expiration time", "2:30 PM")
  await dialog.getByRole("button", { name: "Save access" }).click()
  await page.getByRole("link", { name: "test-files" }).click()
  await page.getByRole("button", { name: "Edit access" }).click()
  await expect(dialog.getByRole("combobox", { name: "Expiration time" })).toHaveText("2:30 PM")
})

previewTest(
  "Console selects models from the connection catalog and saves without pricing fields",
  async ({ page, baseURL }) => {
    const origin = baseURL ?? origins.api.replace("api.", "console.")
    await page.goto(origin + "/models?preview=household")
    await expect(page.getByRole("columnheader")).toHaveText(["Name", "Status", "Provider", "Model", "Actions"])

    const search = page.getByRole("searchbox", { name: "Search profiles" })
    await search.fill("classification")
    await expect(page.getByRole("row").filter({ hasText: "tide-draft" })).toHaveCount(0)
    await expect(page.getByRole("row").filter({ hasText: "tide-small" })).toBeVisible()
    await search.clear()
    await page.getByRole("button", { name: "Display options" }).click()
    const properties = page.getByRole("group", { name: "Display properties" })
    await properties.getByRole("button", { name: "App roles" }).click()
    await page.keyboard.press("Escape")
    await expect(page.getByRole("columnheader", { name: "App roles" })).toBeVisible()

    await page.getByRole("button", { name: "Add profile" }).click()
    const dialog = page.getByRole("dialog")
    await dialog.getByLabel("Profile name").fill("writer")
    await dialog.getByRole("combobox", { name: "Provider connection" }).click()
    await page.getByRole("option", { name: /^Anthropic/ }).click()
    const model = dialog.getByRole("combobox", { name: "Model ID" })
    await expect(model).toContainText("claude-sonnet")
    await model.click()
    await page.getByRole("option", { name: /claude-haiku/ }).click()
    await expect(dialog.getByLabel("Context", { exact: true })).toHaveCount(1)
    await expect(dialog.locator("select, datalist, [name=input], [name=output], [name=cached]")).toHaveCount(0)
    await dialog.getByRole("button", { name: "Save profile" }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByRole("region", { name: "Notifications" })).toContainText("Profile saved")
    const row = page.getByRole("row").filter({ hasText: "writer" })
    await expect(row).toContainText("claude-haiku")
    await expect(row).toContainText("Enabled")
  }
)

previewTest("Console reassigns and revokes an application role independently", async ({ page }) => {
  await page.goto(origins.api.replace("api.", "console.") + "/ai-access?preview=household&app=tide")
  const drafting = page.getByLabel("drafting profile")
  await expect(drafting).toContainText("tide-draft")
  await drafting.click()
  await page.getByRole("option", { name: "tide-small" }).click()
  await expect(page.getByRole("button", { name: "Save", exact: true }).first()).toBeDisabled()
  await page.getByRole("checkbox", { name: /Allow external processing/ }).check()
  await page.getByRole("button", { name: "Save", exact: true }).first().click()
  await expect(drafting).toContainText("tide-small")
  await expect(page.getByRole("button", { name: "Test model" })).toHaveCount(2)
  await drafting.click()
  await page.getByRole("option", { name: "Unassigned" }).click()
  await page.getByRole("button", { name: "Revoke", exact: true }).click()
  await expect(drafting).toContainText("Unassigned")
  await expect(page.getByLabel("classification profile")).toContainText("tide-small")

  // An installed app declares its roles in its manifest. The owner adds roles only to a registered app.
  await expect(page.getByRole("button", { name: "Add a role" })).toHaveCount(0)
  await page.goto(origins.api.replace("api.", "console.") + "/ai-access?preview=household&app=analytics")
  await page.getByRole("button", { name: "Add a role" }).click()
  await page.getByLabel("Add a role").fill("reports")
  await expect(page.getByRole("alert")).toContainText("already assigned")
  await page.getByLabel("Add a role").fill("summarize")
  await page.getByLabel("New role profile").click()
  await page.getByRole("option", { name: "tide-small" }).click()
  await expect(page.getByText("$250.00/month", { exact: true })).toBeVisible()
  await expect(page.getByRole("button", { name: "Save", exact: true }).first()).toBeDisabled()
  await page.getByRole("checkbox", { name: /Allow external processing/ }).check()
  await page.getByRole("button", { name: "Save", exact: true }).click()
  await expect(page.getByLabel("summarize profile")).toContainText("tide-small")
  await expect(page.getByRole("button", { name: "Add a role" })).toBeVisible()
})

previewTest("Console builds the assigned search model and switches to it", async ({ page }) => {
  const consoleOrigin = origins.api.replace("api.", "console.")
  await page.goto(consoleOrigin + "/ai-access?preview=household&app=system")
  await expect(page.getByRole("heading", { name: "Search embeddings" })).toBeVisible()
  await expect(page.getByLabel("search-embedding profile")).toContainText("search-embeddings")
  await page.getByRole("button", { name: "Test model" }).last().click()
  await page.getByRole("dialog").getByRole("button", { name: "Run test" }).click()
  await expect(page.getByRole("dialog").getByRole("status")).toContainText("768-dimension vectors")
  await page.keyboard.press("Escape")

  // The recorder treats a document load of /search as Core search, so open the screen inside the app.
  await page.getByRole("navigation", { name: "Console" }).getByRole("link", { name: "Data" }).click()
  await page.getByRole("navigation", { name: "Data pages" }).getByRole("link", { name: "Search index" }).click()
  const semantic = page.locator("section").filter({ has: page.getByRole("heading", { name: "Semantic search" }) })
    .last()
  await expect(semantic).toContainText("all-minilm")
  await expect(page.getByRole("note")).toContainText("sent to the assigned model’s provider")
  await page.getByRole("button", { name: "Use the assigned model" }).click()
  await expect(semantic).toContainText("Building")

  // The panel stands in for the background embedder, 500 documents a batch.
  for (let batch = 0; batch < 3; batch++) await previewAct(page, "Data", "Embed the next documents")
  const change = page.getByRole("button", { name: "Switch to new model" })
  await expect(change).toBeVisible()
  await expect(page.getByText("1,499 of 1,500 documents embedded").first()).toBeVisible()
  await expect(page.getByText("drive/file/scan-0042.pdf")).toBeVisible()
  await expect(page.getByText("The document has no text to embed.")).toBeVisible()
  await change.click()
  await expect(change).toHaveCount(0)
  await expect(semantic).toContainText("nomic-embed-text")
  await expect(page.getByText("Retiring")).toBeVisible()
})

previewTest("Console scopes the usage breakdown to the selected application", async ({ page }) => {
  await page.goto(origins.api.replace("api.", "console.") + "/applications/tide?preview=household")
  await page.getByRole("article").getByRole("link", { name: "Intelligence", exact: true }).click()
  await expect(page.getByRole("link", { name: "Manage access" })).toHaveAttribute(
    "href",
    // Model access names an installed app by its installation id.
    /ai-access.*app=c1a7e0b2-3d4f-4a5b-8c6d-7e8f9a0b1c2d/
  )
  await page.getByRole("link", { name: "View usage breakdown" }).click()
  await expect(page.getByRole("region", { name: "Daily usage" })).toBeVisible()
  await expect(page.getByRole("table")).toContainText("Tide")
  await expect(page.getByRole("table")).not.toContainText("Drive")
  await page.getByRole("button", { name: "Group by, Application" }).click()
  await page.getByRole("menuitemradio", { name: "Role" }).click()
  await expect(page.getByRole("table")).toContainText("Drafting")
  await expect(page.getByRole("table")).toContainText("Classification")
  await page.getByRole("button", { name: /^Tokens / }).click()
  await page.getByRole("button", { name: "Remove application filter, Tide" }).click()
  await expect(page.getByRole("table", { name: "Tokens by role" })).toBeVisible()
  await expect(page.getByRole("button", { name: /^Tokens / })).toHaveAttribute("aria-pressed", "true")

  await page.getByRole("button", { name: "Filters", exact: true }).click()
  const application = page.getByRole("menuitem", { name: "Application", exact: true })
  const role = page.getByRole("menuitem", { name: "Role", exact: true })
  const position = await role.evaluate((item: HTMLElement) => item.offsetTop)

  await application.hover()
  await expect(application).toHaveAttribute("aria-expanded", "true")
  await expect(role).toHaveJSProperty("offsetTop", position)
})

previewTest("Uploads filters transfers and processing jobs and opens a retry", async ({ page, baseURL }) => {
  const origin = baseURL ?? origins.api.replace("api.", "console.")
  await page.goto(origin + "/uploads?preview=household")
  const activity = page.getByRole("region", { name: "Upload activity" })
  const file = activity.getByRole("link", { name: /Archive.zip/ })
  await expect(file).toContainText("412 MB")
  await activity.getByRole("button", { name: /Transfers/ }).click()
  // The household has two pending transfers: Drive's archive and Library's upload.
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
  const retry = activity.getByRole("link", { name: /OCR/ })
  await expect(retry).toContainText("2 attempts")
  await retry.press("Enter")
  await expect(page).toHaveURL(/uploads\?.*id=00000028-0000-4000-8000-000000000002/)
  await expect(page.getByText("tesseract", { exact: true })).toBeVisible()
})

previewTest("Console isolates incomplete provider checks and opens failed traces", async ({ page }) => {
  const origin = origins.api.replace("api.", "console.")

  await page.goto(origin + "/services?preview=household")
  const search = page.getByPlaceholder("Search services")

  await search.fill("Cloudflare")

  await expect(page.getByText("Bucket reachable")).toBeVisible()
  await expect(page.getByText("Add a Sentry DSN to send error reports.")).toBeHidden()

  await page.getByRole("button", { name: /Needs attention/ }).click()

  await expect(page.getByText("No matching services.")).toBeVisible()

  await search.clear()

  await expect(page.getByText("Bucket reachable")).toBeHidden()
  await expect(page.getByText("Add a Sentry DSN to send error reports.")).toBeVisible()

  await page.goto(origin + "/errors?preview=household")
  await page.locator("[data-record]").first().click()
  await page.getByRole("button", { name: "Logs", exact: true }).click()
  await page.getByRole("link", { name: /All logs in trace/ }).click()
  await expect(page).toHaveURL(/logs\?.*trace=[a-f0-9]+/)
  await expect(page.locator("[data-record]").first()).toBeVisible()
})

previewTest("a trace keeps span details available when zoomed", async ({ page }) => {
  await page.goto(origins.api.replace("api.", "console.") + "/traces?preview=household")
  const chart = page.getByRole("region", { name: "Signal distribution" })
  await expect(page.locator("[data-record]").first()).toBeVisible()
  const count = await page.locator("[data-record]").count()
  await chart.getByRole("button").first().click()
  expect(await page.locator("[data-record]").count()).toBeLessThan(count)
  await chart.getByText("Clear range").click()
  await page.locator("[data-record]").first().click()
  const waterfall = page.getByRole("region", { name: "Trace waterfall" })
  await waterfall.getByRole("button", { name: "Collapse Google.fetchMessages" }).click()
  await expect(waterfall.getByText("Messages.normalize", { exact: false })).toHaveCount(0)
  await waterfall.getByRole("button", { name: "Expand all" }).click()
  await expect(waterfall.getByText("Messages.normalize", { exact: false })).toBeVisible()
  await waterfall.getByRole("button", { name: /^Sync account/ }).press("ArrowDown")
  await expect(waterfall.getByRole("button", { name: /^Bindings.resolve/ })).toHaveAttribute("aria-pressed", "true")
  await waterfall.getByRole("button", { name: "Zoom in" }).click()
  await waterfall.getByRole("button", { name: /^Read account/ }).click()
  await expect(waterfall.getByText("19 ms", { exact: true })).toBeVisible()
  await waterfall.getByRole("button", { name: "Fit width" }).click()
  await expect(page).toHaveURL(/traces\/[a-f0-9]+\?.*span=000000000000000002/)
  await page.reload()
  await expect(waterfall.getByRole("button", { name: /^Read account/ })).toHaveAttribute("aria-pressed", "true")
})

previewTest("application links survive reload and command search keeps its height", async ({ page }) => {
  const consoleOrigin = origins.api.replace("api.", "console.")
  await page.goto(consoleOrigin + "/applications?preview=household")
  await page.locator("[data-record]").filter({ hasText: "Tide" }).click()
  await expect(page).toHaveURL(/applications\/tide\?/)
  await page.reload()
  const app = page.getByRole("article")
  // Tide's own events and runs, and none of Drive's.
  const event = app.getByRole("link", { name: "Tide person updated" }).first()
  await expect(event).toBeVisible()
  await expect(app.getByText("Drive thumbnails")).toHaveCount(0)
  await app.getByRole("link", { name: "Resources", exact: true }).click()
  await expect(app.getByText("Tide tags nightly").first()).toBeVisible()
  await app.getByRole("button", { name: "Pause Tide people stats" }).click()
  await app.getByRole("button", { name: "Resume Tide people stats" }).click()
  await app.getByRole("link", { name: "Settings", exact: true }).click()
  await expect(app.getByRole("heading", { name: "Permissions" })).toBeVisible()
  // An installed app's access follows its permissions; a registered app's settings switch its access directly.
  await page.goto(consoleOrigin + "/applications/analytics/settings?preview=household")
  const writes = app.getByRole("switch", { name: "Storage writes" })
  await writes.click()
  await expect(writes).not.toBeChecked()
  await writes.click()
  await expect(writes).toBeChecked()
  await page.goBack()
  await expect(page).toHaveURL(/applications\/tide\/settings\?/)
  await app.getByRole("link", { name: "Resources", exact: true }).click()
  await app.getByRole("button", { name: "Edit limit" }).click()
  const quota = page.getByRole("dialog", { name: "Edit storage limit" })
  await quota.getByRole("textbox").fill("1")
  await quota.getByRole("button", { name: "Save limit" }).click()
  await expect(quota.getByRole("alert")).toContainText("minimum")
  await quota.getByRole("textbox").fill("5.25")
  await quota.getByRole("button", { name: "Save limit" }).click()
  await expect(quota).toBeHidden()
  await expect(app.getByText("of 5.25 GB")).toBeVisible()

  await page.keyboard.press("ControlOrMeta+k")
  const dialog = page.getByRole("dialog", { name: "Search Console", exact: true })
  await expect(dialog).toBeVisible()
  const size = await dialog.boundingBox()
  await dialog.getByRole("textbox").fill("zzzz")
  await expect(dialog.getByRole("status")).toHaveText("No matches for “zzzz”. Try a page name or a run ID.")
  // The list fits its results, so the panel shrinks to the empty message instead of keeping its full height.
  expect((await dialog.boundingBox())!.height).toBeLessThan(size!.height)
  await page.keyboard.press("Escape")
  await app.getByRole("link", { name: "Overview", exact: true }).click()
  await event.click()
  await expect(page).toHaveURL(/events\?.*id=00000020-0000-4000-8000-000000000005/)
})

previewTest("sidebar preferences survive reload and workflow details preserve the grid", async ({ page }) => {
  await page.goto(origins.api.replace("api.", "console.") + "/workflows?preview=household")
  await page.getByRole("button", { name: "Customize sidebar" }).click()
  const customize = page.getByRole("dialog")
  await customize.getByRole("button", { name: /^Tools/ }).click()
  await customize.getByRole("button", { name: "Hide Data" }).click()
  await page.getByRole("button", { name: "Done" }).click()
  await page.reload()

  const rail = page.getByRole("navigation", { name: "Console", exact: true })
  await expect(rail).toBeVisible()
  await expect(rail.getByRole("link", { name: "Applications" })).toBeVisible()
  await expect(rail.getByRole("link", { name: "Data", exact: true })).toHaveCount(0)
  await rail.getByRole("link", { name: "Connections" }).click()
  await page.getByRole("navigation", { name: "Connections pages" }).getByRole("link", { name: "Webhooks" }).click()
  await expect(page).toHaveURL(/webhooks\?/)
  await page.goBack()
  await page.goBack()
  await expect(page).toHaveURL(/workflows\?/)
  await page.getByRole("link", { name: "Settings", exact: true }).click()
  const settings = page.getByRole("navigation", { name: "Settings", exact: true })
  await expect(settings.getByRole("link", { name: "General", exact: true })).toBeVisible()
  await settings.getByRole("link", { name: "Domains", exact: true }).click()
  await expect(page).toHaveURL(/area=domains/)
  await page.getByRole("link", { name: "Back to Console" }).click()
  await expect(page).toHaveURL(/workflows\?/)
  await expect(rail.getByRole("link", { name: "Applications" })).toBeVisible()

  const cards = page.locator("[data-record]")
  await expect(cards.last()).toBeVisible()
  const position = await cards.last().boundingBox()
  await cards.first().click()
  await expect(page).toHaveURL(/workflows\/tide\.mail\.sync\?/)
  await expect(page.getByRole("heading", { name: "Recent runs" })).toBeVisible()
  await expect(page.locator("main [inert] a[href^=\"/workflows/\"]").first()).toHaveCSS("visibility", "hidden")
  await page.keyboard.press("Escape")
  await expect(cards.first()).toBeFocused()
  expect(await cards.last().boundingBox()).toEqual(position)
})

previewTest("a webhook's write result stays with that webhook", async ({ page }) => {
  await page.goto(origins.api.replace("api.", "console.") + "/webhooks?preview=household")
  // Release events has a failed delivery; Repository events is an incoming relay that received three.
  await page.getByRole("link", { name: /Release events/ }).click()
  await expect(page).toHaveURL(/webhooks\/0000000a-0000-4000-8000-000000000002\?/)
  await page.getByRole("button", { name: "Retry delivery" }).click()
  await expect(page.getByRole("status").filter({ hasText: "Delivery retry requested" })).toBeVisible()

  await page.goto(
    origins.api.replace("api.", "console.") + "/webhooks/0000000a-0000-4000-8000-000000000001?preview=household"
  )
  await expect(page.getByText("3 received.")).toBeVisible()
  await expect(page.getByRole("button", { name: "Retry delivery" })).toHaveCount(0)
  await expect(page.locator("main [role=alert]")).toHaveCount(0)
})

previewTest("marks an invalid webhook URL", async ({ page }) => {
  await page.goto(origins.api.replace("api.", "console.") + "/webhooks?preview=household")
  await page.getByRole("button", { name: "Add webhook" }).click()
  const dialog = page.getByRole("dialog", { name: "Add webhook" })
  const name = dialog.getByRole("textbox", { name: "Name" })

  await dialog.getByRole("button", { name: "Create webhook" }).click()
  await expect(name).toHaveAttribute("aria-invalid", "true")
  await expect(name).toHaveAccessibleDescription("Enter a name of up to 80 characters.")

  await name.fill("Release events")
  await dialog.getByRole("combobox", { name: "Direction" }).click()
  await page.getByRole("option", { name: "outgoing" }).click()
  await dialog.getByRole("combobox", { name: "Application" }).click()
  await page.getByRole("option").first().click()
  const destination = dialog.getByRole("textbox", { name: "Destination" })
  await destination.fill("http://hooks.example.com/releases")
  await dialog.getByRole("textbox", { name: "Events" }).fill("release.published")
  await dialog.getByLabel("Signing key").fill("whsec_" + Buffer.alloc(32, 1).toString("base64"))
  await dialog.getByRole("button", { name: "Create webhook" }).click()

  await expect(destination).toHaveAttribute("aria-invalid", "true")
  await expect(destination).toHaveAccessibleDescription("Enter an address starting with https://.")
})

previewTest("machine attempts link to the run and preserve preview on reload", async ({ page }) => {
  await page.goto(origins.api.replace("api.", "console.") + "/machines?preview=household")
  await page.getByRole("link", { name: /vps-primary/ }).click()
  await expect(page).toHaveURL(/machines\/00000010-0000-4000-8000-000000000000\?/)
  await page.getByRole("button", { name: "Edit machine name and icon" }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("Display name").fill("Build worker")
  await dialog.getByRole("button", { name: "Cloud" }).click()
  await dialog.getByRole("button", { name: "Save" }).click()
  await expect(page.getByRole("heading", { name: "Build worker" }).last()).toBeVisible()
  await page.reload()

  const properties = page.getByLabel("Properties", { exact: true })
  await expect(properties.getByRole("heading", { name: "Build worker" })).toBeVisible()
  await expect(properties.getByText("Available", { exact: true }).locator("..")).toContainText("1 of 2")
  // The machine works for Drive; its newest attempt is Drive's failed thumbnails run.
  await properties.getByRole("link", { name: /Drive thumbnails/ }).first().click()
  await expect(page).toHaveURL(/runs\/00000004-0000-4000-8000-000000000001\?.*preview/)
  await expect(properties.getByRole("link", { name: "View workflow" })).toBeVisible()

  await page.goBack()
  await expect(properties.getByText("Recent attempts")).toBeVisible()
})

previewTest("MCP preview requires explicit consent and allows revocation", async ({ page, baseURL }) => {
  const origin = baseURL ?? origins.api.replace("api.", "console.")
  await page.goto(origin + "/mcp?preview=household")
  await expect(page.getByRole("button", { name: "Copy server URL" })).toBeVisible()
  await page.getByRole("button", { name: "App catalog" }).click()
  await expect(page.getByText("Tide memory list", { exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Connections", exact: true }).click()

  // The household's desktop client is waiting for consent; the panel opens its request.
  const panel = await openPanel(page, "Go to")
  await panel.getByRole("button", { name: /^MCP consent for EnvoyOS Desktop/ }).click()
  const setup = page.getByRole("form", { name: "Review MCP access" })
  await expect(page).toHaveURL(/authorize=/)
  await expect(page.getByRole("navigation")).toHaveCount(0)
  const allow = setup.getByRole("button", { name: "Allow access" })
  await expect(allow).toBeDisabled()
  const tide = setup.getByRole("region", { name: "Tide", exact: true })
  const client = setup.getByRole("region", { name: "Client", exact: true })
  await expect(client.getByRole("heading", { name: "EnvoyOS Desktop" })).toBeVisible()
  await expect(client).toContainText("envoyos-desktop")
  await expect(client).toContainText("http://127.0.0.1:33418/callback")
  await expect(setup.getByRole("checkbox")).toHaveCount(0)
  const reports = setup.getByText(/Includes reports and a summary prompt/)
  await expect(tide.getByRole("checkbox")).toHaveCount(0)
  await setup.getByRole("button", { name: "Select all", exact: true }).click()
  await expect(setup.getByText("40 selected", { exact: true })).toBeVisible()
  await expect(setup.locator("header").getByText("14 write tools")).toBeVisible()
  await expect(reports).toBeVisible()
  await setup.getByRole("button", { name: "Clear all" }).click()
  await expect(allow).toBeDisabled()
  await expect(reports).toHaveCount(0)

  await tide.getByRole("button", { name: "Read only" }).click()
  await expect(setup.getByText("22 selected", { exact: true })).toBeVisible()
  await tide.getByRole("button", { name: /^Tide/ }).click()
  await tide.getByRole("button", { name: "Skills", exact: true }).click()
  await expect(tide.getByRole("checkbox", { name: "Tide cycle (Skill)" })).toBeChecked()
  await tide.getByRole("button", { name: "Clear skills" }).click()
  await expect(setup.getByText("19 selected", { exact: true })).toBeVisible()
  await tide.getByRole("button", { name: "Select skills" }).click()
  await tide.getByRole("button", { name: "Resources", exact: true }).click()
  await expect(tide.getByRole("checkbox", { name: "Safety (Resource)" })).toBeChecked()
  await tide.getByRole("button", { name: "Prompts", exact: true }).click()
  await expect(tide.getByRole("checkbox", { name: "Draft post (Prompt)" })).toBeChecked()

  const search = setup.getByRole("searchbox", { name: "Search permissions" })
  await search.fill("write")
  await expect(setup.getByText("14 found")).toBeVisible()
  await search.fill("tide.memory_write")
  await search.press("Enter")
  const write = setup.getByRole("checkbox", { name: "Memory write (Write)" })
  await expect(write).not.toBeChecked()
  await setup.getByRole("button", { name: "Details for Memory write" }).click()
  await expect(setup.getByText("tide.memory_write", { exact: true })).toBeVisible()
  await write.click()

  await search.clear()
  await setup.getByRole("button", { name: /^Connected tools/ }).click()
  await setup.getByRole("checkbox", { name: /List Gmail messages/ }).click()
  await expect(reports).toBeVisible()
  await setup.getByRole("button", { name: /^Selected/ }).click()
  await expect(setup.getByText("24 selected", { exact: true })).toBeVisible()
  await tide.getByRole("button", { name: "Read tools", exact: true }).click()
  await expect(setup.getByRole("checkbox", { name: "Memory list (Read)" })).toBeChecked()
  await tide.getByRole("button", { name: "Write tools", exact: true }).click()
  await expect(setup.getByRole("checkbox", { name: /Cycle start/ })).toHaveCount(0)
  await write.click()
  await expect(setup.getByText("1 write tool", { exact: true })).toHaveCount(0)

  await allow.click()
  await expect(setup).toHaveCount(0)
  await expect(page.getByLabel("Bearer token")).toHaveCount(0)
  await page.getByRole("button", { name: "Actions for EnvoyOS Desktop" }).click()
  await page.getByRole("menuitem", { name: "Revoke client" }).click()
  await page.getByRole("dialog").getByRole("button", { name: "Revoke client" }).click()
  await expect(page.getByRole("button", { name: "Actions for EnvoyOS Desktop" })).toHaveCount(0)
})

previewTest("Console applies reviewed permissions immediately and respects operator locks", async ({ page }) => {
  const consoleOrigin = origins.api.replace("api.", "console.")
  await page.goto(consoleOrigin + "/applications/journal/settings?preview=household")
  const dialog = page.getByRole("dialog")
  const check = page.getByRole("button", { name: "Check notifications.send" })
  await check.click()
  await dialog.getByRole("button", { name: "Check access" }).click()
  await expect(dialog.getByRole("status")).toContainText("Denied")
  await page.keyboard.press("Escape")
  await page.getByRole("switch", { name: "notifications.send" }).click()
  await page.getByRole("button", { name: "Review changes" }).click()
  await expect(dialog).toContainText("notifications.send")
  await dialog.getByRole("button", { name: "Update permissions" }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole("switch", { name: "notifications.send" })).toBeChecked()
  await check.click()
  await dialog.getByRole("button", { name: "Check access" }).click()
  await expect(dialog.getByRole("status")).toContainText(/allow/i)

  await page.goto(consoleOrigin + "/applications/library/settings?preview=household")
  await expect(page.getByText("Locked by operator")).toBeVisible()
  await expect(page.getByRole("button", { name: "Edit name" })).toHaveCount(0)
  await expect(page.getByRole("link", { name: "library.example.com" })).toHaveCount(0)
})

previewTest("Console opens an app's settings tab directly and after a reload", async ({ page }) => {
  await page.goto(origins.api.replace("api.", "console.") + "/applications/journal/settings?preview=household")
  const tab = page.getByRole("navigation", { name: "Application views" }).getByRole("link", { name: "Settings" })
  await expect(tab).toHaveAttribute("aria-current", "page")
  await expect(page.getByRole("button", { name: "Invite guest" })).toBeVisible()

  await page.reload()
  await expect(tab).toHaveAttribute("aria-current", "page")
  await expect(page.getByRole("button", { name: "Invite guest" })).toBeVisible()
  await expect(page).toHaveURL(/\/applications\/journal\/settings\?/)
})

previewTest("Console reviews the recipient and revokes a share after its last opening", async ({ page }) => {
  await page.goto(origins.api.replace("api.", "console.") + "/shares?preview=household")
  await page.getByRole("link", { name: "Project notes" }).click()

  const review = page.getByRole("complementary", { name: "Properties" })
  await expect(review).toContainText("Link with passphrase")
  await expect(review).toContainText("Fixed revision")
  await expect(review).toContainText("Limit reached")
  await expect(review.getByRole("link", { name: "Share created" })).toBeVisible()

  await review.getByRole("button", { name: "Revoke share" }).click()
  const dialog = page.getByRole("dialog")
  await expect(dialog).toContainText("preview, comment")
  await expect(dialog).toContainText("ends viewer sessions")
  await dialog.getByRole("button", { name: "Revoke share" }).click()
  await expect(dialog).toHaveCount(0)

  await expect(review).toContainText("Revoked")
  await expect(review.getByRole("button", { name: "Revoke share" })).toHaveCount(0)
})

previewTest("Console reviews guest access, checks the recipient and reduces an active grant", async ({ page }) => {
  const consoleOrigin = origins.api.replace("api.", "console.")
  const dialog = page.getByRole("dialog")
  await page.goto(consoleOrigin + "/applications/journal/settings?preview=household")
  await page.getByRole("button", { name: "Invite guest" }).click()
  await dialog.getByLabel("Guest name").fill("Sam")
  await dialog.getByLabel("Access preset").selectOption("tester")
  await dialog.getByLabel("Access duration").fill("0")
  await dialog.getByRole("button", { name: "Review invitation" }).click()
  await expect(dialog.getByLabel("Access duration")).toHaveAttribute("aria-invalid", "true")

  await dialog.getByLabel("Access preset").selectOption("contributor")
  await dialog.getByLabel("Workspace ID").fill("family")
  await dialog.getByRole("button", { name: "Review invitation" }).click()
  await expect(dialog).toContainText("notes.write")
  await expect(dialog).toContainText("until revoked")
  await dialog.getByRole("button", { name: "Create invitation" }).click()
  await expect(dialog.getByLabel("Invitation link")).toHaveValue(/\/auth#claim=/)

  await page.goto(consoleOrigin + "/guests?preview=household")
  await page.getByRole("button", { name: "Actions for Demo reviewer" }).click()
  await page.getByRole("menuitem", { name: "Approve invitation" }).click()
  const approve = dialog.getByRole("button", { name: "Approve invitation" })
  const verification = dialog.getByLabel("Last six characters")
  await verification.fill("123456")
  await approve.click()
  await expect(verification).toHaveAttribute("aria-invalid", "true")
  // The demo guest's id ends in 0003e8.
  await verification.fill("0003e8")
  await approve.click()
  await expect(dialog).toHaveCount(0)

  const editor = page.getByRole("button", { name: "Actions for Sam Rivera" })
  await editor.click()
  await page.getByRole("menuitem", { name: "Reduce permissions" }).click()
  const apply = dialog.getByRole("button", { name: "Reduce permissions" })
  await expect(apply).toBeDisabled()
  await dialog.getByRole("checkbox", { name: "notes.write" }).click()
  await apply.click()
  await expect(dialog).toHaveCount(0)
  await editor.click()
  await expect(page.getByRole("menuitem", { name: "Reduce permissions" })).toHaveCount(0)
  await page.getByRole("menuitem", { name: "Revoke invitation" }).click()
  await dialog.getByRole("button", { name: "Revoke invitation" }).click()
  await expect(editor).toHaveCount(0)
})

previewTest("automations validate without executing and pause the saved revision", async ({ page }) => {
  await page.goto(origins.api.replace("api.", "console.") + "/automations?preview=household")
  await page.getByRole("button", { name: "New automation" }).click()
  const trigger = page.getByRole("combobox", { name: "Trigger" })
  await trigger.click()
  await page.getByRole("option", { name: "Entry created in Journal" }).click()
  await expect(trigger).toContainText("Entry created in Journal")
  await expect(trigger).toHaveAttribute("aria-expanded", "false")
  await page.getByRole("button", { name: "Cancel", exact: true }).click()
  await page.getByRole("button", { name: "Approve", exact: true }).click()
  await expect(page.getByText("Queued", { exact: true })).toHaveCount(0)
  await page.getByRole("dialog").getByRole("button", { name: "Approve", exact: true }).click()
  await expect(page.getByText("Queued", { exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Edit rule" }).click()
  await page.getByRole("textbox", { name: "Name", exact: true }).fill("Import PDFs")
  const save = page.getByRole("button", { name: "Save automation" })
  await expect(save).toBeDisabled()
  await page.getByRole("button", { name: "Dry run" }).click()
  await expect(page.getByText(/Validated 5 steps/)).toBeVisible()
  await save.click()
  await expect(page.getByRole("heading", { name: "Import PDFs" })).toBeVisible()
  await page.getByRole("button", { name: "Pause", exact: true }).click()
  await expect(page.getByRole("button", { name: "Resume", exact: true })).toBeVisible()
})

policyTest("Console separates an outage, a refused grant, an old shell and a signed-out session", async ({ page }) => {
  const origin = origins.api.replace("api.", "console.")
  let status = 503
  await page.route("**/public/owner.json", (route) => route.fulfill({
    json: { setup: "complete", name: null, image: null }
  }))
  await page.route(origins.api + "/system/bootstrap/console", (route) => route.fulfill({
    status,
    json: { version: 2 },
    headers: { "access-control-allow-origin": origin, "access-control-allow-credentials": "true" }
  }))
  await page.goto(origin + "/?preview=off")
  await expect(page.getByRole("alert")).toContainText("Couldn’t reach")
  await expect(page.getByText("Sign in to Console")).toHaveCount(0)

  status = 429
  await page.getByRole("button", { name: "Retry" }).click()
  await expect(page.getByRole("alert")).toHaveText("Too many requests")

  status = 403
  await page.getByRole("button", { name: "Retry" }).click()
  await expect(page.getByRole("alert")).toHaveText("Owner access required")
  status = 200
  await page.reload()
  await expect(page.getByRole("alert")).toContainText("reload")
  status = 401
  await page.getByRole("button", { name: "Reload" }).click()
  await expect(page.getByRole("link", { name: "Sign in to Console" })).toBeVisible()
})

policyTest(
  "Home clears verified shortcuts on a guest switch and keeps them out of signed-out history",
  async ({ page }) => {
    let kind = "owner"
    await page.route("**/public/owner.json", (route) => route.fulfill({
      json: { setup: "complete", name: null, image: null }
    }))
    const headers = { "access-control-allow-origin": home, "access-control-allow-credentials": "true" }
    const record = {
      version: 1,
      origin: origins.api,
      revision: "test",
      grants: ["home"],
      csrf: "fixture",
      display: {
        revision: 2,
        values: {
          "home.v2.layout": {
            items: [{ id: "private", name: "Private folder", href: "", folder: true }],
            parents: {},
            names: {},
            cells: {},
            dock: [],
            hidden: []
          }
        }
      }
    }
    await page.route(origins.api + "/system/bootstrap/home", (route) => route.fulfill({
      status: kind === "signed-out" ? 401 : 200,
      headers,
      json: { ...record, actor: { id: kind, kind, fresh: true } }
    }))
    await page.route(
      origins.api + "/system/home",
      (route) => route.fulfill({ status: 503, headers, json: { _tag: "Unavailable" } })
    )
    await page.goto(home + "/?preview=off")
    const folder = page.getByText("Private folder", { exact: true }).first()
    await expect(folder).toBeVisible()
    await expect(page.getByRole("button", { name: "Personalization", exact: true })).toBeEnabled()
    kind = "guest"
    await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")))
    await expect(page.getByRole("heading", { name: "Shared with you" })).toBeVisible()
    await expect(page.getByRole("link")).toHaveCount(0)
    await expect(page.getByRole("button", { name: "Personalization", exact: true })).toHaveCount(0)
    await expect(folder).toHaveCount(0)
    kind = "signed-out"
    await page.goto(home + "/auth")
    await page.goBack()
    await expect(page.getByRole("navigation", { name: "Dock" })).toBeVisible()
    await expect(folder).toHaveCount(0)
  }
)

policyTest("Console repairs the exact blocked restore even when the app inventory is missing", async ({ page }) => {
  const origin = origins.api.replace("api.", "console.")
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
  const origin = origins.api.replace("api.", "console.")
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
  async ({ page, baseURL }) => {
    const origin = baseURL ?? origins.api.replace("api.", "console.")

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

previewTest(
  "Console saves reviewed tool calls and pauses a saved request without live requests",
  async ({ page, baseURL }) => {
    const origin = baseURL ?? origins.api.replace("api.", "console.")
    await page.goto(origin + "/executions?preview=household")
    // The household's Google account waits for consent, and a workflow step through it would fail until it is given.
    await previewAct(page, "Connections", "Reauthorize")
    await page.getByRole("button", { name: "New request" }).click()
    const dialog = page.getByRole("dialog", { name: "Save request" })
    await dialog.getByLabel("Request name").fill("Inbox review")
    await dialog.getByRole("combobox", { name: "Add a step" }).click()
    await page.getByRole("option").first().click()
    await expect(dialog).toContainText("is:unread")
    const save = dialog.getByRole("button", { name: "Save request" })
    await save.click()
    await expect(dialog.getByText("Allow these calls to run in the background to save the request.")).toBeVisible()
    await dialog.getByRole("checkbox").click()
    await save.click()
    await expect(dialog).toHaveCount(0)
    await page.getByText("Inbox review", { exact: true }).click()
    await page.getByRole("button", { name: "Run now" }).click()
    await expect(page.locator("details").filter({ hasText: "Inbox review" })).toContainText("Completed")
    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole("button", { name: "Pause", exact: true }).click()
    await expect(page.getByRole("button", { name: "Enable", exact: true })).toBeVisible()
    await page.getByRole("button", { name: "Delete", exact: true }).click()
    const removal = page.getByRole("dialog", { name: "Delete Inbox review?" })
    await removal.getByRole("button", { name: "Delete request" }).click()
    await expect(page.getByText("Request deleted")).toBeVisible()
    await expect(page.getByText("Inbox review", { exact: true })).toHaveCount(0)
    await page.goto(origin + "/integrations?preview=household")
    await page.getByText("Tool releases", { exact: false }).first().click()
    const field = page.getByLabel("Signed release (JSON)")
    const host = "https://api.github.com"
    const descriptor = JSON.stringify({
      id: "notes",
      profile: "tools",
      version: 1,
      format: "openapi",
      host,
      document: {
        openapi: "3.1.0",
        servers: [{ url: host }],
        paths: { "/issues": { get: { operationId: "listIssues" } } }
      },
      tools: [{ name: "issues", from: "listIssues", operation: "github.issues.list" }]
    })
    const { publicKey, privateKey } = generateKeyPairSync("ed25519")
    const signed = {
      descriptor,
      publicKey: publicKey.export({ type: "spki", format: "der" }).toString("base64url"),
      signature: sign(null, Buffer.from("envoyos.app.v1\0" + descriptor), privateKey).toString("base64url")
    }
    const stage = page.getByRole("button", { name: "Import for review" })
    await field.fill(JSON.stringify({ ...signed, descriptor: descriptor + " " }))
    await stage.click()
    await expect(page.getByRole("alert").filter({ hasText: /signature/ })).toBeVisible()
    await field.fill(JSON.stringify(signed))
    await stage.click()
    const release = page.locator("article").filter({ hasText: "notes v1" })
    await release.getByRole("button", { name: "Activate release" }).click()
    await expect(release).toContainText("Active")
  }
)

previewTest("Console reviews a signed account request against a saved account", async ({ page, baseURL }) => {
  const origin = baseURL ?? origins.api.replace("api.", "console.")
  await page.addInitScript(() => {
    sessionStorage.setItem(
      "envoyos.setup.provider",
      Date.now() + 900000 + " /applications/journal#setup=00000101-0000-4000-8000-000000000001"
    )
  })
  await page.goto(origin + "/accounts?preview=household&oauth=connected")
  // The household's only Google account waits for consent; the owner just signed in to it again.
  await previewAct(page, "Connections", "Reauthorize")
  await page.getByRole("link", { name: "Continue setup" }).click()

  await expect(page).toHaveURL(/#setup=00000101-0000-4000-8000-000000000001$/)
  await page.getByRole("button", { name: "Review request" }).click()
  const dialog = page.getByRole("dialog", { name: "Grant app access" })
  await dialog.getByRole("combobox", { name: "Account", exact: true }).click()
  await page.getByRole("option").first().click()
  await dialog.getByRole("button", { name: "Discover", exact: true }).click()
  await dialog.getByRole("combobox", { name: "Target", exact: true }).click()
  await page.getByRole("option").first().click()
  await expect(dialog.getByRole("checkbox").first()).toBeChecked()
  await dialog.getByRole("button", { name: "Save access" }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Unlink" })).toBeVisible()
})

previewTest("Console clears a denied setup request from the address", async ({ page, baseURL }) => {
  const origin = baseURL ?? origins.api.replace("api.", "console.")
  await page.goto(origin + "/applications/journal?preview=household#setup=00000101-0000-4000-8000-000000000001")
  await page.getByRole("button", { name: "Deny request" }).click()

  await expect(page).not.toHaveURL(/#setup=/)

  await page.reload()

  await expect(page.getByRole("region", { name: "Accounts" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Deny request" })).toHaveCount(0)
})

previewTest("Console connects imported OAuth accounts without contacting the provider", async ({ page, baseURL }) => {
  await apiOAuthJourney(page, baseURL ?? origins.api.replace("api.", "console."), true)
})

previewTest("Console imports OpenAPI and rehearses scoped reads and writes locally", async ({ page, baseURL }) => {
  const origin = baseURL ?? origins.api.replace("api.", "console.")
  await toolsJourney(page, origin, true)
  const back = page.getByRole("button", { name: "Back", exact: true })
  await back.click()
  await page.getByRole("button", { name: "New request" }).click()
  const dialog = page.getByRole("dialog", { name: "Save request" })
  await dialog.getByLabel("Request name").fill("Book review")
  for (const operation of [/add.?book/i, /search.?books/i]) {
    await dialog.getByRole("combobox", { name: "Add a step" }).click()
    await page.getByRole("option", { name: operation }).click()
  }
  await dialog.getByRole("checkbox").click()
  await dialog.getByRole("button", { name: "Save request" }).click()
  await page.getByText("Book review", { exact: true }).click()
  const flow = page.locator("details").filter({ hasText: "Book review" })
  await flow.getByRole("button", { name: "Run now" }).click()
  await expect(flow).toContainText("Pending")
  await expect(flow.locator("code")).toHaveCount(1)
  await page.getByText("Book review", { exact: true }).click()
  const pending = page.getByRole("row").filter({ hasText: "Pending" }).filter({ hasText: "workflow" })
  await pending.getByRole("link", { name: /add.?book/i }).click()
  await page.getByRole("button", { name: "Inspect request" }).click()
  await page.getByRole("button", { name: "Approve", exact: true }).click()
  await expect(page.getByRole("button", { name: "Approve", exact: true })).toHaveCount(0)
  await back.click()
  await expect(flow.locator("summary")).toContainText("Completed")
  await expect(flow.locator("code")).toHaveCount(2)
})

previewTest("returns focus after retrying a run", async ({ page }) => {
  // Drive thumbnails, the household's newest failed run.
  await page.goto(
    origins.api.replace("api.", "console.") + "/runs/00000004-0000-4000-8000-000000000001?preview=household"
  )
  const retry = page.getByLabel("Properties", { exact: true }).getByRole("button", { name: "Retry run" })
  await retry.click()
  await page.getByRole("dialog").getByRole("button", { name: "Retry run" }).click()
  await expect(page.getByRole("dialog")).toHaveCount(0)

  // The retry button if it is still on the page, else the page heading.
  const focused = await page.evaluate(() => {
    const active = document.activeElement
    return active?.tagName === "H1" || active?.textContent?.trim() === "Retry run"
  })
  expect(focused).toBe(true)
})

previewTest("disabling a webhook offers an undo", async ({ page }) => {
  await page.goto(
    origins.api.replace("api.", "console.") + "/webhooks/0000000a-0000-4000-8000-000000000001?preview=household"
  )
  await page.getByRole("button", { name: "Disable webhook" }).click()

  const toast = page.getByRole("status").filter({ hasText: "Webhook disabled" })
  await expect(toast).toBeVisible()
  await expect(page.getByRole("button", { name: "Enable webhook" })).toBeVisible()
  await toast.getByRole("button", { name: "Undo" }).click()

  await expect(page.getByRole("status").filter({ hasText: "Webhook enabled" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Disable webhook" })).toBeVisible()
})

previewTest("asks before pausing every agent", async ({ page }) => {
  await page.goto(origins.api.replace("api.", "console.") + "/agents?preview=household")
  const pause = page.getByRole("button", { name: "Pause all agents" })
  await pause.click()

  const confirm = page.getByRole("dialog", { name: "Pause all agents?" })
  await expect(confirm).toBeVisible()
  await confirm.getByRole("button", { name: "Cancel" }).click()
  await expect(confirm).toHaveCount(0)
  // Cancelling wrote nothing: the agents still run and focus is back on the button.
  await expect(pause).toBeFocused()

  await pause.click()
  await confirm.getByRole("button", { name: "Pause agents" }).click()
  await expect(page.getByRole("status").filter({ hasText: "All agents paused" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Resume all agents" })).toBeVisible()
})
