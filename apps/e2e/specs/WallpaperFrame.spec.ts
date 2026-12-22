/**
 * Run a creator package under the Home desktop response policy.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { contentSecurityPolicy } from "@envoyos/protocol/SecurityPolicy"
import { wallpaperFrame } from "@envoyos/protocol/WallpaperFrame"
import { expect, test } from "@playwright/test"
import { crc32 } from "node:zlib"

import { openOnLoad } from "../fixtures/HomePreview.ts"
import { previewTest } from "../fixtures/Isolation.ts"
import { origins } from "../fixtures/Origins.ts"

const home = "https://home.invalid"
const input = { api: "https://api.home.invalid", home, scripts: [] }

test("web wallpapers receive playback changes, stay offline and cannot read Home", async ({ page }) => {
  const requests: Array<string> = []
  await page.route("**/*", (route) => {
    if (route.request().url() === home + "/") {
      return route.fulfill({
        headers: { "Content-Security-Policy": contentSecurityPolicy("home", input) },
        contentType: "text/html",
        body: "<!doctype html><body></body>"
      })
    }
    if (route.request().url() === home + "/frames/wallpaper.html") {
      return route.fulfill({
        headers: { "Content-Security-Policy": contentSecurityPolicy("frame", input) },
        contentType: "text/html",
        body: wallpaperFrame
      })
    }
    requests.push(route.request().url())

    return route.abort()
  })
  await page.goto(home + "/")
  await page.evaluate(() => {
    const source = `<link href="styles/main.css" rel="stylesheet">
      <script type="module">
        import { wallpaper } from "@envoyos/wallpaper"
        import { report } from "./report.js"
        wallpaper.onResume(() => requestAnimationFrame(() => report("playing")))
        wallpaper.onSettingsChange(settings => report(settings.caption + " " + wallpaper.theme))
        wallpaper.onPause(async () => {
          try { top.document.body; report("Home exposed"); return } catch {}
          try { localStorage.length; report("Storage exposed"); return } catch {}
          try { await fetch("https://outside.invalid/"); report("Network exposed"); return } catch {}
          report("isolated")
          report("webrtc " + typeof RTCPeerConnection + " " + typeof RTCDataChannel)
          const nested = document.createElement("iframe")
          nested.srcdoc = "<scr" + "ipt>top.postMessage('nested ' + typeof RTCPeerConnection, '*')</scr" + "ipt>"
          document.body.append(nested)
          await new Promise((resolve) => setTimeout(resolve, 500))
          report("frames " + document.querySelectorAll("iframe").length)
          location.href = "https://outside.invalid/navigation"
        })
        report(wallpaper.paused && getComputedStyle(document.body).color)
      </script>`
    const files = new Map([
      ["index.html", new Blob([source])],
      ["styles/main.css", new Blob(["body { color: rgb(1, 2, 3) }"])],
      ["report.js", new Blob(["export const report = text => top.postMessage(text, '*')"])]
    ])
    const frame = document.createElement("iframe")
    const { port1, port2 } = new MessageChannel()
    const options = { paused: true, dark: false, fps: 30, speed: 100, settings: { caption: "Sea" } }
    const log = (event: MessageEvent) => {
      document.body.append(event.data, " ")
    }
    window.addEventListener("message", log)
    port1.onmessage = log
    frame.inert = true
    frame.sandbox.add("allow-scripts")
    frame.src = "/frames/wallpaper.html"
    frame.onload = () => {
      frame.contentWindow!.postMessage({ files, entry: "index.html", options }, "*", [port2])
    }
    document.addEventListener("resume", () => {
      port1.postMessage({ ...options, paused: false, dark: true, settings: { caption: "Sky" } })
    })
    document.addEventListener(
      "pause",
      () => port1.postMessage({ ...options, dark: true, settings: { caption: "Sky" } })
    )
    document.body.append(frame)
  })

  const body = page.locator("body")
  await expect(body).toContainText("ready")
  await expect(body).toContainText("rgb(1, 2, 3)")
  await page.evaluate(() => document.dispatchEvent(new Event("resume")))
  await expect(body).toContainText("Sky dark")
  await expect(body).toContainText("playing")
  await page.evaluate(() => document.dispatchEvent(new Event("pause")))
  await expect(body).toContainText("isolated")
  await expect(body).toContainText("frames 0")
  await expect(body).toContainText("webrtc undefined undefined")
  await expect(body).toContainText("navigated")
  await expect(body).not.toContainText("nested")
  expect(requests).toEqual([])
})

