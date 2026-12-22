/**
 * How resumable uploads recover from a lost reservation.
 */
import { assert, it } from "@effect/vitest"
import { ObjectId } from "@envoyos/sdk/Identifiers"
import { Effect } from "effect"
import { FetchHttpClient } from "effect/http"

import { pendingUpload, upload, type UploadOptions } from "../src/Uploads.ts"

// The client keeps checkpoints in the browser's local storage. Node provides Web Storage only when started with
// `--localstorage-file`, so this map stands in for it.
const stored = new Map<string, string>()
// oxlint-disable-next-line landmines/no-test-doubles -- Node has no usable localStorage in Vitest workers.
Object.assign(globalThis, {
  localStorage: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key)
  }
})

const base = "https://files.example/storage"
const part = "https://bucket.example/part"

// A ten-byte file split into two five-byte parts.
const file = new File(["0123456789"], "digits.txt", { type: "text/plain" })
const sha256 = "84d89877f0d4041efb6bf91a16f0248f2fd573e6af05c19f96bedb9f882f7882"

const reply = (status: number, body: unknown) => Promise.resolve(Response.json(body, { status }))

const attempt = (id: string, objectId: ObjectId, received: Array<number>) => ({
  id,
  objectId,
  bytes: file.size,
  sha256,
  partSize: 5,
  received,
  expiresAt: Date.UTC(2100, 0, 1),
  state: "pending"
})

// Records the storage calls and the bytes sent to the object store. `answer` handles the URLs a test cares about;
// signing, part uploads and completion succeed by default.
const storage = (id: string, objectId: ObjectId, answer: (url: string) => Promise<Response> | undefined) => {
  const requests: Array<string> = []
  const parts: Array<string> = []

  const fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input)
    const method = input instanceof Request ? input.method : init?.method ?? "GET"
    requests.push(method + " " + url)

    const answered = answer(url)
    if (answered) return answered
    if (url === base + "/uploads/" + id + "/sign") return reply(200, { url: part })
    if (url === part) {
      parts.push(await new Response(init?.body).text())
      return new Response(null, { status: 200 })
    }
    if (url === base + "/uploads/" + id + "/complete") return reply(200, { id: objectId })

    return reply(404, { _tag: "Missing" })
  }

  return { requests, parts, fetch }
}

const run = (options: UploadOptions, fetch: typeof globalThis.fetch) =>
  upload(file, options).pipe(
    Effect.provide(FetchHttpClient.layer),
    Effect.provideService(FetchHttpClient.Fetch, fetch)
  )

const slotOf = (options: UploadOptions) => "workspace:upload:" + base + ":" + options.slot

const optionsFor = (): UploadOptions => ({ base, authorization: { share: "session" }, slot: crypto.randomUUID() })

it.effect("resumes a saved reservation and sends only the parts the server is missing", () =>
  Effect.gen(function*() {
    const options = optionsFor()
    const id = crypto.randomUUID()
    const objectId = ObjectId.make(crypto.randomUUID())
    stored.set(slotOf(options), id)
    const { requests, parts, fetch } = storage(id, objectId, (url) => {
      if (url === base + "/uploads/" + id) return reply(200, attempt(id, objectId, [1]))
      if (url === base + "/uploads") return reply(500, { _tag: "Unexpected" })
    })

    const result = yield* run(options, fetch)

    assert.deepStrictEqual(result, { id: objectId })
    assert.deepStrictEqual(parts, ["56789"])
    assert.isFalse(requests.includes("POST " + base + "/uploads"))
    assert.isNull(yield* pendingUpload(options))
  }))

it.effect.each([401, 404])(
  "starts a new reservation when the saved one answers %d",
  (status) =>
    Effect.gen(function*() {
      const options = optionsFor()
      const saved = crypto.randomUUID()
      const id = crypto.randomUUID()
      const objectId = ObjectId.make(crypto.randomUUID())
      stored.set(slotOf(options), saved)
      let checkpoint: string | undefined
      const { requests, parts, fetch } = storage(id, objectId, (url) => {
        if (url === base + "/uploads/" + saved) {
          return reply(status, { _tag: status === 401 ? "Unauthorized" : "Missing" })
        }
        if (url === base + "/uploads") return reply(200, attempt(id, objectId, []))
        if (url === base + "/uploads/" + id + "/complete") {
          checkpoint = stored.get(slotOf(options))
          return reply(200, { id: objectId })
        }
      })

      const result = yield* run(options, fetch)

      assert.deepStrictEqual(result, { id: objectId })
      assert.strictEqual(checkpoint, id)
      assert.deepStrictEqual(parts, ["01234", "56789"])
      assert.deepStrictEqual(requests.filter((request) => request.startsWith("GET")), [
        "GET " + base + "/uploads/" + saved
      ])
      assert.isNull(yield* pendingUpload(options))
    })
)

// The object store answers 403 once a signed URL expires, so the client signs the part again. Retries back off on
// the real clock.
it.live("signs a part again when the object store refuses its signed URL", () =>
  Effect.gen(function*() {
    const options = optionsFor()
    const id = crypto.randomUUID()
    const objectId = ObjectId.make(crypto.randomUUID())
    let refused = false
    const { requests, parts, fetch } = storage(id, objectId, (url) => {
      if (url === base + "/uploads") return reply(200, attempt(id, objectId, [1]))
      if (url === part && !refused) {
        refused = true
        return Promise.resolve(new Response(null, { status: 403 }))
      }
    })

    const result = yield* run(options, fetch)

    assert.deepStrictEqual(result, { id: objectId })
    assert.deepStrictEqual(parts, ["56789"])
    assert.strictEqual(requests.filter((request) => request === "POST " + base + "/uploads/" + id + "/sign").length, 2)
  }))
