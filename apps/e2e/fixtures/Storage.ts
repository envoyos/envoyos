import { expect, type Page } from "@playwright/test"
import { createHash, randomUUID } from "node:crypto"

import { access } from "./Access.ts"
import { origins } from "./Origins.ts"
import { publicationJourney } from "./Publication.ts"

const hash = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex")

export async function storageJourney(page: Page, api: string, share: string) {
  const context = page.context()
  const part = 5 * 1024 * 1024
  const buffer = Buffer.concat([Buffer.alloc(part, 1), Buffer.alloc(part, 2), Buffer.from("tail")])
  const source = { name: "resume.bin", mimeType: "application/octet-stream", buffer }

  const first = await context.newPage()
  await first.goto(origins.alpha + "/?uploads")
  await first.route(
    api + "/storage/uploads/*/sign",
    (route) =>
      route.request().method() === "POST" && route.request().postDataJSON().number === 3
        ? route.abort()
        : route.continue()
  )

  await first.getByLabel("Source file").setInputFiles(source)
  await first.getByText("Start or resume").click()
  await expect(first.locator("#transfer")).toHaveText("uploading " + part * 2 + " 0", { timeout: 20000 })
  await first.getByText("Pause", { exact: true }).click()
  await expect(first.locator("#transfer")).toHaveText("Paused")
  await first.close()

  const second = await context.newPage()
  const signed: Array<number> = []
  second.on("request", (request) => {
    if (request.method() === "POST" && request.url().endsWith("/sign")) {
      signed.push(request.postDataJSON().number)
    }
  })
  await second.goto(origins.alpha + "/?uploads")
  const input = second.getByLabel("Source file")
  const start = second.getByText("Start or resume")
  const status = second.locator("#transfer")
  const changed = Buffer.from(buffer)
  changed[0] = 0

  await input.setInputFiles({ ...source, buffer: changed })
  await start.click()
  await expect(status).toHaveText("mismatch")
  expect(signed).toEqual([])

  let completions = 0
  await second.route(api + "/storage/uploads/*/complete", async (route) => {
    if (route.request().method() !== "POST" || ++completions > 1) return route.continue()

    const response = await route.fetch()
    expect(response.ok()).toBe(true)
    await route.abort()
  })

  await input.setInputFiles(source)
  await start.click()
  await expect(status).toHaveText("complete " + buffer.length + " " + buffer.length, { timeout: 20000 })
  expect(signed).toEqual([3])
  expect(completions).toBe(2)

  const id = await status.getAttribute("data-object")
  expect(id).toBeTruthy()
  await second.close()

  const visitor = await context.browser()!.newPage({ ignoreHTTPSErrors: true })
  const open = async (resourceType: "file" | "drop" | "collection", resourceId: string) => {
    const { fragment, id: grantId } = await access(page, "POST", "/shares", {
      app: "alpha",
      resourceType,
      resourceId,
      audience: "link",
      actions: resourceType !== "drop" ? ["preview", "download"] : ["upload"],
      ...(resourceType === "drop" ? { maxBytes: 18, maxFiles: 1 } : {}),
      expiresAt: Date.now() + 60000
    })
    await visitor.goto(share + "/#" + fragment)
    await visitor.getByText("Open shared item").click()
    await expect(visitor).toHaveURL(share + "/")
    return grantId
  }

  const grantId = await open("file", id!)
  await expect(visitor.locator("#name")).toHaveText(source.name)
  const network = await visitor.context().newCDPSession(visitor)
  await network.send("Network.enable")
  await network.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 0,
    downloadThroughput: 1024 * 1024,
    uploadThroughput: -1
  })
  const firstDownload = visitor.waitForEvent("download")
  await visitor.getByText("Download file").click()
  const canceled = await firstDownload
  await canceled.cancel()
  expect(await canceled.failure()).toBe("canceled")
  await network.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1
  })
  await network.detach()

  const pending = visitor.waitForEvent("download")
  await visitor.getByText("Download file").click()
  const download = await pending
  const stream = await download.createReadStream()
  const digest = createHash("sha256")
  for await (const chunk of stream) digest.update(chunk)
  expect(digest.digest("hex")).toBe(hash(buffer))

  const content = "/storage/objects/" + id + "/content"
  const partial = await visitor.request.get(share + content, { headers: { range: "bytes=-4" } })
  expect(partial.status()).toBe(206)
  expect((await partial.body()).toString()).toBe("tail")
  // A range past the end is unsatisfiable. A last byte before the first is ignored, as RFC 9110 says, so the whole
  // file is sent.
  const past = "bytes=" + buffer.length + "-"
  expect((await visitor.request.get(share + content, { headers: { range: past } })).status()).toBe(416)
  expect((await visitor.request.get(share + content, { headers: { range: "bytes=9-1" } })).status()).toBe(200)
  // Refusals with a valid credential never answer 401: another app's object is missing, and a grant that does not
  // cover a resource answers 404, or 403 when it names the resource but not the action.
  expect((await page.request.get(origins.api + "/beta" + content)).status()).toBe(404)
  await access(page, "POST", "/" + grantId, { action: "unpublish" })
  expect((await visitor.request.get(share + content)).status()).toBe(401)
  await visitor.evaluate(() => window.dispatchEvent(new Event("focus")))
  await expect(visitor.getByRole("heading", { name: "Link unavailable" })).toBeVisible()
  await expect(visitor.getByText(source.name)).toHaveCount(0)

  const { csrf } = await (await page.request.get(api + "/session")).json()
  const headers = { origin: origins.alpha, "x-csrf": csrf }
  const move = async (collectionId: string | null) => {
    expect(
      (await page.request.post(api + "/storage/objects/" + id + "/collection", { headers, data: { collectionId } }))
        .status()
    ).toBe(200)
  }
  const collection = randomUUID()
  await move(collection)
  await visitor.goto("about:blank")
  await visitor.route("**/storage/collections/*", (route) => route.abort(), { times: 1 })
  await open("collection", collection)
  await visitor.getByRole("button", { name: "Retry preview" }).click()
  await expect(visitor.getByRole("link", { name: source.name })).toBeVisible()
  expect((await visitor.request.get(share + content, { headers: { range: "bytes=0-0" } })).status()).toBe(206)
  await move(null)
  expect((await visitor.request.get(share + content)).status()).toBe(404)
  await visitor.goto("about:blank")
  await visitor.context().clearCookies()
  const redemption = visitor.waitForResponse(share + "/identity/share-redeem")
  await open("drop", randomUUID())
  const recipient = { headers: { "x-share": (await (await redemption).json()).session } }
  await expect(visitor.getByText("Download file")).toBeHidden()
  expect((await visitor.request.get(share + "/storage/collections/" + collection, recipient)).status()).toBe(404)
  expect((await visitor.request.get(share + content, recipient)).status()).toBe(403)
  const guestFile = {
    name: "hello.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Hello from a guest")
  }
  // A checkpoint the server no longer holds is dropped, and the upload starts again without asking.
  const reservation = () =>
    visitor.waitForResponse((response) =>
      response.url() === share + "/storage/uploads" && response.request().method() === "POST"
    )
  await visitor.getByLabel("File to send").setInputFiles(guestFile)
  await visitor.route("**/storage/uploads/*/sign", async (route) => {
    await visitor.getByRole("button", { name: "Pause upload" }).click()
    await route.abort()
  }, { times: 1 })
  const firstReservation = reservation()
  await visitor.getByText("Send file").click()
  const { id: abandoned } = await (await firstReservation).json()
  const resume = visitor.getByRole("button", { name: "Resume upload" })
  await expect(resume).toBeVisible()

  // Ending the paused upload on the server leaves this browser holding a checkpoint for an upload that is gone.
  const abort = await visitor.request.post(share + "/storage/uploads/" + abandoned + "/abort", {
    headers: { ...recipient.headers, origin: share },
    data: {}
  })
  expect(abort.status()).toBe(200)

  const secondReservation = reservation()
  await resume.click()
  expect((await (await secondReservation).json()).id).not.toBe(abandoned)
  await expect(visitor.locator("#message")).toHaveText("File sent.", { timeout: 10000 })
  await visitor.getByLabel("File to send").setInputFiles({
    name: "extra.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("x")
  })
  const refused = visitor.waitForResponse(share + "/storage/uploads")
  await visitor.getByText("Send file").click()
  // The drop already holds its one allowed file, so the quota refuses the second.
  expect((await refused).status()).toBe(413)
  await expect(visitor.locator("#message")).toContainText("Upload failed")
  await expect(visitor.locator("#discard")).toBeHidden()
  expect((await visitor.request.get(share + "/storage/objects")).status()).toBe(404)
  await publicationJourney(page, visitor, share, id!)
  await visitor.close()
}
