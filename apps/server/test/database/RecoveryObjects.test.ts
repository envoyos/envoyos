import { NodeHttpClient, NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { Database } from "@envoyos/database/Database"
import { preferences } from "@envoyos/notifications/Schema"
import * as Repository from "@envoyos/recovery/archive/Repository"
import { finish, migration } from "@envoyos/recovery/Backup"
import { observe, summary } from "@envoyos/recovery/Health"
import { checkpoint, inventory } from "@envoyos/recovery/objects/Checkpoint"
import { describeProducts, listProducts } from "@envoyos/recovery/objects/Products"
import { transfer } from "@envoyos/recovery/objects/Transfer"
import { points } from "@envoyos/recovery/Schema"
import { type ObjectId, OwnerId } from "@envoyos/sdk/Identifiers"
import type { Access } from "@envoyos/storage/Contract"
import { reconcile } from "@envoyos/storage/maintenance/Reconciliation"
import { mutate } from "@envoyos/storage/Objects"
import { ProviderError, StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { complete, sign, start } from "@envoyos/storage/uploads/Uploads"
import { expectFailure } from "@envoyos/testing/Failures"
import { eq, sql } from "drizzle-orm"
import { Clock, ConfigProvider, Deferred, Effect, Fiber, FileSystem, Layer, Schema } from "effect"
import { HttpBody, HttpClient } from "effect/http"
import { TestClock } from "effect/testing"
import { createHash, generateKeyPairSync, randomUUID } from "node:crypto"

import { Postgres } from "../setup/Postgres.ts"

layer(Postgres.storage, { timeout: "90 seconds" })("Recovery inventories", (it) => {
  it.effect("adopts the original signed point after PostgreSQL rolls back publication", () =>
    Effect.gen(function*() {
      const { backup, runtime } = yield* Postgres
      const fs = yield* FileSystem.FileSystem
      const root = yield* fs.makeTempDirectoryScoped()
      const { privateKey, publicKey } = generateKeyPairSync("ed25519")
      yield* fs.writeFileString(root + "/sign", privateKey.export({ type: "pkcs8", format: "pem" }).toString())
      yield* fs.writeFileString(root + "/verify", publicKey.export({ type: "spki", format: "pem" }).toString())
      const settings = ConfigProvider.layer(ConfigProvider.fromUnknown({
        RECOVERY_REPOSITORY: root,
        RECOVERY_SIGNING_FILE: root + "/sign",
        RECOVERY_PUBLIC_FILE: root + "/verify"
      }))
      yield* Effect.gen(function*() {
        const db = yield* Database
        const id = randomUUID()
        const started = yield* Clock.currentTimeMillis
        const targetTime = "2026-01-01T00:00:00.000000Z"
        const evidence = {
          targetTime,
          backupId: "20260101-000000F",
          timeline: 1,
          lsn: "0/2",
          wal: "000000010000000000000001"
        }
        const input = {
          id,
          started,
          environment: "test",
          revision: "test",
          image: "test@sha256:" + "0".repeat(64),
          keyId: "test",
          migration: yield* migration,
          bundle: "1".repeat(64),
          objects: { targetTime, lsn: "0/1", digest: "2".repeat(64), count: 1, bytes: 123 }
        }
        yield* db.insert(points).values({ id, started, state: "Pending" })
        yield* Repository.publish(id, "pending", yield* Repository.seal(input))
        yield* db.execute(sql`CREATE FUNCTION recovery.abort_publication() RETURNS trigger LANGUAGE plpgsql AS $$
          BEGIN RAISE EXCEPTION 'Interrupted commit'; END $$`)
        yield* db.execute(sql`CREATE CONSTRAINT TRIGGER interrupted AFTER UPDATE ON recovery.points
          DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION recovery.abort_publication()`)

        // Hold the publication open. The point stays free to lock, and the pool of one connection stays free to use.
        const linking = yield* Deferred.make<void>()
        const release = yield* Deferred.make<void>()
        const held = FileSystem.FileSystem.of({
          ...fs,
          link: (from, to) =>
            Deferred.succeed(linking, undefined).pipe(
              Effect.andThen(Deferred.await(release)),
              Effect.andThen(fs.link(from, to))
            )
        })
        const finishing = yield* finish(id, evidence).pipe(
          Effect.provideService(FileSystem.FileSystem, held),
          Effect.forkChild
        )

        yield* Deferred.await(linking)

        const locked = yield* db.transaction((tx) =>
          tx.select({ state: points.state }).from(points).where(eq(points.id, id)).for("update", { noWait: true })
        ).pipe(Effect.timeout("2 seconds"), TestClock.withLive)

        assert.deepStrictEqual(locked, [{ state: "Pending" }])

        yield* Deferred.succeed(release, undefined)
        yield* Fiber.join(finishing).pipe(expectFailure({ _tag: "EffectDrizzleQueryError" }))
        yield* db.execute(sql`DROP TRIGGER interrupted ON recovery.points`)
        yield* db.execute(sql`DROP FUNCTION recovery.abort_publication()`)
        assert.strictEqual((yield* db.select().from(points).where(eq(points.id, id)))[0].state, "Pending")
        const published = yield* Repository.read(id)
        yield* finish(id, { ...evidence, lsn: "0/3" }).pipe(
          expectFailure({ _tag: "RecoveryError", reason: "Conflict" })
        )
        yield* fs.remove(root + "/sign")
        assert.deepStrictEqual(yield* finish(id, evidence), published)
        assert.deepStrictEqual(yield* finish(id, evidence), published)
        assert.strictEqual((yield* db.select().from(points).where(eq(points.id, id)))[0].state, "Verified")
        yield* observe({
          kind: "drill",
          point: id,
          healthy: true,
          at: started,
          duration: 1500,
          databaseLoss: 1200,
          objectLoss: 1200
        })
        const report = yield* summary
        assert.strictEqual(report.backup_target_ms, Date.parse(targetTime))
        assert.strictEqual(report.backup_drill_latest_point, 1)
        assert.strictEqual(report.backup_drill_healthy, 1)
        assert.strictEqual(report.backup_drill_duration_ms, 1500)
        yield* fs.writeFileString(root + "/" + id + ".json", "{}")
        yield* finish(id, evidence).pipe(expectFailure({ _tag: "RecoveryError", reason: "Signature" }))
      }).pipe(Effect.provide(Layer.fresh(backup)), Effect.provide([settings, runtime]))
    }).pipe(Effect.provide(NodeServices.layer)))

  it.effect(
    "protects bytes through deletion and resumes a verified multipart copy after interruption",
    () =>
      Effect.gen(function*() {
        const { runtime, backup } = yield* Postgres

        yield* Effect.gen(function*() {
          const db = yield* Database
          const provider = yield* StorageProvider
          const client = yield* HttpClient.HttpClient
          const owner = OwnerId.make(randomUUID())
          const access: Access = { app: "alpha", owner, principal: owner, check: () => Effect.void }
          const rule = { channels: [], timezone: "UTC", urgentBypass: false }

          yield* db.insert(preferences).values({ owner, app: "alpha", category: "*", rule })

          const upload = Effect.fnUntraced(function*(bytes: Uint8Array, previousId?: ObjectId) {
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

          yield* interrupted.pipe(expectFailure({ _tag: "ProviderError", reason: "Denied" }))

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

          const error = yield* transfer(saved, "archive", "verify").pipe(
            expectFailure({ _tag: "InventoryError", reason: "Missing" })
          )

          assert.deepStrictEqual(error.ids, [original.id])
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
          STORAGE_PROVIDER: "local",
          BACKUP_PROVIDER: "filesystem",
          BACKUP_DIRECTORY: directory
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
          yield* transfer(snapshot, "recovery", "restore").pipe(
            expectFailure({ _tag: "InventoryError", reason: "Integrity" })
          )

          assert.strictEqual((yield* tide.head(key)).bytes, 1)
        }).pipe(Effect.provide(storage))
      }).pipe(Effect.provide(NodeServices.layer)),
    30000
  )
})
