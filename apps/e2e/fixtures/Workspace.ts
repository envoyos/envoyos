import { expect, type Page } from "@playwright/test"

import { origins } from "./Origins.ts"
import { workflowJourney } from "./Workflows.ts"

const api = origins.api + "/alpha"
const system = origins.api + "/system"

export async function workspaceJourney(page: Page, guest: Page, csrf: string) {
  const request = page.request
  const timezone = api + "/settings/timezone"
  const headers = { origin: origins.alpha, "x-envoyos-csrf": csrf }
  const initial = await (await request.get(timezone)).json()
  expect(initial).toMatchObject({ source: "default", value: "UTC", revision: 0 })

  const second = await page.context().newPage()
  await second.goto(origins.alpha)
  const first = await page.context().newPage()
  await first.goto(origins.alpha)
  const change = (tab: Page, value: string) =>
    tab.evaluate(async ({ url, headers, value, revision }) => {
      const result = await fetch(url, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json", "x-envoyos-csrf": headers["x-envoyos-csrf"] },
        body: JSON.stringify({ scope: "application", value, revision })
      })
      return result.status
    }, { url: timezone, headers, value, revision: initial.revision })
  const results = await Promise.all([change(first, "Asia/Kolkata"), change(second, "Europe/London")])
  expect(results.sort()).toEqual([200, 409])
  await first.close()
  await second.close()

  const winner = await (await request.get(timezone)).json()
  expect(winner.source).toBe("application")
  expect(["Asia/Kolkata", "Europe/London"]).toContain(winner.value)
  const device = await request.post(timezone, {
    headers,
    data: { scope: "device", revision: winner.revision, value: "Asia/Tokyo" }
  })
  expect(await device.json()).toMatchObject({ source: "device", value: "Asia/Tokyo" })

  const other = await page.context().browser()!.newContext({ ignoreHTTPSErrors: true })
  await other.addCookies((await page.context().cookies()).filter((c) => c.name !== "__Host-envoyos-preferences"))
  expect(await (await other.request.get(timezone)).json()).toMatchObject({ source: "application", value: winner.value })
  await other.close()
  const reset = await request.post(timezone + "/reset", {
    headers,
    data: { scope: "device", revision: winner.revision + 1 }
  })
  expect(await reset.json()).toMatchObject({ source: "application", value: winner.value })

  const session = await (await request.get(system + "/session")).json()
  const admin = { origin: origins.api, "x-envoyos-csrf": session.csrf }
  await workflowJourney(page, guest, csrf, admin)
  const guestSession = await (await guest.request.get(api + "/session")).json()
  const restricted = { origin: origins.alpha, "x-envoyos-csrf": guestSession.csrf }
  expect(
    (await guest.request.post(api + "/demo", { headers: restricted, data: { message: "private automobile" } })).status()
  ).toBe(200)
  expect((await guest.request.get(timezone)).status()).toBe(401)

  const rebuild = await request.post(system + "/search/rebuild", {
    headers: admin,
    data: { model: "fixture-v1", steps: 20 }
  })
  expect(await rebuild.json()).toMatchObject({ phase: "complete", failed: 0 })
  const query = (tab: Page, query: string) =>
    tab.request.post(api + "/search", { headers: tab === guest ? restricted : headers, data: { query } })
  const global = await request.post(system + "/search", { headers: admin, data: { query: "shared" } })
  expect(await global.json()).toMatchObject({ items: [{ app: "alpha", title: "Shared only on request" }] })
  expect((await (await query(guest, "shared")).json()).count).toBe(0)
  expect((await (await query(page, "automobile")).json()).count).toBe(0)
  expect((await (await query(guest, "vehicle")).json()).count).toBe(0)

  const semantic = api + "/settings/search.semantic"
  expect((await request.post(semantic, { headers, data: { scope: "application", revision: 0, value: true } })).status())
    .toBe(200)
  expect(await (await query(guest, "vehicle")).json()).toMatchObject({
    count: 1,
    items: [{ title: "private automobile", link: "/alpha/demo" }]
  })
  expect(
    (await guest.request.post(semantic, {
      headers: restricted,
      data: { scope: "application", revision: 1, value: false }
    })).status()
  ).toBe(401)
  expect((await request.get(system + "/cache")).status()).toBe(200)
  return async () => expect((await query(guest, "vehicle")).status()).toBe(401)
}
