import { DocumentView, ShareAccessResult, ShareGrant } from "@envoyos/protocol/Sharing"
import { expect, type Page } from "@playwright/test"
import { Schema } from "effect"
import { randomUUID } from "node:crypto"

import { access } from "./Access.ts"

/** Verify recipient access and leave one active link for the recovery journey. */
export async function recipientJourney(
  guest: Page,
  owner: Page,
  share: string,
  invitation: { id: string; guest: string },
  data: { id: string; message: string }
) {
  const guestContext = guest.context()
  const browser = guestContext.browser()!
  const preview = { app: "alpha", resourceId: data.id, actions: ["preview"] }
  const publish = async (payload: object) => {
    const result = await access(owner, "POST", "/shares", { ...preview, expiresAt: Date.now() + 60000, ...payload })
    return (result as { fragment: string }).fragment
  }
  const expiresAt = Date.now() + 2000
  const short = await publish({ audience: "link", expiresAt })
  const named = await publish({ audience: "guest", guestId: invitation.guest })

  await guest.goto(share + "/#" + named)
  const open = guest.getByRole("button", { name: "Open shared item" })
  await open.click()
  await expect(guest.getByRole("status")).toContainText("Couldn’t open this link")
  await expect(guest.locator("#preview")).toBeEmpty()

  const tab = guestContext.waitForEvent("page")
  await guest.getByRole("link", { name: "Sign in" }).click()
  const login = await tab
  await expect(login).toHaveURL(share + "/")
  await login.close()
  await guest.bringToFront()
  await open.press("Enter")
  await expect(guest.locator("#preview")).toHaveText(data.message)

  await access(owner, "POST", "/" + invitation.id, { action: "disable", guestId: invitation.guest })
  await guest.evaluate(() => window.dispatchEvent(new Event("focus")))
  await expect(guest.getByRole("heading", { name: "Link unavailable" })).toBeVisible()
  await expect(guest.getByText(data.message)).toHaveCount(0)
  await guestContext.close()

  const fragment = await publish({ audience: "link" })
  const visitor = await browser.newPage({ ignoreHTTPSErrors: true })
  await expect.poll(() => Date.now()).toBeGreaterThan(expiresAt)
  await visitor.goto(share + "/#" + short)
  await visitor.getByText("Open shared item").click()
  await expect(visitor.getByRole("status")).toContainText("Couldn’t open this link")
  await expect(visitor.locator("#preview")).toBeEmpty()
  await visitor.goto("about:blank")

  await visitor.goto(share + "/#" + fragment)
  const previewResponse = visitor.waitForResponse(share + "/identity/share-access")
  await visitor.getByText("Open shared item").click()
  const response = await previewResponse
  expect(response.headers()["cache-control"]).toContain("no-store")
  expect(response.request().headers()["referer"] ?? "").toBe("")
  await expect(visitor.locator("#preview")).toHaveText(data.message)
  await expect(visitor).toHaveURL(share + "/")

  // Recipients have no session, yet their errors still reach the share host without the message.
  const observation = visitor.waitForResponse((reply) =>
    reply.url() === share + "/telemetry/browser" && Boolean(reply.request().postData()?.includes("TypeError"))
  )
  const marker = randomUUID()
  await visitor.evaluate((secret) => {
    window.dispatchEvent(new ErrorEvent("error", { error: new TypeError(secret), message: secret }))
  }, marker)
  const report = await observation
  expect(report.status()).toBe(200)
  expect(report.request().postData()).not.toContain(marker)

  await visitor.goto("about:blank")
  await documentReview(visitor, share)
  await visitor.close()
  return fragment
}

// The disposable stack has no installed Notes server. Exercise its recipient contract at the network boundary.
async function documentReview(visitor: Page, share: string) {
  const session = randomUUID()
  const image = await visitor.evaluate(() => {
    const canvas = document.createElement("canvas")
    canvas.width = 2
    canvas.height = 2
    return canvas.toDataURL("image/jpeg").split(",")[1]!
  })
  let revision = "a".repeat(64)
  let comment: unknown
  let shareHeader: string | undefined
  // Encode each answer with the schema Share decodes, so a contract change fails to compile here.
  await visitor.route(share + "/identity/share-redeem", (route) => route.fulfill({
    json: Schema.encodeSync(ShareGrant)({ session, document: true, live: true, actions: ["preview", "comment"] })
  }))
  await visitor.route(share + "/identity/share-access", (route) => {
    const payload = route.request().postDataJSON()
    if (payload.check) {
      return route.fulfill({
        json: Schema.encodeSync(ShareAccessResult)({
          valid: true,
          expiresAt: Date.now() + 15 * 60_000,
          revision
        })
      })
    }
    if (payload.action === "preview") {
      return route.fulfill({
        json: Schema.encodeSync(DocumentView)({
          title: "Trip plan",
          content: "<strong>Meet at the station</strong>",
          revision,
          ...revision.startsWith("a") ? { images: [image] } : {}
        })
      })
    }
    if (payload.revision !== revision) return route.fulfill({ status: 409, json: { _tag: "Conflict" } })

    comment = payload
    shareHeader = route.request().headers()["x-share"]
    return route.fulfill({ json: Schema.encodeSync(ShareAccessResult)({ id: randomUUID(), uploaded: true }) })
  })

  await visitor.setViewportSize({ width: 360, height: 720 })
  await visitor.goto(share + "/#" + randomUUID())
  await expect(visitor.getByText("Trip plan")).toHaveCount(0)
  await visitor.getByRole("button", { name: "Open shared item" }).press("Enter")
  await expect(visitor.locator("#preview")).toHaveText("<strong>Meet at the station</strong>")
  await expect(visitor.getByRole("button", { name: "Download text" })).toHaveCount(0)

  const attachment = visitor.getByRole("img", { name: "Shared image 1" })
  await expect(attachment).toHaveJSProperty("naturalWidth", 2)

  const feedback = visitor.getByLabel("Comment for the owner")
  await feedback.fill("Which station?")
  revision = "b".repeat(64)
  await visitor.getByText("Send comment").click()
  await expect(visitor.getByRole("status")).toContainText("The owner updated")
  await expect(feedback).toHaveValue("Which station?")
  await expect(attachment).toHaveCount(0)
  await visitor.getByText("Send comment").click()
  await expect(visitor.getByRole("status")).toHaveText("Comment sent.")
  expect(comment).toEqual({ action: "comment", content: "Which station?", revision })
  expect(shareHeader).toBe(session)
}
