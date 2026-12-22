import { expect, type Page } from "@playwright/test"

import { origins } from "./Origins.ts"
import { rebuildIndex } from "./Search.ts"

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
  const { csrf } = await (await page.request.get(origins.api + "/system/session")).json()
  const rebuild = () => rebuildIndex(page.request, csrf)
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
