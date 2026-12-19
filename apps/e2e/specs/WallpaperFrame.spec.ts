/**
 * Run a creator package under the Home desktop response policy.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { wallpaperFrame } from "@envoyos/protocol/WallpaperFrame"
import { expect, test } from "@playwright/test"

test("web wallpapers receive playback changes, stay offline and cannot read Home", async ({ page }) => {
  const requests: Array<string> = []
  await page.route("**/*", (route) => {
    if (route.request().url() === "https://home.invalid/") {
      return route.fulfill({
        headers: { "Content-Security-Policy": "frame-ancestors 'none'" },
        contentType: "text/html",
        body: "<!doctype html><body></body>"
      })
    }
    requests.push(route.request().url())

    return route.abort()
  })
  await page.goto("https://home.invalid/")
  await page.evaluate((html) => {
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
    frame.srcdoc = html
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
  }, wallpaperFrame)

  const body = page.locator("body")
  await expect(body).toContainText("ready")
  await expect(body).toContainText("rgb(1, 2, 3)")
  await page.evaluate(() => document.dispatchEvent(new Event("resume")))
  await expect(body).toContainText("Sky dark")
  await expect(body).toContainText("playing")
  await page.evaluate(() => document.dispatchEvent(new Event("pause")))
  await expect(body).toContainText("isolated")
  await expect(body).toContainText("error")
  expect(requests).toEqual([])
})
