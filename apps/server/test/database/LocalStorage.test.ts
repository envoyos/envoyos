import { NodeHttpClient, NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { Database } from "@envoyos/database/Database"
import { OwnerId } from "@envoyos/sdk/Identifiers"
import { download } from "@envoyos/storage/Downloads"
import { moveBatch, placementStatus, releaseStorage, requestPlacement } from "@envoyos/storage/maintenance/Placement"
import { moves } from "@envoyos/storage/maintenance/Schema"
import { verifyFiles } from "@envoyos/storage/maintenance/Verification"
import { ProviderError, StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { blobs } from "@envoyos/storage/uploads/Schema"
import { complete, sign, start, status } from "@envoyos/storage/uploads/Uploads"
import { expectFailure } from "@envoyos/testing/Failures"
import { Clock, ConfigProvider, Effect, FileSystem, Layer, PlatformError } from "effect"
import { HttpBody, HttpClient, HttpRouter } from "effect/http"
import { randomUUID } from "node:crypto"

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
        const ranges = yield* download(actor, upload.objectId, "download", "bytes=0-1,4-5")
        assert.strictEqual(ranges.status, 200)
        assert.strictEqual(ranges.headers["content-length"], String(body.length))
        assert.strictEqual(ranges.headers["x-content-type-options"], "nosniff")
        assert.strictEqual((yield* download(actor, upload.objectId, "download", "bytes=0-1")).status, 206)
        const [row] = yield* db.select().from(blobs)
        assert.strictEqual(row.location, "local")
        const url = yield* provider.signRead("local", row.key, "download.bin")
        const response = yield* Effect.promise(() => api.handler(new Request(url), context))
        assert.strictEqual(sha256Hex(new Uint8Array(yield* Effect.promise(() => response.arrayBuffer()))), row.sha256)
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
            verify: () => Effect.fail(new ProviderError({ reason: "Unavailable" }))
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
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))
})
