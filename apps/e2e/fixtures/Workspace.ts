import { expect, type Page } from "@playwright/test"

import { environment } from "./Environment.ts"
import { intelligenceJourney } from "./Intelligence.ts"
import { observeSettings } from "./Live.ts"
import { origins } from "./Origins.ts"
import { searchModelJourney } from "./SearchModels.ts"
import { workflowJourney } from "./Workflows.ts"

const api = origins.api + "/alpha"
const system = origins.api + "/system"

export async function workspaceJourney(page: Page, guest: Page, csrf: string) {
  const request = page.request
  const timezone = api + "/settings/timezone"
  const headers = { origin: origins.alpha, "x-csrf": csrf }
  const initial = await (await request.get(timezone)).json()
  expect(initial).toMatchObject({ source: "default", value: "UTC", revision: 0 })

  const second = await page.context().newPage()
  await second.goto(origins.alpha)
  const first = await page.context().newPage()
  const live = await observeSettings(first)
  const change = (tab: Page, value: string) =>
    tab.evaluate(async ({ url, headers, value, revision }) => {
      const result = await fetch(url, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json", "x-csrf": headers["x-csrf"] },
        body: JSON.stringify({ scope: "application", value, revision })
      })
      return result.status
    }, { url: timezone, headers, value, revision: initial.revision })
  const results = await Promise.all([change(first, "Asia/Kolkata"), change(second, "Europe/London")])
  expect(results.sort()).toEqual([200, 409])
  await second.close()

  const winner = await (await request.get(timezone)).json()
  expect(winner.source).toBe("application")
  expect(["Asia/Kolkata", "Europe/London"]).toContain(winner.value)
  await live.verifyAndDisconnect(winner.value)
  const device = await request.post(timezone, {
    headers,
    data: { scope: "device", revision: winner.revision, value: "Asia/Tokyo" }
  })
  expect(await device.json()).toMatchObject({ source: "device", value: "Asia/Tokyo" })

  await live.verifyCatchUp()
  await first.close()

  const other = await page.context().browser()!.newContext({ ignoreHTTPSErrors: true })
  await other.addCookies((await page.context().cookies()).filter((c) => c.name !== "__Host-preferences"))
  expect(await (await other.request.get(timezone)).json()).toMatchObject({ source: "application", value: winner.value })
  await other.close()
  const reset = await request.post(timezone + "/reset", {
    headers,
    data: { scope: "device", revision: winner.revision + 1 }
  })
  expect(await reset.json()).toMatchObject({ source: "application", value: winner.value })

  const session = await (await request.get(system + "/session")).json()
  const admin = { origin: origins.api, "x-csrf": session.csrf }

  const applications = system + "/telemetry/applications"
  const incidents = system + "/telemetry/incidents"

  // A signed-in guest keeps its session on owner-only routes: they refuse with 403, and only 401 signs out.
  expect((await guest.request.get(applications)).status()).toBe(403)
  expect((await guest.request.get(incidents)).status()).toBe(403)
  expect((await request.post(system + "/telemetry/webhook", { headers: admin, data: {} })).status()).toBe(403)
  expect(await (await request.get(applications)).json()).toMatchObject({ panel: "applications" })
  expect((await request.get(incidents)).status()).toBe(200)

  const checkpoints = system + "/recovery/points"

  expect((await guest.request.get(checkpoints)).status()).toBe(403)
  expect(await (await request.get(checkpoints)).json()).toEqual([])
  expect(await (await request.get(system + "/recovery/status")).json()).toMatchObject({
    backup_age_seconds: -1,
    backup_archive_healthy: 0
  })

  await workflowJourney(page, guest, csrf, admin)

  await intelligenceJourney(page, guest, headers, admin)
  const origin = { headers: { origin: origins.alpha } }
  expect((await guest.request.get(api + "/live?resource=settings", origin)).status()).toBe(403)
  expect((await request.get(api + "/live?resource=demo", origin)).status()).toBe(403)

  await guest.goto(origins.alpha + "/?demo")
  await expect(guest.locator("#live")).toHaveText("Sample note")
  const guestSession = await (await guest.request.get(api + "/session")).json()
  const restricted = { origin: origins.alpha, "x-csrf": guestSession.csrf }
  expect(
    (await guest.request.post(api + "/demo", { headers: restricted, data: { message: "private automobile" } })).status()
  ).toBe(200)
  await expect(guest.locator("#live")).toHaveText("Sample note, private automobile")
  expect((await guest.request.get(timezone)).status()).toBe(403)

  const query = (tab: Page, query: string) =>
    tab.request.post(api + "/search", { headers: tab === guest ? restricted : headers, data: { query } })
  await expect.poll(async () => (await query(guest, "automobile")).json()).toMatchObject({
    count: 1,
    items: [{ title: "private automobile", link: "/alpha/demo" }]
  })

  const events = await (await request.get(system + "/events?app=alpha&name=demo.resource.created")).json()
  expect(events).toMatchObject([{ app: "alpha", name: "demo.resource.created" }])
  const replay = system + "/events/" + events[0].id + "/replay"
  const decision = { action: "rebuild", reason: "Restore demo search" }
  const preview = await request.post(replay, { headers: admin, data: { ...decision, preview: true } })
  expect(await preview.json()).toEqual(["search.rebuild"])
  const denied = await guest.request.post(replay, {
    headers: { origin: origins.api, "x-csrf": guestSession.csrf },
    data: { ...decision, preview: false }
  })
  expect(denied.status()).toBe(401)

  const rebuild = await request.post(system + "/search/rebuild", {
    headers: admin,
    data: { steps: 20 }
  })
  expect(await rebuild.json()).toMatchObject({ phase: "complete", failed: 0 })
  const global = await request.post(system + "/search", { headers: admin, data: { query: "shared" } })
  expect(await global.json()).toMatchObject({ items: [{ app: "alpha", title: "Shared only on request" }] })
  expect((await (await query(guest, "shared")).json()).count).toBe(0)
  expect((await (await query(page, "automobile")).json()).count).toBe(0)
  expect((await (await query(guest, "vehicle")).json()).count).toBe(0)

  const semantic = api + "/settings/search.semantic"
  expect((await request.post(semantic, { headers, data: { scope: "application", revision: 0, value: true } })).status())
    .toBe(200)
  // Without an active embedding model, semantic search stays lexical and finds no synonym.
  expect((await (await query(guest, "vehicle")).json()).count).toBe(0)
  if (environment.aiFixtures) {
    await searchModelJourney(request, admin)
    await expect.poll(async () => (await query(guest, "vehicle")).json()).toMatchObject({
      count: 1,
      items: [{ title: "private automobile", link: "/alpha/demo" }]
    })
  }
  expect(
    (await guest.request.post(semantic, {
      headers: restricted,
      data: { scope: "application", revision: 1, value: false }
    })).status()
  ).toBe(403)
  expect((await request.get(system + "/cache")).status()).toBe(200)
  return async () => {
    // Cancelling the invitation removes the app grant but keeps the guest's session, so the app refuses with 403.
    expect((await query(guest, "vehicle")).status()).toBe(403)
    await expect(guest.locator("#live")).toHaveAttribute("data-status", "revoked")
    await expect(guest.locator("#live")).toHaveText("Access ended")
    expect((await guest.request.get(api + "/live?resource=demo", origin)).status())
      .toBe(403)
  }
}
