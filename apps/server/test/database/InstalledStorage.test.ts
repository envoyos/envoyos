/**
 * Installed apps' object storage: reservations, writes, quota, downloads, listing, previews and deletion, and how
 * provider calls stay outside authorization transactions.
 */
import * as PgClient from "@effect/sql-pg/PgClient"
import { assert, describe, layer } from "@effect/vitest"
import { sha256Hex } from "@envoyos/crypto/Digest"
import type { Database } from "@envoyos/database/Database"
import type { Credentials } from "@envoyos/identity/Credentials"
import { InstalledSession } from "@envoyos/runtime/Installed"
import * as Storage from "@envoyos/runtime/Storage"
import { ObjectId, OwnerId } from "@envoyos/sdk/Identifiers"
import { FilePage, SignedDownload } from "@envoyos/sdk/Storage"
import { revisions } from "@envoyos/settings/Schema"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import type { StorageConfig } from "@envoyos/storage/StorageConfig"
import { head } from "@envoyos/storage/uploads/Multipart"
import { objects, uploads } from "@envoyos/storage/uploads/Schema"
import { expectFailure } from "@envoyos/testing/Failures"
import { eq } from "drizzle-orm"
import { Deferred, Effect, Exit, Fiber, Ref, Schema, Stream } from "effect"
import { FetchHttpClient, HttpClient } from "effect/http"
import type { ChildProcessSpawner } from "effect/process"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import type { ProcessingSettings } from "../../src/config/ProcessingSettings.ts"
import { storageAvailability, storageOperation } from "../../src/modules/storage/Installed.ts"
import { installedContext, seedInstallation } from "../fixtures/Installation.ts"
import { allAllocations, identified, inStorage, textCollection } from "../fixtures/InstalledStorage.ts"
import { outsideTransaction } from "../fixtures/Isolation.ts"
import { asRequest } from "../fixtures/Request.ts"
import type { Configs } from "../fixtures/ServerServices.ts"
import { Postgres } from "../setup/Postgres.ts"

// What an installed operation needs once it runs outside the case's own provisions.
type Served =
  | Database
  | StorageProvider
  | Credentials
  | ChildProcessSpawner.ChildProcessSpawner
  | HttpClient.HttpClient
  | Configs
  | ProcessingSettings
  | StorageConfig

