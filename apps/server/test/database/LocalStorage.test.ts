import { NodeHttpClient, NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { Database } from "@envoyos/database/Database"
import { OwnerId } from "@envoyos/sdk/Identifiers"
import { download } from "@envoyos/storage/Downloads"
import { moveBatch, placementStatus, releaseStorage, requestPlacement } from "@envoyos/storage/maintenance/Placement"
import { moves, pins } from "@envoyos/storage/maintenance/Schema"
import { verifyFiles } from "@envoyos/storage/maintenance/Verification"
import { mutate } from "@envoyos/storage/Objects"
import { ProviderError, StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { blobs, objects } from "@envoyos/storage/uploads/Schema"
import { complete, sign, start, status } from "@envoyos/storage/uploads/Uploads"
import { expectFailure } from "@envoyos/testing/Failures"
import { eq } from "drizzle-orm"
import { Clock, ConfigProvider, Effect, FileSystem, Layer, PlatformError } from "effect"
import { FetchHttpClient, HttpBody, HttpClient, HttpRouter } from "effect/http"
import { randomUUID } from "node:crypto"

import { sweep } from "../../src/modules/retention/Retention.ts"
import { targets } from "../../src/modules/retention/Targets.ts"
import { localTransfers } from "../../src/modules/storage/LocalTransfers.ts"
import { Postgres } from "../setup/Postgres.ts"

layer(Postgres.storage, { timeout: "90 seconds" })("File placement", (it) => {
  it.effect("resumes disk uploads and retries a verified switch without losing rollback protection", () =>
    Effect.gen(function*() {
      const { connection } = yield* Postgres
      const fs = yield* FileSystem.FileSystem
      const directory = yield* fs.makeTempDirectoryScoped()
      const config = ConfigProvider.layer(
        ConfigProvider.fromUnknown({ ...connection, STORAGE_DIRECTORY: directory, DOMAIN: "workspace.example" })
      )
      const services = Layer.merge(Database.layer, StorageProvider.layer).pipe(Layer.provide(config))
      yield* Effect.gen(function*() {
        const db = yield* Database
        const provider = yield* StorageProvider
        const api = HttpRouter.toWebHandler(localTransfers, { disableLogger: true })
        const context = yield* Effect.context<StorageProvider>()
        yield* Effect.addFinalizer(() => Effect.promise(() => api.dispose()))
        const actor = {
          app: "alpha",
          owner: OwnerId.make(randomUUID()),
          principal: randomUUID(),
          check: () => Effect.void
        }
        const body = Buffer.alloc(5 * 1024 ** 2 + 4, 61)
        const upload = yield* start(actor, {
          name: "photo.bin",
          key: randomUUID(),
          bytes: body.length,
          sha256: sha256Hex(body),
          mediaType: "application/octet-stream"
        })
        const put = (url: string, bytes: Buffer<ArrayBuffer>) =>
          Effect.promise(() =>
            api.handler(
              new Request(url, { method: "PUT", headers: { "content-length": String(bytes.length) }, body: bytes }),
              context
            )
          )
        const first = yield* sign(actor, upload.id, 1)
        assert.strictEqual(new URL(first.url).origin, "https://api.workspace.example")
        assert.strictEqual((yield* put(first.url, body)).status, 403)
        assert.strictEqual((yield* put(first.url + "xxx", body.subarray(0, upload.partSize))).status, 403)
        assert.strictEqual((yield* put(first.url, body.subarray(0, upload.partSize))).status, 200)
        assert.deepStrictEqual((yield* status(actor, upload.id)).received, [1])
        const second = yield* sign(actor, upload.id, 2)
        assert.strictEqual((yield* put(second.url, body.subarray(upload.partSize))).status, 200)
        yield* complete(actor, upload.id)
        const ranges = yield* download(actor, upload.objectId, "download", { range: "bytes=0-1,4-5" })
        assert.strictEqual(ranges.status, 200)
        assert.strictEqual(ranges.headers["content-length"], String(body.length))
        assert.strictEqual(ranges.headers["x-content-type-options"], "nosniff")
        const part = yield* download(actor, upload.objectId, "download", { range: "bytes=0-1" })
        assert.strictEqual(part.status, 206)
        const resumed = (ifRange: string) =>
          download(actor, upload.objectId, "download", { range: "bytes=0-1", ifRange }).pipe(
            Effect.map((response) => response.status)
          )
        assert.strictEqual(yield* resumed(part.headers.etag!), 206)
        assert.strictEqual(yield* resumed("\"other\""), 200)
        const [row] = yield* db.select().from(blobs)
        assert.strictEqual(row.location, "local")
        const url = yield* provider.signRead("local", row.key, "download.bin")
        const response = yield* Effect.promise(() => api.handler(new Request(url), context))
        assert.strictEqual(sha256Hex(new Uint8Array(yield* Effect.promise(() => response.arrayBuffer()))), row.sha256)
        assert.strictEqual(response.headers.get("cache-control"), "private, no-store")
        const ranged = yield* Effect.promise(() =>
          api.handler(new Request(url, { headers: { range: "bytes=1-2" } }), context)
        )
        assert.strictEqual(ranged.status, 206)
        assert.strictEqual(ranged.headers.get("content-range"), "bytes 1-2/" + body.length)
        assert.deepStrictEqual(Buffer.from(yield* Effect.promise(() => ranged.arrayBuffer())), body.subarray(1, 3))
        const suffix = yield* Effect.promise(() =>
          api.handler(new Request(url, { headers: { range: "bytes=-2" } }), context)
        )
        assert.strictEqual(suffix.status, 206)
        assert.deepStrictEqual(Buffer.from(yield* Effect.promise(() => suffix.arrayBuffer())), body.subarray(-2))
        const native = provider.product("notes")
        yield* native.put("entries/one.txt", Buffer.from("one"), "text/plain")
        assert.deepStrictEqual(yield* native.head("entries/one.txt"), { bytes: 3, contentType: "text/plain" })
        assert.strictEqual((yield* native.list("entries/"))[0].key, "entries/one.txt")
        yield* native.get("../escape").pipe(expectFailure({ _tag: "ProviderError", reason: "Invalid" }))
        const now = yield* Clock.currentTimeMillis
        const report = db.transaction((tx) => placementStatus(tx, now))
        const move = (target: "local" | "primary") =>
          Effect.flatMap(
            report,
            (summary) => db.transaction((tx) => requestPlacement(tx, summary.revision, target, now))
          )
        yield* move("primary")
        yield* moveBatch.pipe(
          Effect.provideService(StorageProvider, {
            ...provider,
            copy: (...input) =>
              provider.copy(...input).pipe(Effect.andThen(new ProviderError({ reason: "Unavailable" })))
          })
        )
        assert.strictEqual((yield* report).state, "failed")
        assert.strictEqual((yield* report).files[0].location, "local")
        const guard = db.transaction((tx) => releaseStorage(tx, now))
        yield* guard.pipe(expectFailure({ _tag: "StorageMigrationError", reason: "Conflict" }))
        yield* move("primary")
        yield* moveBatch
        assert.strictEqual((yield* report).files[0].location, "primary")
        assert.strictEqual(yield* db.$count(moves), 1)
        assert.lengthOf((yield* provider.list("primary", "alpha/objects/")).items, 1)
        yield* verifyFiles()
        const secondFile = Buffer.from("uploaded to bucket")
        const remote = yield* start(actor, {
          name: "remote.txt",
          key: randomUUID(),
          bytes: secondFile.length,
          mediaType: "text/plain",
          sha256: sha256Hex(secondFile)
        })
        const write = yield* sign(actor, remote.id, 1)
        assert.strictEqual(
          (yield* HttpClient.put(write.url, { body: HttpBody.uint8Array(secondFile) }).pipe(
            Effect.provide(NodeHttpClient.layerNodeHttp)
          )).status,
          200
        )
        yield* complete(actor, remote.id)
        yield* move("local")
        const full = Layer.fresh(StorageProvider.layer).pipe(
          Layer.provide(config),
          Layer.provide(Layer.succeed(FileSystem.FileSystem, {
            ...fs,
            makeTempDirectoryScoped: () =>
              Effect.fail(
                PlatformError.systemError({
                  _tag: "Unknown",
                  module: "FileSystem",
                  method: "mkdtemp",
                  description: "ENOSPC"
                })
              )
          }))
        )
        yield* moveBatch.pipe(Effect.provide(full))
        assert.strictEqual((yield* report).state, "failed")
        yield* verifyFiles()
        yield* guard.pipe(expectFailure({ _tag: "StorageMigrationError", reason: "Conflict" }))
        yield* move("local")
        yield* moveBatch
        const disk = yield* report
        assert.strictEqual(disk.files[0].location, "local")
        assert.strictEqual(disk.retained, 2)
        assert.strictEqual(disk.files[0].files, 2)
        yield* verifyFiles()
        yield* guard.pipe(expectFailure({ _tag: "StorageMigrationError", reason: "Conflict" }))
        yield* db.transaction((tx) => releaseStorage(tx, now, disk.revision))
        yield* guard
        yield* move("primary").pipe(expectFailure({ _tag: "StorageMigrationError", reason: "Conflict" }))
      }).pipe(Effect.provide(services))
    }).pipe(Effect.scoped, Effect.provide([NodeServices.layer, FetchHttpClient.layer])))
})

const day = 86_400_000

// Publishes a small file, deletes it and returns its object and blob rows.
const deletedFile = Effect.gen(function*() {
  const db = yield* Database
  const actor = { app: "reclaim", owner: OwnerId.make(randomUUID()), principal: randomUUID(), check: () => Effect.void }
  const bytes = new Uint8Array([1, 2, 3])
  const upload = yield* start(actor, {
    name: "note.txt",
    key: randomUUID(),
    bytes: bytes.length,
    sha256: sha256Hex(bytes),
    mediaType: "text/plain"
  })

  const { url } = yield* sign(actor, upload.id, 1)
  const response = yield* HttpClient.put(url, { body: HttpBody.uint8Array(bytes) }).pipe(
    Effect.provide(NodeHttpClient.layerNodeHttp)
  )
  assert.strictEqual(response.status, 200)
  yield* complete(actor, upload.id)
  yield* mutate(actor, upload.objectId, "delete")

  const [row] = yield* db.select({ object: objects, blob: blobs }).from(objects)
    .innerJoin(blobs, eq(blobs.id, objects.blobId)).where(eq(objects.id, upload.objectId))
  return row
})

// Runs the scheduled retention pass `days` after the test clock's now, with the default 7-day `files` window.
// Storage targets must not fail.
const retentionAfter = Effect.fnUntraced(function*(days: number) {
  const clock = yield* Clock.Clock
  const time = (yield* Clock.currentTimeMillis) + days * day
  const outcomes = yield* sweep(targets).pipe(Effect.provideService(Clock.Clock, {
    ...clock,
    currentTimeMillis: Effect.succeed(time),
    currentTimeMillisUnsafe: () => time
  }))

  assert.deepStrictEqual(
    outcomes.filter((outcome) => outcome.target.startsWith("storage.") && outcome.failure !== null),
    []
  )
})

layer(Postgres.storage, { timeout: "90 seconds" })("File reclaim", (it) => {
  it.effect("keeps a deleted file during an active checkpoint", () =>
    Effect.gen(function*() {
      const { runtime, backup } = yield* Postgres
      const pin = randomUUID()
      const addPin = Effect.flatMap(
        Database,
        (db) => db.insert(pins).values({ id: pin, expiresAt: Date.UTC(2100, 0, 1) })
      )
      const removePin = Effect.flatMap(Database, (db) => db.delete(pins).where(eq(pins.id, pin)))

      yield* Effect.gen(function*() {
        const db = yield* Database
        const provider = yield* StorageProvider
        const { blob } = yield* deletedFile

        yield* addPin.pipe(Effect.provide(Layer.fresh(backup)))
        yield* retentionAfter(8).pipe(
          Effect.ensuring(Effect.orDie(removePin.pipe(Effect.provide(Layer.fresh(backup)))))
        )

        assert.strictEqual((yield* provider.head(blob.location, blob.key)).size, 3)
        const [row] = yield* db.select().from(blobs).where(eq(blobs.id, blob.id))
        assert.isNull(row.reclaimedAt)
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("frees a deleted file's space after the grace", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database
        const provider = yield* StorageProvider
        const { blob } = yield* deletedFile

        yield* retentionAfter(6)
        assert.strictEqual((yield* provider.head(blob.location, blob.key)).size, 3)

        yield* retentionAfter(8)
        yield* provider.head(blob.location, blob.key).pipe(expectFailure({ _tag: "ProviderError", reason: "Missing" }))
        const [row] = yield* db.select().from(blobs).where(eq(blobs.id, blob.id))
        assert.isNotNull(row.reclaimedAt)
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("purges reclaimed rows from the catalogue", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database
        const { object } = yield* deletedFile
        const listed = db.select({ id: objects.id }).from(objects).where(eq(objects.id, object.id)).pipe(
          Effect.map((rows) => rows.length > 0)
        )

        yield* retentionAfter(8)
        assert.isTrue(yield* listed)

        // Reclaimed at day 8, so the row outlives its bytes by the 7-day window plus 7 days.
        yield* retentionAfter(23)
        assert.isFalse(yield* listed)
      }).pipe(Effect.provide(runtime))
    }))
})
