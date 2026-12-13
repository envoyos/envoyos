import { NodeHttpClient, NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { Database } from "@envoyos/database/Database"
import { preferences } from "@envoyos/notifications/Schema"
import { checkpoint, inventory } from "@envoyos/recovery/objects/Checkpoint"
import { describeProducts, listProducts } from "@envoyos/recovery/objects/Products"
import { transfer } from "@envoyos/recovery/objects/Transfer"
import type { Access } from "@envoyos/storage/Contract"
import { reconcile } from "@envoyos/storage/maintenance/Reconciliation"
import { mutate } from "@envoyos/storage/Objects"
import { ProviderError, StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { complete, sign, start } from "@envoyos/storage/uploads/Uploads"
import { Clock, ConfigProvider, Effect, FileSystem, Layer, Schema } from "effect"
import { HttpBody, HttpClient } from "effect/http"
import { createHash, randomUUID } from "node:crypto"

import { Postgres } from "../setup/Postgres.ts"

layer(Postgres.storage, { timeout: "90 seconds" })("Recovery inventories", (it) => {
  it.effect(
    "protects bytes through deletion and resumes a verified multipart copy after interruption",
    () =>
      Effect.gen(function*() {
        const { runtime, backup } = yield* Postgres

        yield* Effect.gen(function*() {
          const db = yield* Database
          const provider = yield* StorageProvider
          const client = yield* HttpClient.HttpClient
          const owner = randomUUID()
          const access: Access = { app: "alpha", owner, principal: owner, check: () => Effect.void }
          const rule = { channels: [], timezone: "UTC", urgentBypass: false }

          yield* db.insert(preferences).values({ owner, app: "alpha", category: "*", rule })

          const upload = Effect.fnUntraced(function*(bytes: Uint8Array, previousId?: string) {
            const { id, partSize } = yield* start(access, {
              key: randomUUID(),
              name: "archive.bin",
              mediaType: "application/octet-stream",
              sha256: createHash("sha256").update(bytes).digest("hex"),
              bytes: bytes.length,
              ...(previousId ? { previousId } : {})
            })

            for (let i = 0; i * partSize < bytes.length; i++) {
              const part = bytes.subarray(i * partSize, (i + 1) * partSize)
              const { url } = yield* sign(access, id, i + 1)

              assert.strictEqual((yield* client.put(url, { body: HttpBody.uint8Array(part) })).status, 200)
            }

            return yield* complete(access, id)
          })

          const bytes = new Uint8Array(5 * 1024 ** 2 + 5)
          bytes[bytes.length - 1] = 43

          const original = yield* upload(bytes)
          const digest = createHash("sha256").update(bytes).digest("hex")
          const clock = yield* Clock.Clock
          const future = Date.now() + 3 * 86400000
          const sweep = reconcile("alpha", true).pipe(
            Effect.provideService(Clock.Clock, {
              ...clock,
              currentTimeMillis: Effect.succeed(future),
              currentTimeMillisUnsafe: () => future
            })
          )

          assert.isFalse(provider.isolatedBucket("archive"))

          const interrupted = checkpoint((snapshot) => transfer(snapshot, "archive", "copy")).pipe(
            Effect.provide(Layer.fresh(backup)),
            Effect.provideService(StorageProvider, {
              ...provider,
              verify: () => Effect.fail(new ProviderError({ reason: "Denied" }))
            })
          )

          const failure = yield* Effect.flip(interrupted)

          assert.strictEqual(failure._tag, "ProviderError")

          const saved = yield* checkpoint(Effect.fnUntraced(function*(snapshot) {
            assert.isTrue(Schema.is(inventory)(snapshot))
            assert.deepStrictEqual(snapshot.records.notificationRules[0].rule, rule)
            assert.deepStrictEqual(snapshot.files[0].path, ["alpha", "archive.bin"])

            yield* upload(new Uint8Array([4]), original.id).pipe(Effect.provideService(Database, db))
            yield* mutate(access, original.id, "delete").pipe(Effect.provideService(Database, db))

            assert.strictEqual((yield* sweep.pipe(Effect.provideService(Database, db))).removed, 0)

            const resumed = yield* transfer(snapshot, "archive", "copy").pipe(
              Effect.provideService(StorageProvider, {
                ...provider,
                copy: () => Effect.die("A completed transfer must not be uploaded twice")
              })
            )

            assert.deepStrictEqual(resumed, { count: 1, bytes: bytes.length })

            return snapshot
          })).pipe(Effect.provide(Layer.fresh(backup)))

          assert.strictEqual((yield* sweep).removed, 1)

          const file = saved.files[0]

          yield* transfer(saved, "archive", "restore")

          assert.strictEqual((yield* provider.verify(file.location, file.key)).sha256, digest)

          const current = yield* checkpoint(Effect.succeed).pipe(Effect.provide(Layer.fresh(backup)))

          assert.isNumber(current.files.find((entry) => entry.id === original.id)?.deletedAt)

          const key = "content/" + file.blobId + "/" + file.sha256

          yield* provider.remove("archive", key)

          const error = yield* Effect.flip(transfer(saved, "archive", "verify"))

          assert.strictEqual(error._tag, "InventoryError")
          if (error._tag === "InventoryError") assert.deepStrictEqual(error.ids, [original.id])
        }).pipe(Effect.provide([runtime, NodeHttpClient.layerNodeHttp]))
      }),
    30000
  )

  it.effect(
    "restores Tide media from an independent filesystem archive and rejects conflicting replacement bytes",
    () =>
      Effect.gen(function*() {
        const { backup, connection } = yield* Postgres
        const fs = yield* FileSystem.FileSystem
        const directory = yield* fs.makeTempDirectoryScoped()
        const settings = ConfigProvider.fromUnknown({
          ...connection,
          ENVOYOS_STORAGE_PROVIDER: "local",
          ENVOYOS_BACKUP_PROVIDER: "filesystem",
          ENVOYOS_BACKUP_DIRECTORY: directory
        })
        const storage = StorageProvider.layer.pipe(Layer.provide(ConfigProvider.layer(settings)))

        yield* Effect.gen(function*() {
          const provider = yield* StorageProvider
          const tide = provider.product("tide")
          const key = "users/" + randomUUID() + "/media.png"
          const bytes = new Uint8Array(8 * 1024 ** 2 + 1)
          bytes[bytes.length - 1] = 77

          yield* tide.put(key, bytes, "image/png")

          const products = yield* describeProducts(yield* listProducts())
          const snapshot = yield* checkpoint((value) => Effect.succeed({ ...value, products })).pipe(
            Effect.provide(Layer.fresh(backup))
          )

          assert.isTrue(provider.isolatedBucket("recovery"))
          assert.isTrue(Schema.is(inventory)(snapshot))
          assert.strictEqual(products[0].key, key)

          const saved = yield* transfer(snapshot, "recovery", "copy")

          yield* tide.remove(key)
          assert.deepStrictEqual(yield* transfer(snapshot, "recovery", "verify"), saved)
          assert.deepStrictEqual(yield* transfer(snapshot, "recovery", "restore"), saved)
          assert.deepStrictEqual(yield* tide.head(key), { bytes: bytes.length, contentType: "image/png" })
          assert.strictEqual((yield* tide.get(key)).body[bytes.length - 1], 77)

          yield* tide.put(key, new Uint8Array([0]), "image/png")
          const conflict = yield* Effect.flip(transfer(snapshot, "recovery", "restore"))

          assert.strictEqual(conflict.reason, "Integrity")
          assert.strictEqual((yield* tide.head(key)).bytes, 1)
        }).pipe(Effect.provide(storage))
      }).pipe(Effect.provide(NodeServices.layer)),
    30000
  )
})
