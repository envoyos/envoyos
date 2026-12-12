import { expect, type Page, request } from "@playwright/test"
import { randomUUID } from "node:crypto"
import { gzipSync } from "node:zlib"

import { origins } from "./Origins.ts"

export async function tideJourney(page: Page) {
  const api = origins.api + "/tide"
  const origin = origins.api.replace("api.", "tide.")
  const screen = await page.context().newPage()
  const device = await request.newContext({ ignoreHTTPSErrors: true })

  try {
    const loaded = screen.waitForResponse((response) =>
      response.url().startsWith(api + "/accounts") &&
      response.request().method() === "GET"
    )
    await screen.goto(origin + "/home?from=journey")
    await screen.getByRole("link", { name: "Sign in with envoyos" }).click()
    await expect(screen).toHaveURL(origin + "/home?from=journey")
    expect((await loaded).status()).toBe(200)

    const session = await screen.request.get(api + "/session", { headers: { origin } })
    const headers = { origin, "x-envoyos-csrf": (await session.json()).csrf, "x-contract-version": "1" }

    for (const handle of ["viewer_one", "viewer_two"]) {
      const created = await screen.request.post(api + "/accounts", { headers, data: { handle, colour: "#198ceb" } })
      expect(created.status()).toBe(200)
    }

    const pairing = await screen.request.post(api + "/devices/pairings", {
      headers,
      data: { name: "Browser", scopes: ["ingest", "read"] }
    })
    expect(pairing.status()).toBe(200)

    const data = { code: (await pairing.json()).code }
    const paired = await device.post(api + "/devices/pair", { data })
    expect(paired.status()).toBe(200)
    expect((await device.post(api + "/devices/pair", { data })).status()).toBe(404)

    const grant = await paired.json()
    const bearer = { authorization: "Bearer " + grant.token, "content-type": "application/gzip" }
    const now = Date.now()
    const batch = gzipSync(JSON.stringify({
      batchId: randomUUID(),
      extension: "0.0.1",
      sentAt: now,
      records: [{
        kind: "nav",
        how: "load",
        url: "https://x.com/home",
        at: now,
        capturedAt: now,
        id: randomUUID(),
        viewerId: "1100000000000000001",
        tabId: 7
      }]
    }))

    for (const duplicate of [false, true]) {
      const upload = await device.post(api + "/ingest", { headers: bearer, data: batch })
      expect(upload.status()).toBe(200)
      expect(await upload.json()).toMatchObject({ kept: 1, duplicate })
    }

    await expect.poll(async () => {
      const health = await screen.request.get(api + "/captures/health", { headers })
      expect(health.status()).toBe(200)
      return (await health.json()).unattributed
    }, { timeout: 15000 }).toBe(1)

    expect((await screen.request.delete(api + "/devices/" + grant.device.id, { headers })).status()).toBe(204)
    expect((await device.get(api + "/devices/me", { headers: bearer })).status()).toBe(401)
  } finally {
    await device.dispose()
    await screen.close()
  }
}
