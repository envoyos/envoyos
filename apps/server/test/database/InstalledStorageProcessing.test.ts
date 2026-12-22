/**
 * Processing of an installed app's files: metadata, thumbnails and malware scans, and what a rejected scan withdraws.
 */
import { assert, describe, layer } from "@effect/vitest"
import { installations } from "@envoyos/applications/Schema"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { OwnerId } from "@envoyos/sdk/Identifiers"
import { expectFailure } from "@envoyos/testing/Failures"
import { eq } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { FetchHttpClient } from "effect/http"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"
import sharp from "sharp"

import { uploadsPage } from "../../src/modules/storage/Inventory.ts"
import { identified, inStorage, textCollection } from "../fixtures/InstalledStorage.ts"
import { asRequest } from "../fixtures/Request.ts"
import { configured } from "../fixtures/ServerServices.ts"
import { Postgres } from "../setup/Postgres.ts"

// A managed scanner, so publishing and scanning need the owner's consent.
const managed = () =>
  configured({ SCAN_PROVIDER: "managed", PROCESSING_URL: "https://worker.example", PROCESSING_TOKEN: randomUUID() })

layer(Postgres.storage, { timeout: "90 seconds" })("Installed storage processing", (it) => {
  it.effect("fences a metadata lease when the installation revision changes, then completes the retry", () =>
    inStorage(Effect.gen(function*() {
      const { db, installation, prepare, invoke, put } = yield* textCollection
      const { id } = yield* put()
      const job = { id, kind: "metadata", consent: false }
      const lease = yield* prepare("processing.run", job)
      if (!Effect.isEffect(lease)) return yield* Effect.die("Expected work after commit")
      assert.containsSubset(yield* invoke("processing.run", job), { state: "retry", attempts: 1 })

      yield* db.update(installations).set({ revision: 2 }).where(eq(installations.id, installation.id))
      yield* Effect.gen(function*() {
        return yield* lease
      }).pipe(expectFailure({ _tag: "Conflict" }))
      yield* db.update(installations).set({ revision: 1 }).where(eq(installations.id, installation.id))
      yield* TestClock.adjust("1 second")

      assert.containsSubset(yield* invoke("processing.run", job), { state: "completed", attempts: 2 })
    })))

  it.effect("refuses to publish without consent under a managed scanner", () =>
    inStorage(Effect.gen(function*() {
      const { invoke, reserve, body } = yield* textCollection
      const { id } = yield* reserve()
      yield* invoke("objects.write", { id, body: body.toString("base64") })

      yield* invoke("objects.publish", { id, consent: false }).pipe(
        Effect.provide(managed()),
        expectFailure({ _tag: "Forbidden" })
      )
    })))

  describe("scans", () => {
    // A published file and a scan that answers with `response`.
    const scanned = Effect.gen(function*() {
      const context = yield* textCollection
      const file = yield* context.put()
      const settings = managed()
      const scan = (consent: boolean, response: object) =>
        context.invoke("processing.run", { id: file.id, kind: "scan", consent }).pipe(
          Effect.provide(settings),
          Effect.provideService(FetchHttpClient.Fetch, () => Promise.resolve(Response.json(response)))
        )
      const reject = Effect.gen(function*() {
        yield* scan(true, {})
        yield* TestClock.adjust("1 second")
        yield* scan(true, { clean: false })
      })

      return { ...context, file, scan, reject }
    })

    it.effect("needs the owner's consent", () =>
      inStorage(Effect.gen(function*() {
        const { scan } = yield* scanned

        yield* scan(false, { clean: true }).pipe(expectFailure({ _tag: "Forbidden" }))
      })))

    it.effect("retries an unanswered scan, then records the rejection", () =>
      inStorage(Effect.gen(function*() {
        const { scan } = yield* scanned

        assert.containsSubset(yield* scan(true, {}), { state: "retry", attempts: 1 })
        yield* TestClock.adjust("1 second")
        assert.containsSubset(yield* scan(true, { clean: false }), { state: "rejected", attempts: 2 })
      })))

    it.effect("lists a rejected scan without its output, and only to the owner", () =>
      inStorage(Effect.gen(function*() {
        const { db, actor, request, reject } = yield* scanned
        yield* reject
        const page = (owner: typeof actor) =>
          db.transaction((tx) => uploadsPage(undefined).pipe(asRequest({ ...request, actor: owner, tx })))

        const job = (yield* page(actor)).items.find((row) => "name" in row && row.name === "scan")

        assert.containsSubset(job, { section: "Processing", state: "rejected", attempts: 2 })
        assert.notProperty(job, "output")
        assert.isEmpty((yield* page({ ...actor, id: OwnerId.make(randomUUID()) })).items)
      })))

    it.effect("withdraws a rejected version from its shares and reads", () =>
      inStorage(Effect.gen(function*() {
        const { invoke, file, share, redeem, reject } = yield* scanned
        const live = yield* share(file.id, true)

        yield* reject

        yield* redeem(live.token).pipe(expectFailure({ _tag: "Missing" }))
        yield* invoke("objects.read", { id: file.id }).pipe(expectFailure({ _tag: "Missing" }))
      })))
  })

  describe("images", () => {
    // An 800 by 400 photo published to the `draft` collection.
    const photo = Effect.gen(function*() {
      const context = yield* textCollection
      const { invoke, input } = context
      const image = yield* Effect.promise(() =>
        sharp({ create: { width: 800, height: 400, channels: 3, background: "blue" } }).jpeg().toBuffer()
      )
      const transfer = yield* invoke("objects.reserve", {
        ...input,
        name: "photo.jpg",
        mediaType: "image/jpeg",
        bytes: image.length,
        sha256: sha256Hex(image),
        key: randomUUID()
      }, "draft").pipe(Effect.flatMap(identified))
      yield* invoke("objects.write", { ...transfer, body: image.toString("base64") }, "draft")
      const source = yield* invoke("objects.publish", { ...transfer, consent: false }, "draft").pipe(
        Effect.flatMap(identified)
      )

      return { ...context, source }
    })

    it.effect("reads an image's dimensions", () =>
      inStorage(Effect.gen(function*() {
        const { invoke, source } = yield* photo

        const metadata = yield* invoke("processing.run", { ...source, kind: "metadata", consent: false }, "draft")

        const parsed = yield* Schema.decodeUnknownEffect(
          Schema.Struct({ output: Schema.fromJsonString(Schema.Struct({ width: Schema.Int, height: Schema.Int })) })
        )(metadata)
        assert.deepStrictEqual(parsed.output, { width: 800, height: 400 })
      })))

    it.effect("makes a thumbnail once and deletes it with its source", () =>
      inStorage(Effect.gen(function*() {
        const { invoke, source } = yield* photo
        const thumbnail = invoke("processing.run", { ...source, kind: "thumbnail", consent: false }, "draft")

        const receipt = yield* thumbnail

        assert.deepStrictEqual(yield* thumbnail, receipt)
        const { output } = yield* Schema.decodeUnknownEffect(Schema.Struct({ output: Schema.String }))(receipt)
        const file = yield* invoke("objects.read", { id: output }, "draft").pipe(
          Effect.flatMap(Schema.decodeUnknownEffect(Schema.Struct({ body: Schema.String })))
        )
        const info = yield* Effect.promise(() => sharp(Buffer.from(file.body, "base64")).metadata())
        assert.strictEqual(info.width, 512)
        yield* invoke("objects.delete", source, "draft")
        yield* invoke("objects.read", { id: output }, "draft").pipe(expectFailure({ _tag: "Missing" }))
      })))
  })
})