layer(Postgres.storage, { timeout: "90 seconds" })("Installed storage", (it) => {
  describe("transfers", () => {
    it.effect("refuse a file type the collection does not accept", () =>
      inStorage(Effect.gen(function*() {
        const { invoke, input } = yield* textCollection

        yield* invoke("objects.reserve", { ...input, key: randomUUID(), mediaType: "image/png" }).pipe(
          expectFailure({ _tag: "UploadError", reason: "Invalid" })
        )
      })))

    it.effect("release a cancelled reservation and accept the cancel again", () =>
      inStorage(Effect.gen(function*() {
        const { invoke, reserve } = yield* textCollection
        const { id } = yield* reserve()

        yield* invoke("objects.write", { id, abort: true })
        yield* invoke("objects.write", { id, abort: true })

        assert.containsSubset(yield* invoke("objects.read", { capacity: true }), { reserved: 0 })
      })))

    it.effect("refuse a write to another collection or with bytes that do not match", () =>
      inStorage(Effect.gen(function*() {
        const { invoke, reserve, body } = yield* textCollection
        const { id } = yield* reserve()

        yield* invoke("objects.write", { id, body: body.toString("base64") }, "draft").pipe(
          expectFailure({ _tag: "Missing" })
        )
        yield* invoke("objects.write", { id, body: "AAAA" }).pipe(expectFailure({ _tag: "Invalid" }))
      })))

    it.effect("publish the first version once for a repeated request", () =>
      inStorage(Effect.gen(function*() {
        const { invoke, reserve, body } = yield* textCollection
        const { id } = yield* reserve()
        yield* invoke("objects.write", { id, body: body.toString("base64") })
        const publish = invoke("objects.publish", { id, consent: false })

        const result = yield* publish

        assert.containsSubset(result, { version: 1 })
        assert.deepStrictEqual(yield* publish, result)
      })))
  })

  describe("reads", () => {
    it.effect("return a file whole or from an offset", () =>
      inStorage(Effect.gen(function*() {
        const { invoke, put, input } = yield* textCollection
        const { id } = yield* put()

        assert.deepStrictEqual(yield* invoke("objects.read", { id }), { body: "YWJj", sha256: input.sha256 })
        assert.deepStrictEqual(yield* invoke("objects.read", { id, offset: 1 }), {
          body: "YmM=",
          sha256: input.sha256,
          bytes: 3
        })
      })))

    it.effect("hide a file from another installation", () =>
      inStorage(Effect.gen(function*() {
        const { invoke, put, installation } = yield* textCollection
        const { id } = yield* put()

        yield* invoke("objects.read", { id }, "entry", { ...installation, id: randomUUID() }).pipe(
          expectFailure({ _tag: "Missing" })
        )
      })))

    it.effect("sign a download link that serves the file", () =>
      inStorage(Effect.gen(function*() {
        const { invoke, put, body } = yield* textCollection
        const { id } = yield* put()

        const link = yield* invoke("objects.read", { id, download: true }).pipe(
          Effect.flatMap(Schema.decodeUnknownEffect(Schema.Struct({ url: Schema.String })))
        )

        const fetched = Buffer.from(yield* Effect.flatMap(HttpClient.get(link.url), (response) => response.arrayBuffer))
        assert.deepStrictEqual(fetched, body)
      })))

    it.effect("refuse a download from another collection or for another owner", () =>
      inStorage(Effect.gen(function*() {
        const { db, actor, request, invoke, put, installation } = yield* textCollection
        const { id } = yield* put()

        yield* invoke("objects.read", { id, download: true }, "draft").pipe(expectFailure({ _tag: "Missing" }))
        yield* db.transaction((tx) =>
          storageOperation(installation, "storage.objects.read", "entry", { id, download: true }).pipe(
            asRequest({ ...request, tx, actor: { ...actor, id: OwnerId.make(randomUUID()) } })
          )
        ).pipe(expectFailure({ _tag: "Missing" }))
      })))
  })

  describe("listing", () => {
    // One published file, then `count` more rows on its blob, three to a millisecond so the pages split ties.
    const seeded = Effect.fnUntraced(function*(count: number) {
      const context = yield* installedContext
      const { db, invoke } = context
      const body = Buffer.from("abc")
      const input = { bytes: body.length, sha256: sha256Hex(body), name: "note.txt", mediaType: "text/plain" }
      const put = Effect.fnUntraced(function*() {
        const { id } = yield* invoke("objects.reserve", { ...input, key: randomUUID() }).pipe(
          Effect.flatMap(identified)
        )
        yield* invoke("objects.write", { id, body: body.toString("base64") })
        return (yield* invoke("objects.publish", { id, consent: false }).pipe(Effect.flatMap(identified))).id
      })

      const first = yield* put()
      const [row] = yield* db.select().from(objects).where(eq(objects.id, ObjectId.make(first)))
      const rows = Array.from({ length: count }, (_, index) => {
        const id = ObjectId.make(randomUUID())
        return { ...row, id, rootId: id, createdAt: row.createdAt + 1 + Math.floor(index / 3) }
      })
      if (rows.length) yield* db.insert(objects).values(rows)
      const list = (payload: Schema.Json) =>
        invoke("objects.list", payload).pipe(
          Effect.flatMap(Schema.decodeUnknownEffect(FilePage))
        )

      return { ...context, row, put, list, ids: [first, ...rows.map(({ id }) => id)] }
    })

    it.effect("pages 450 files as 200, 200 and 50 without repeats while a new upload lands", () =>
      inStorage(Effect.gen(function*() {
        const { put, list, ids } = yield* seeded(449)

        const first = yield* list({ limit: 200 })
        yield* TestClock.adjust("1 hour")
        const added = yield* put()
        const second = yield* list({ limit: 200, cursor: first.next })
        const third = yield* list({ limit: 200, cursor: second.next })

        const pages = [first, second, third]
        const listed = pages.flatMap((page) => page.items.map(({ id }) => id))
        assert.deepStrictEqual(pages.map((page) => page.items.length), [200, 200, 50])
        assert.isNull(third.next)
        assert.deepStrictEqual([...listed].sort(), [...ids].sort())
        assert.notInclude(listed, added)
        assert.strictEqual((yield* list({ limit: 1 })).items[0].id, added)
      })))

    it.effect("lists a file's preview only by its source and signs a link to it", () =>
      inStorage(Effect.gen(function*() {
        const { db, row, list, invoke } = yield* seeded(0)
        assert.isNull(yield* invoke("objects.read", { id: row.id, preview: true }))

        const id = ObjectId.make(randomUUID())
        yield* db.insert(objects).values({
          ...row,
          id,
          rootId: id,
          sourceId: row.id,
          variant: "auto-preview",
          collectionId: null
        })

        assert.deepStrictEqual((yield* list({ limit: 10 })).items.map((item) => item.id), [row.id])
        assert.containsSubset((yield* list({ limit: 10, source: row.id })).items, [
          { id, sourceId: row.id, variant: "auto-preview" }
        ])

        const link = yield* invoke("objects.read", { id: row.id, preview: true }).pipe(
          Effect.flatMap(Schema.decodeUnknownEffect(SignedDownload))
        )
        const fetched = Buffer.from(yield* Effect.flatMap(HttpClient.get(link.url), (response) => response.arrayBuffer))
        assert.strictEqual(fetched.toString(), "abc")
      })))

    it.effect("refuses a listing to an app without the read grant", () =>
      inStorage(Effect.gen(function*() {
        const { invoke } = yield* seedInstallation({ grants: ["storage.objects.reserve", "storage.objects.write"] })

        yield* invoke("objects.list", { limit: 10 }).pipe(expectFailure({ _tag: "Forbidden" }))
      })))

    it.effect("refuses a cursor it did not issue", () =>
      inStorage(Effect.gen(function*() {
        const { list } = yield* seeded(0)

        yield* list({ limit: 10, cursor: "1.x" }).pipe(expectFailure({ _tag: "Invalid", field: "cursor" }))
      })))
  })

  describe("quota", () => {
    // Two published versions fill the six-byte collection.
    const full = Effect.gen(function*() {
      const context = yield* textCollection
      const first = yield* context.put()
      yield* context.put(first.id)
      const availability = (operation: string) =>
        context.db.transaction((tx) =>
          storageAvailability(context.installation, "entry", operation).pipe(asRequest({ ...context.request, tx }))
        )

      return { ...context, first, availability }
    })

    it.effect("refuses a reservation past the collection limit", () =>
      inStorage(Effect.gen(function*() {
        const { reserve } = yield* full

        yield* reserve().pipe(expectFailure({ _tag: "UploadError", reason: "QuotaExceeded" }))
      })))

    it.effect("answers a quota failure on the installed protocol as a storage failure", () =>
      inStorage(Effect.gen(function*() {
        const { wire, input } = yield* full

        assert.deepStrictEqual(yield* wire("storage.objects.reserve", "entry", { ...input, key: randomUUID() }), {
          storageFailure: "QuotaExceeded"
        })
      })))

    it.effect("reports reads as available and reservations as over quota", () =>
      inStorage(Effect.gen(function*() {
        const { availability } = yield* full

        assert.strictEqual((yield* availability("storage.objects.read"))._tag, "Available")
        assert.strictEqual((yield* availability("storage.objects.reserve"))._tag, "QuotaExceeded")
      })))

    it.effect("reports the owner's use of the app's storage", () =>
      inStorage(Effect.gen(function*() {
        const { invoke, request, installation } = yield* full

        assert.containsSubset(yield* invoke("objects.read", { capacity: true }), { used: 6, reserved: 0 })
        const rows = yield* allAllocations(request)
        assert.containsSubset(rows.find((row) => row.app === installation.slug), {
          principals: [{ principal: "Owner", used: 6, reserved: 0 }]
        })
      })))
  })

  it.effect("keeps a deleted file's bytes as retained until the retention window passes", () =>
    inStorage(Effect.gen(function*() {
      const { invoke, put, request, installation } = yield* textCollection
      const { id } = yield* put()

      yield* invoke("objects.delete", { id })

      assert.containsSubset(yield* invoke("objects.read", { capacity: true }), { used: 0, reserved: 0, retained: 3 })
      const inventory = yield* allAllocations(request)
      assert.containsSubset(inventory.find((row) => row.id === installation.id), {
        id: installation.id,
        retained: 3,
        bytes: 0,
        objects: 0
      })
    })))

  it.effect("streams an upload and its reads through the SDK, failing an expired part and a body that does not match", () =>
    inStorage(Effect.gen(function*() {
      const { actor, installation, input, wire } = yield* textCollection
      const served = yield* Effect.context<Served>()
      const session: typeof InstalledSession.Service = {
        installation: installation.id,
        name: "Receipts",
        actor,
        revision: 1,
        csrf: "test",
        invoke: (operation, resource, payload) =>
          wire(operation, resource, payload).pipe(
            Effect.flatMap(Schema.decodeUnknownEffect(Schema.Json)),
            Effect.provide(served),
            Effect.orDie
          ),
        check: () => Effect.die("unexpected check")
      }
      const chunk = Buffer.alloc(5 * 1024 ** 2 + 1, 23)
      const proposal = { ...input, bytes: chunk.length, sha256: sha256Hex(chunk), key: randomUUID() }
      const stream = Stream.make(chunk.subarray(0, 12), chunk.subarray(12))

      yield* Effect.gen(function*() {
        yield* Storage.uploadStream("draft", proposal, stream).pipe(
          Effect.provideService(FetchHttpClient.Fetch, () => Promise.resolve(new Response(null, { status: 403 }))),
          expectFailure({ _tag: "StorageFailure", reason: "Expired" })
        )
        assert.strictEqual((yield* Storage.capacity("draft")).reserved, proposal.bytes)
        const result = yield* Storage.uploadStream("draft", proposal, stream)
        assert.strictEqual((yield* Storage.download("draft", result.id)).sha256, proposal.sha256)
        const read = yield* Stream.runCollect(Storage.readStream("draft", result.id))
        assert.isTrue(Buffer.concat(read).equals(chunk))
        const part = yield* Stream.runCollect(Storage.readStream("draft", result.id, { start: 5, end: 9 }))
        assert.isTrue(Buffer.concat(part).equals(chunk.subarray(5, 10)))
        yield* Storage.remove("draft", result.id)
        yield* Storage.uploadStream("draft", { ...proposal, key: randomUUID() }, Stream.succeed(Buffer.from("abc")))
          .pipe(
            expectFailure({ _tag: "StorageFailure", reason: "Integrity" })
          )
        assert.strictEqual((yield* Storage.capacity("draft")).reserved, 0)
      }).pipe(Effect.provideService(InstalledSession, session))
    })))

  it.effect("runs provider calls after the authorization commits and removes a write that lost to an abort", () =>
    inStorage(Effect.gen(function*() {
      const { db, invoke } = yield* installedContext
      const real = yield* StorageProvider
      const body = Buffer.from("isolated")
      const input = { bytes: body.length, sha256: sha256Hex(body), name: "note.txt", mediaType: "text/plain" }
      const reserve = () => invoke("objects.reserve", { ...input, key: randomUUID() }).pipe(Effect.flatMap(identified))

      const client = yield* PgClient.PgClient
      const probe = yield* db.transaction(() => outsideTransaction(client, "probe")).pipe(Effect.exit)
      assert.isTrue(Exit.hasDies(probe))

      const calls: Array<string> = []
      const checked = <A, E, R>(operation: string, effect: Effect.Effect<A, E, R>) =>
        outsideTransaction(client, operation).pipe(
          Effect.tap(() => Effect.sync(() => calls.push(operation))),
          Effect.andThen(effect)
        )
      const guarded = StorageProvider.of({
        ...real,
        put: (...input) => checked("put", real.put(...input)),
        copy: (...input) => checked("copy", real.copy(...input)),
        verify: (...input) => checked("verify", real.verify(...input)),
        read: (...input) => checked("read", real.read(...input))
      })

      yield* Effect.gen(function*() {
        const { id } = yield* reserve()
        assert.isTrue(yield* invoke("objects.write", { id, body: body.toString("base64") }))
        const published = yield* invoke("objects.publish", { id, consent: false }).pipe(Effect.flatMap(identified))

        assert.deepStrictEqual(yield* invoke("objects.read", { id: published.id }), {
          body: body.toString("base64"),
          sha256: input.sha256
        })
      }).pipe(Effect.provideService(StorageProvider, guarded))

      assert.deepStrictEqual(calls, ["put", "copy", "verify", "read"])

      // An abort that commits while the put runs leaves the late object behind unless the write removes it again.
      const raced = yield* reserve()
      const context = yield* Effect.context<Served>()
      const aborting = StorageProvider.of({
        ...real,
        put: (...input) =>
          invoke("objects.write", { id: raced.id, abort: true }).pipe(
            Effect.provide(context),
            Effect.orDie,
            Effect.andThen(real.put(...input))
          )
      })
      yield* invoke("objects.write", { id: raced.id, body: body.toString("base64") }).pipe(
        Effect.provideService(StorageProvider, aborting),
        expectFailure({ _tag: "UploadError", reason: "Conflict" })
      )

      const [staged] = yield* db.select().from(uploads).where(eq(uploads.id, raced.id))
      assert.strictEqual(staged.state, "aborted")
      assert.isUndefined(yield* head(staged.location, staged.key))
    })))

  it.effect("keeps a pooled connection free while eight installed puts wait on the provider", () =>
    inStorage(TestClock.withLive(Effect.gen(function*() {
      const { db, invoke } = yield* installedContext
      const real = yield* StorageProvider
      const body = Buffer.from("pooled")
      const input = { bytes: body.length, sha256: sha256Hex(body), name: "note.txt", mediaType: "text/plain" }
      const writers = 8

      const ids = yield* Effect.forEach(
        Array.from({ length: writers }),
        () => invoke("objects.reserve", { ...input, key: randomUUID() }).pipe(Effect.flatMap(identified))
      )

      const waiting = yield* Ref.make(0)
      const held = yield* Deferred.make<void>()
      const release = yield* Deferred.make<void>()
      const slow = StorageProvider.of({
        ...real,
        put: Effect.fnUntraced(function*(...input) {
          if ((yield* Ref.updateAndGet(waiting, (count) => count + 1)) === writers) {
            yield* Deferred.succeed(held, void 0)
          }
          yield* Deferred.await(release)
          return yield* real.put(...input)
        })
      })

      const writes = yield* Effect.forEach(
        ids,
        ({ id }) => invoke("objects.write", { id, body: body.toString("base64") }),
        { concurrency: writers }
      ).pipe(Effect.provideService(StorageProvider, slow), Effect.forkChild)
      yield* Deferred.await(held)

      // Every pooled connection would still be checked out if the puts ran inside their authorization transactions.
      yield* db.transaction((tx) => tx.select().from(revisions).limit(1)).pipe(Effect.timeout("500 millis"))

      yield* Deferred.succeed(release, void 0)
      assert.deepStrictEqual(yield* Fiber.join(writes), [true, true, true, true, true, true, true, true])
    }))))
})