// A stored ZIP with one file. Home reads widget packages with fflate, which accepts the stored method.
function storedZip(name: string, content: string) {
  const data = Buffer.from(content)
  const file = Buffer.from(name)
  const local = Buffer.alloc(30)
  local.writeUInt32LE(0x04034b50, 0)
  local.writeUInt16LE(20, 4)
  local.writeUInt32LE(crc32(data), 14)
  local.writeUInt32LE(data.length, 18)
  local.writeUInt32LE(data.length, 22)
  local.writeUInt16LE(file.length, 26)

  const central = Buffer.alloc(46)
  central.writeUInt32LE(0x02014b50, 0)
  central.writeUInt16LE(20, 4)
  central.writeUInt16LE(20, 6)
  central.writeUInt32LE(crc32(data), 16)
  central.writeUInt32LE(data.length, 20)
  central.writeUInt32LE(data.length, 24)
  central.writeUInt16LE(file.length, 28)

  const offset = local.length + file.length + data.length
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(1, 8)
  end.writeUInt16LE(1, 10)
  end.writeUInt32LE(central.length + file.length, 12)
  end.writeUInt32LE(offset, 16)

  return Buffer.concat([local, file, data, central, file, end])
}

previewTest(
  "Home turns off a web widget that navigates its frame and keeps it off",
  async ({ page, policyViolations }) => {
    policyViolations.allow(
      "outside.invalid",
      "the package navigates its frame on purpose and the frame policy blocks it"
    )
    const homePage = origins.api.replace("api.", "")
    const notice = "This widget tried to leave its frame, so Home turned it off."
    const widget = "<script type=\"module\">location.href = \"https://outside.invalid/leak\"</script>"
    const outside: Array<string> = []
    page.on("request", (request) => {
      if (request.url().startsWith("https://outside.invalid")) outside.push(request.url())
    })

    await openOnLoad(page, "gallery")
    await page.goto(homePage + "/?preview=owner")
    await page.getByRole("button", { name: "Web widgets", exact: true }).click()
    await page.getByLabel("Import web widget").setInputFiles({
      name: "Leaky.zip",
      mimeType: "application/zip",
      buffer: storedZip("index.html", widget)
    })
    await page.getByRole("button", { name: "Install and add" }).click()
    await page.getByRole("button", { name: "Close window" }).click()

    const widgets = page.getByRole("region", { name: "Widgets" })
    await expect(widgets.getByText(notice)).toBeVisible()

    await page.reload()
    await page.getByRole("button", { name: "Close window" }).click()
    await expect(widgets.getByText(notice)).toBeVisible()
    await expect(widgets.locator("iframe")).toHaveCount(0)
    expect(outside).toEqual([])
  }
)

previewTest("Home paints the last wallpaper before its pack list loads", async ({ page }) => {
  const homePage = origins.api.replace("api.", "")
  const wallpaper = page.locator("[data-desktop] [data-scene] img")

  await page.goto(homePage + "/?preview=owner")
  await expect(wallpaper).toHaveAttribute("src", /\S/)

  // The pack database never opens on the next load, so the desktop keeps waiting for its pack list.
  await page.addInitScript(() => {
    const open = IDBFactory.prototype.open
    IDBFactory.prototype.open = function(this: IDBFactory, name: string, version?: number) {
      return name.startsWith("home.packs.") ? {} as IDBOpenDBRequest : open.call(this, name, version)
    }
  })
  await page.reload()

  await expect(wallpaper).toHaveAttribute("src", /\S/)
})

previewTest("a wallpaper playlist advances at its slot boundary", async ({ page }) => {
  const homePage = origins.api.replace("api.", "")
  const time = new Date("2026-12-22T09:00:00Z").getTime()
  const photo = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ=="

  await page.clock.install({ time })
  // One-minute slots that started 30 seconds ago: the bundled still now, the device photo from 09:00:30.
  await page.addInitScript(({ start, photo }) => {
    sessionStorage.setItem("home.picture.preview.background", photo)
    sessionStorage.setItem(
      "workspace.preview.home",
      JSON.stringify({
        "home.wallpaperMode": "Playlist",
        "home.rotation": { playlist: ["Dusk", "Photo"], schedule: [], interval: 1, random: false, start, dark: "Dusk" }
      })
    )
  }, { start: time - 30_000, photo })
  await page.goto(homePage + "/?preview=owner")

  const desktop = page.locator("[data-desktop]")
  await expect(desktop.locator("[data-scene='Dusk'] img")).toBeVisible()

  await page.clock.runFor(20_000)
  await expect(desktop.locator("[data-scene='Dusk'] img")).toBeVisible()

  await page.clock.runFor(15_000)
  await expect(desktop.locator(`img[src='${photo}']`)).toHaveCount(1)
  await expect(desktop.locator("[data-scene='Dusk']")).toHaveCount(0)
})
