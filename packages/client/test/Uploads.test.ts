import { assert, it } from "@effect/vitest"
import { Effect } from "effect"
import { FetchHttpClient } from "effect/http"
import { createHash, randomUUID } from "node:crypto"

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

it.effect("starts a new reservation when the saved one is gone", () =>
  Effect.gen(function*() {
    const file = new File(["release notes"], "notes.txt", { type: "text/plain" })
    const options: UploadOptions = { base, authorization: { share: "session" }, slot: randomUUID() }
    const saved = randomUUID()
    const fresh = { id: randomUUID(), objectId: randomUUID() }
    const slot = "workspace:upload:" + base + ":" + options.slot
    stored.set(slot, saved)
    let checkpoint: string | undefined

    const requests: Array<string> = []
    const reply = (status: number, body: unknown) => Promise.resolve(Response.json(body, { status }))
    const fetch = (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input)
      const method = input instanceof Request ? input.method : init?.method ?? "GET"
      requests.push(method + " " + url)

      if (url === base + "/uploads/" + saved) return reply(401, { _tag: "Unauthorized" })
      if (url === base + "/uploads") {
        return reply(200, {
          ...fresh,
          bytes: file.size,
          sha256: createHash("sha256").update("release notes").digest("hex"),
          partSize: 5 * 1024 ** 2,
          received: [],
          expiresAt: Date.now() + 60000,
          state: "pending"
        })
      }
      if (url === base + "/uploads/" + fresh.id + "/sign") return reply(200, { url: "https://bucket.example/part" })
      if (url === "https://bucket.example/part") return Promise.resolve(new Response(null, { status: 200 }))
      if (url === base + "/uploads/" + fresh.id + "/complete") {
        checkpoint = stored.get(slot)
        return reply(200, { id: fresh.objectId })
      }

      return reply(404, { _tag: "Missing" })
    }

    const result = yield* upload(file, options).pipe(Effect.provideService(FetchHttpClient.Fetch, fetch))

    assert.deepStrictEqual(result, { id: fresh.objectId })
    assert.strictEqual(checkpoint, fresh.id)
    assert.deepStrictEqual(requests.filter((request) => request.startsWith("GET")), [
      "GET " + base + "/uploads/" + saved
    ])
    assert.isNull(yield* pendingUpload(options))
  }))
