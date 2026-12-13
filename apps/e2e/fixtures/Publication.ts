import { expect, type Page } from "@playwright/test"

import { origins } from "./Origins.ts"

export async function publicationJourney(page: Page, visitor: Page, auth: string, share: string, resourceId: string) {
  const headers = { origin: auth }
  const data = {
    app: "alpha",
    resourceType: "file",
    resourceId,
    actions: ["preview"],
    audience: "public",
    confirm: true,
    expiresAt: Date.now() + 60000
  }
  const publish = async (indexPublic: boolean) => {
    const response = await page.request.post(auth + "/identity/share-create", {
      headers,
      data: { ...data, indexPublic }
    })
    expect(response.status()).toBe(200)
    return (await response.json()).id
  }
  const revoke = async (id: string) =>
    expect((await page.request.post(auth + "/identity/share-revoke", { headers, data: { id } })).status()).toBe(200)
  const system = origins.api + "/system"
  const { csrf } = await (await page.request.get(system + "/session")).json()
  const rebuild = async () => {
    // Publishing may advance the index during a rebuild. A conflict leaves its cursor resumable.
    await expect.poll(async () => {
      const response = await page.request.post(system + "/search/rebuild", {
        headers: { origin: origins.api, "x-csrf": csrf },
        data: { model: "fixture-v1", steps: 20 }
      })
      if (response.status() === 409) return "busy"
      expect(response.status()).toBe(200)
      return (await response.json()).phase
    }).toBe("complete")
  }
  const query = async () => {
    const result = await visitor.request.post(share + "/search", {
      headers: { origin: share },
      data: { query: "resume.bin" }
    })
    expect(result.status()).toBe(200)
    return result.json()
  }
  const unlisted = await publish(false)
  await rebuild()
  expect(await query()).toEqual({ count: 0, items: [] })
  const listed = await publish(true)
  await rebuild()
  expect(await query()).toMatchObject({ count: 1, items: [{ link: "/#" + listed, title: "resume.bin" }] })
  await revoke(listed)
  expect(await query()).toEqual({ count: 0, items: [] })
  await revoke(unlisted)
}
