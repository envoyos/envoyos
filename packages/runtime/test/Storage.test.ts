/**
 * Streaming uploads: resuming a transfer without resending received parts, and refusing bytes that do not match.
 */
import { assert, describe, it } from "@effect/vitest"
import { InstallationId, ObjectId } from "@envoyos/sdk/Identifiers"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect, type Schema, Stream } from "effect"
import { FetchHttpClient } from "effect/http"
import { createHash, randomUUID } from "node:crypto"

import { InstalledSession } from "../src/Installed.ts"
import { uploadStream } from "../src/Storage.ts"

const content = "0123456789"
const sha256 = (value: string) => createHash("sha256").update(value).digest("hex")
const input = { key: "upload-1", name: "notes.txt", mediaType: "text/plain", bytes: 10, sha256: sha256(content) }
const id = randomUUID()
const objectId = ObjectId.make(randomUUID())

// Core answers the session's storage operations and the object store answers part uploads. Both record what they
// receive, so a test can see what went over the wire.
const transport = (transfer: { readonly state: string; readonly received: ReadonlyArray<number> }) => {
  const operations: Array<{ readonly operation: string; readonly payload: Schema.Json }> = []
  const parts: Array<{ readonly url: string; readonly body: string }> = []
  const session: typeof InstalledSession.Service = {
    installation: InstallationId.make(randomUUID()),
    name: "Notes",
    actor: { id: "owner", kind: "owner", fresh: false },
    revision: 1,
    csrf: "proof",
    invoke: (operation, _resource, payload) =>
      Effect.sync(() => {
        operations.push({ operation, payload })
        const fields = payload as Record<string, Schema.Json>

        if (operation === "storage.objects.reserve") {
          return { id, objectId, partSize: 4, bytes: 10, sha256: input.sha256, expiresAt: 0, ...transfer }
        }
        if (operation === "storage.objects.write" && "number" in fields) {
          return { url: "https://bucket.example/" + fields.number }
        }
        if (operation === "storage.objects.publish") {
          return {
            id: objectId,
            version: 1,
            name: input.name,
            mediaType: input.mediaType,
            bytes: 10,
            sha256: input.sha256
          }
        }

        return null
      }),
    check: () => Effect.die("unexpected check")
  }

  const provide = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    effect.pipe(
      Effect.provideService(InstalledSession, session),
      Effect.provideService(FetchHttpClient.Fetch, async (url, init) => {
        const request = new Request(url, init)
        parts.push({ url: request.url, body: await request.text() })
        return new Response(null, { status: 200 })
      }),
      Effect.provide(FetchHttpClient.layer)
    )

  return { operations, parts, provide }
}

const chunks = (...values: Array<string>) => Stream.fromIterable(values.map((value) => Buffer.from(value)))

describe("Storage.uploadStream", () => {
  it.effect("sends only the parts the transfer has not received and publishes the file", () =>
    Effect.gen(function*() {
      const { operations, parts, provide } = transport({ state: "pending", received: [1] })

      const stored = yield* provide(uploadStream("notes", input, chunks("012", "345", "6789")))

      assert.deepStrictEqual(parts, [
        { url: "https://bucket.example/2", body: "4567" },
        { url: "https://bucket.example/3", body: "89" }
      ])
      assert.strictEqual(stored.id, objectId)
      assert.strictEqual(operations.at(-1)?.operation, "storage.objects.publish")
    }))

  it.effect("publishes a completed transfer without sending any bytes", () =>
    Effect.gen(function*() {
      const { parts, provide } = transport({ state: "completed", received: [1, 2, 3] })

      const stored = yield* provide(uploadStream("notes", input, chunks(content)))

      assert.isEmpty(parts)
      assert.strictEqual(stored.id, objectId)
    }))

  it.effect("aborts the transfer and publishes nothing when the bytes do not match the declared digest", () =>
    Effect.gen(function*() {
      const { operations, provide } = transport({ state: "pending", received: [] })

      yield* provide(uploadStream("notes", input, chunks("0123456780"))).pipe(
        expectFailure({ _tag: "StorageFailure", reason: "Integrity" })
      )

      assert.deepStrictEqual(operations.at(-1), { operation: "storage.objects.write", payload: { id, abort: true } })
      assert.notInclude(operations.map(({ operation }) => operation), "storage.objects.publish")
    }))

  it.effect("aborts as soon as the stream runs past the declared size", () =>
    Effect.gen(function*() {
      const { operations, parts, provide } = transport({ state: "pending", received: [] })

      yield* provide(uploadStream("notes", input, chunks("01234567", "89X", "never read"))).pipe(
        expectFailure({ _tag: "StorageFailure", reason: "Integrity" })
      )

      assert.deepStrictEqual(parts.map(({ body }) => body), ["0123", "4567"])
      assert.deepStrictEqual(operations.at(-1), { operation: "storage.objects.write", payload: { id, abort: true } })
    }))
})
