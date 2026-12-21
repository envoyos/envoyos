import { NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { Credentials } from "@envoyos/identity/Credentials"
import { ObjectId } from "@envoyos/sdk/Identifiers"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { blobs, objects } from "@envoyos/storage/uploads/Schema"
import { expectFailure } from "@envoyos/testing/Failures"
import { eq } from "drizzle-orm"
import { ConfigProvider, Effect, Layer, Schema } from "effect"
import { FetchHttpClient } from "effect/http"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"
import sharp from "sharp"

import { Postgres } from "../setup/Postgres.ts"
import { installedContext } from "./InstalledStorage.ts"

const settings = (values: Record<string, string>) => ConfigProvider.layer(ConfigProvider.fromUnknown(values))
const worker = { PROCESSING_URL: "https://worker.example", PROCESSING_TOKEN: randomUUID() }
const receipt = Schema.decodeUnknownEffect(Schema.Struct({ id: Schema.String }))
const published = Schema.decodeUnknownEffect(Schema.Struct({ id: ObjectId }))

layer(Postgres.storage, { timeout: "90 seconds" })("Processing jobs", (it) => {
  it.effect("bounds retries, keeps objects on integrity failures and renders PDFs before OCR", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const { db, invoke } = yield* installedContext
        const publish = Effect.fnUntraced(function*(body: Buffer, name: string, mediaType: string) {
          const upload = yield* receipt(
            yield* invoke("objects.reserve", {
              key: randomUUID(),
              bytes: body.length,
              sha256: sha256Hex(body),
              name,
              mediaType
            }, "draft")
          )
          yield* invoke("objects.write", { id: upload.id, body: body.toString("base64") }, "draft")

          return yield* published(yield* invoke("objects.publish", { id: upload.id, consent: false }, "draft"))
        })
        const run = (id: string, kind: string, consent: boolean) =>
          invoke("processing.run", { id, kind, consent }, "draft")

        const note = yield* publish(Buffer.from("note"), "note.txt", "text/plain")
        let calls = 0
        const outage = run(note.id, "scan", true).pipe(
          Effect.provide(settings({ SCAN_PROVIDER: "managed", ...worker })),
          Effect.provideService(FetchHttpClient.Fetch, () => {
            calls++
            return Promise.resolve(new Response(null, { status: 503 }))
          })
        )

        for (const attempts of [1, 2, 3, 4]) {
          assert.containsSubset(yield* outage, { state: "retry", attempts })
          yield* TestClock.adjust("999 millis")
          assert.containsSubset(yield* outage, { state: "retry", attempts })
          assert.strictEqual(calls, attempts)
          yield* TestClock.adjust("1 millis")
        }
        assert.containsSubset(yield* outage, { state: "rejected", attempts: 5 })
        assert.containsSubset(yield* outage, { state: "rejected", attempts: 5 })
        assert.strictEqual(calls, 5)

        for (const value of ["off", ""]) {
          const disabled = yield* run(note.id, "scan", true).pipe(Effect.provide(settings({ SCAN_PROVIDER: value })))

          assert.containsSubset(disabled, { state: "rejected", implementation: "off" })
        }

        const tampered = yield* publish(Buffer.from("original"), "tampered.txt", "text/plain")
        const [blob] = yield* db.select({ location: blobs.location, key: blobs.key }).from(objects)
          .innerJoin(blobs, eq(blobs.id, objects.blobId)).where(eq(objects.id, tampered.id))
        yield* (yield* StorageProvider).put(blob.location, blob.key, Buffer.from("replaced"))
        const scanned = yield* run(tampered.id, "scan", true).pipe(
          Effect.provide(settings({ SCAN_PROVIDER: "managed", ...worker })),
          Effect.provideService(FetchHttpClient.Fetch, () => Promise.resolve(Response.json({ clean: true })))
        )
        const [kept] = yield* db.select({ deletedAt: objects.deletedAt }).from(objects)
          .where(eq(objects.id, tampered.id))

        assert.containsSubset(scanned, { state: "retry" })
        assert.isNull(kept.deletedAt)

        const document = yield* publish(Buffer.from("%PDF-1.4 fixture"), "scan.pdf", "application/pdf")
        const page = yield* Effect.promise(() =>
          sharp({ create: { width: 40, height: 20, channels: 3, background: "white" } }).png().toBuffer()
        )
        const recognized: Array<string> = []
        const ocr = (consent: boolean) =>
          run(document.id, "ocr", consent).pipe(
            Effect.provide(settings({
              PDF_PROVIDER: "external",
              OCR_PROVIDER: "google",
              GOOGLE_VISION_KEY: randomUUID(),
              ...worker
            })),
            Effect.provideService(FetchHttpClient.Fetch, (url, init) => {
              if (String(url) === worker.PROCESSING_URL + "/pdf") return Promise.resolve(new Response(page))

              const { requests } = JSON.parse(String(init?.body))
              recognized.push(Buffer.from(requests[0].image.content, "base64").subarray(1, 4).toString())
              return Promise.resolve(Response.json({ responses: [{ fullTextAnnotation: { text: "page text" } }] }))
            })
          )

        yield* ocr(false).pipe(expectFailure({ _tag: "Forbidden" }))
        assert.isEmpty(recognized)

        const { output } = yield* Schema.decodeUnknownEffect(Schema.Struct({ output: Schema.String }))(yield* ocr(true))
        const text = yield* Schema.decodeUnknownEffect(Schema.Struct({ body: Schema.String }))(
          yield* invoke("objects.read", { id: output }, "draft")
        )

        assert.deepStrictEqual(recognized, ["PNG"])
        assert.strictEqual(Buffer.from(text.body, "base64").toString(), "page text")
      }).pipe(
        Effect.provide([runtime, Credentials.optionalLayer.pipe(Layer.provide(FetchHttpClient.layer))]),
        Effect.provide(NodeServices.layer)
      )
    }))
})
