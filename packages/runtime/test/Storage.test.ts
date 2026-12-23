/**
 * Streaming uploads: resuming a transfer without resending received parts, and refusing bytes that do not match.
 * Streaming reads: checking the digest of a whole file and trimming a range the provider ignored.
 */
import { assert, describe, it } from "@effect/vitest"
import { InstallationId, ObjectId, PrincipalId } from "@envoyos/sdk/Identifiers"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect, type Schema, Stream } from "effect"
import { FetchHttpClient } from "effect/http"
import { createHash, randomUUID } from "node:crypto"

import { InstalledSession } from "../src/Installed.ts"
import { readStream, uploadStream } from "../src/Storage.ts"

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
    actor: { id: PrincipalId.make(randomUUID()), kind: "owner", fresh: false },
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

// Core signs a download for `file` and the object store serves `served`, split into 64 KiB chunks as a socket would.
const downloads = (file: Buffer, served: Buffer = file) => {
  const ranges: Array<string | null> = []
  const session: typeof InstalledSession.Service = {
    installation: InstallationId.make(randomUUID()),
    name: "Drive",
    actor: { id: PrincipalId.make(randomUUID()), kind: "owner", fresh: false },
    revision: 1,
    csrf: "proof",
    invoke: () =>
      Effect.succeed({
        url: "https://bucket.example/file",
        bytes: file.length,
        sha256: createHash("sha256").update(file).digest("hex")
      }),
    check: () => Effect.die("unexpected check")
  }
  const read = <E, R>(stream: Stream.Stream<Uint8Array, E, R>) =>
    Stream.runCollect(stream).pipe(
      Effect.map((chunks) => Buffer.concat(chunks)),
      Effect.provideService(InstalledSession, session),
      Effect.provideService(FetchHttpClient.Fetch, (url, init) => {
        ranges.push(new Request(url, init).headers.get("range"))
        const chunks = Array.from(
          { length: Math.ceil(served.length / 65536) },
          (_, index) => served.subarray(index * 65536, (index + 1) * 65536)
        )
        const body = new ReadableStream<Uint8Array>({
          pull: (controller) => {
            const chunk = chunks.shift()
            if (chunk) controller.enqueue(chunk)
            else controller.close()
          }
        })
        return Promise.resolve(new Response(body, { status: 200 }))
      }),
      Effect.provide(FetchHttpClient.layer)
    )

  return { ranges, read }
}

describe("Storage.readStream", () => {
  it("takes a file's ObjectId, not a plain string", () => {
    // @ts-expect-error A transfer id or any other string is not a file id.
    const unbranded = readStream("files", randomUUID())

    assert.isDefined(unbranded)
  })

  const file = Buffer.from(Array.from({ length: 5 * 1024 ** 2 }, (_, index) => index % 251))

  it.effect("streams a 5 MiB file whose bytes match its digest", () =>
    Effect.gen(function*() {
      const { ranges, read } = downloads(file)

      const bytes = yield* read(readStream("files", objectId))

      assert.isTrue(bytes.equals(file))
      assert.deepStrictEqual(ranges, [null])
    }))

  it.effect("fails with Integrity when one served byte differs from the file", () =>
    Effect.gen(function*() {
      const tampered = Buffer.from(file)
      tampered[3 * 1024 ** 2] ^= 1
      const { read } = downloads(file, tampered)

      yield* read(readStream("files", objectId)).pipe(expectFailure({ _tag: "StorageFailure", reason: "Integrity" }))
    }))

  it.effect("requests a range and trims the whole file a provider sends instead", () =>
    Effect.gen(function*() {
      const { ranges, read } = downloads(file)

      const bytes = yield* read(readStream("files", objectId, { start: 70000, end: 200000 }))

      assert.isTrue(bytes.equals(file.subarray(70000, 200001)))
      assert.deepStrictEqual(ranges, ["bytes=70000-200000"])
    }))
})
