/**
 * The preview isolation recorder sees every class of live request a preview could send.
 * @stability unstable
 * @since 0.0.1
 */
import { expect, test } from "@playwright/test"

import { recordLiveRequests } from "../fixtures/Isolation.ts"
import { origins } from "../fixtures/Origins.ts"

const consoleOrigin = origins.api.replace("api.", "console.")

// Console's policy refuses the WebSocket probe. This spec checks the recorder, so it bypasses the page policy.
test.use({ serviceWorkers: "block", bypassCSP: true })

test("the live request recorder sees fetch, EventSource, beacons, XHR and WebSockets but not page assets", async ({ context, page }) => {
  // Keep the probes off the live stack. Answered requests still reach the recorder.
  await context.route(/\/(system|identity)\//, (route) => route.abort())
  await page.goto(consoleOrigin + "/?preview")

  const recorder = recordLiveRequests(context)
  const socket = "wss://" + new URL(origins.api).host + "/live"

  const sent = Promise.all([
    page.waitForRequest(consoleOrigin + "/system/session"),
    page.waitForRequest(origins.api + "/system/live"),
    page.waitForRequest(origins.api + "/system/telemetry/browser"),
    page.waitForRequest(origins.api + "/identity/session"),
    page.waitForEvent("websocket")
  ])

  await page.evaluate(({ api, socket }) => {
    void fetch("/system/session").catch(() => undefined)
    navigator.sendBeacon(api + "/system/telemetry/browser", "x")

    const request = new XMLHttpRequest()
    request.open("GET", api + "/identity/session")
    request.send()

    Object.assign(globalThis, { probes: [new EventSource(api + "/system/live"), new WebSocket(socket)] })
  }, { api: origins.api, socket })
  await sent

  expect(recorder.requests).toEqual(expect.arrayContaining([
    "GET fetch " + consoleOrigin + "/system/session",
    "GET eventsource " + origins.api + "/system/live",
    "POST ping " + origins.api + "/system/telemetry/browser",
    "GET xhr " + origins.api + "/identity/session",
    "GET websocket " + socket
  ]))

  const recorded = recorder.requests.length
  const stylesheet = await page.locator("link[rel=stylesheet]").first().evaluate((link: HTMLLinkElement) => link.href)
  const asset = stylesheet + "?probe"
  const loaded = page.waitForRequest(asset)

  await page.evaluate((href) => {
    const link = document.createElement("link")
    link.rel = "stylesheet"
    link.href = href
    document.head.append(link)
  }, asset)
  await loaded

  expect(recorder.requests).toHaveLength(recorded)
})
