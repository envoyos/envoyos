import { NodeHttpClient, NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { Database } from "@envoyos/database/Database"
import { preferences } from "@envoyos/notifications/Schema"
import * as Repository from "@envoyos/recovery/archive/Repository"
import { finish, migration } from "@envoyos/recovery/Backup"
import { observe, summary } from "@envoyos/recovery/Health"
import { checkpoint, inventory, snapshot as boundary } from "@envoyos/recovery/objects/Checkpoint"
import * as Inventory from "@envoyos/recovery/objects/Inventory"
import { describeProducts, listProducts } from "@envoyos/recovery/objects/Products"
import { SampleBudget } from "@envoyos/recovery/objects/Sample"
import { copyToArchive, transfer } from "@envoyos/recovery/objects/Transfer"
import { points } from "@envoyos/recovery/Schema"
import { ObjectId, OwnerId } from "@envoyos/sdk/Identifiers"
import type { Access } from "@envoyos/storage/Contract"
import { reclaimBlobs } from "@envoyos/storage/maintenance/Reclaim"
import { mutate } from "@envoyos/storage/Objects"
import { ProviderError, StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { blobs as storageBlobs, objects } from "@envoyos/storage/uploads/Schema"
import { complete, sign, start } from "@envoyos/storage/uploads/Uploads"
import { expectFailure } from "@envoyos/testing/Failures"
import { eq, sql } from "drizzle-orm"
import { Clock, ConfigProvider, Context, Deferred, Effect, Fiber, FileSystem, Layer, Schema, Stream } from "effect"
import { HttpBody, HttpClient } from "effect/http"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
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
          const sweep = reclaimBlobs(future, 500).pipe(
            Effect.provideService(Clock.Clock, {
              ...clock,
              currentTimeMillis: Effect.succeed(future),
              currentTimeMillisUnsafe: () => future
            })
          )

          assert.isFalse(provider.isolatedBucket("archive"))

          // The copy lands, then the run stops before the ledger records it.
          const interrupted = checkpoint((snapshot) => copyToArchive(snapshot, "archive")).pipe(
            Effect.provide(Layer.fresh(backup)),
            Effect.provideService(StorageProvider, {
              ...provider,
              copy: (...input) => provider.copy(...input).pipe(Effect.andThen(new ProviderError({ reason: "Denied" })))
            })
          )

          yield* interrupted.pipe(expectFailure({ _tag: "ProviderError", reason: "Denied" }))

          const saved = yield* checkpoint(Effect.fnUntraced(function*(snapshot) {
            assert.isTrue(Schema.is(boundary)(snapshot))
            assert.deepStrictEqual(snapshot.records.notificationRules[0].rule, rule)
            assert.deepStrictEqual(snapshot.files[0].path, ["alpha", "archive.bin"])

            yield* upload(new Uint8Array([4]), original.id).pipe(Effect.provideService(Database, db))
            yield* mutate(access, original.id, "delete").pipe(Effect.provideService(Database, db))

            assert.strictEqual(yield* sweep.pipe(Effect.provideService(Database, db)), 0)

            const resumed = yield* copyToArchive(snapshot, "archive").pipe(
              Effect.provideService(StorageProvider, {
                ...provider,
                copy: () => Effect.die("A completed transfer must not be uploaded twice")
              })
            )

            assert.deepStrictEqual(resumed, { count: 1, bytes: bytes.length })

            return snapshot
          })).pipe(Effect.provide(Layer.fresh(backup)))

          assert.strictEqual(yield* sweep, 1)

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
          assert.isTrue(Schema.is(boundary)(snapshot))
          assert.strictEqual(products[0].key, key)

          const saved = yield* copyToArchive(snapshot, "recovery")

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
        }).pipe(Effect.provide([storage, Layer.fresh(backup)]))
      }).pipe(Effect.provide(NodeServices.layer)),
    30000
  )
})

// The ledger and the archive must agree, so every capture in this block writes to one archive directory.
class ArchiveDirectory extends Context.Service<ArchiveDirectory, string>()("test/ArchiveDirectory") {
  static readonly layer = Layer.effect(
    ArchiveDirectory,
    Effect.gen(function*() {
      return yield* (yield* FileSystem.FileSystem).makeTempDirectoryScoped()
    })
  ).pipe(Layer.provide(NodeServices.layer))
}

// No `age` binary in tests: the inventory is stored as plaintext.
const plaintextInventories = Layer.effect(
  ChildProcessSpawner.ChildProcessSpawner,
  Effect.gen(function*() {
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner

    return ChildProcessSpawner.make((command) =>
      spawner.spawn(
        command._tag === "StandardCommand" && command.command === "age"
          ? ChildProcess.make("cat", [], command.options)
          : command
      )
    )
  })
).pipe(Layer.provideMerge(NodeServices.layer))

// Object bytes read per location, observed at the provider. Inventory documents are not object bytes.
const counted = (provider: StorageProvider["Service"], reads: Map<string, number>) => {
  const add = (id: string, key: string, bytes: number) => {
    if (!key.startsWith("inventor")) reads.set(id, (reads.get(id) ?? 0) + bytes)
  }

  return StorageProvider.of({
    ...provider,
    read: (id, key, range) =>
      provider.read(id, key, range).pipe(
        Effect.map(Stream.tap((bytes) => Effect.sync(() => add(id, key, bytes.byteLength))))
      ),
    verify: ((id: string, key: string) =>
      provider.verify(id, key).pipe(
        Effect.tap(({ size }) => Effect.sync(() => add(id, key, size)))
      )) as StorageProvider["Service"]["verify"],
    copy: (from, key, ...rest) =>
      provider.copy(from, key, ...rest).pipe(
        Effect.tap((copied) => Effect.sync(() => add(from, key, copied?.size ?? 0)))
      )
  })
}

layer(Layer.merge(Postgres.storage, ArchiveDirectory.layer), { timeout: "180 seconds" })(
  "Recovery archive ledger",
  (it) => {
    const archiveSetup = Effect.gen(function*() {
      const { backup, connection } = yield* Postgres
      const directory = yield* ArchiveDirectory
      const settings = ConfigProvider.layer(ConfigProvider.fromUnknown({
        ...connection,
        BACKUP_PROVIDER: "filesystem",
        BACKUP_DIRECTORY: directory,
        RECOVERY_RECIPIENT: "age1test",
        RECOVERY_IDENTITY_FILE: "/dev/null"
      }))

      return Layer.merge(StorageProvider.layer, Layer.fresh(backup)).pipe(
        Layer.provideMerge(plaintextInventories),
        Layer.provideMerge(settings)
      )
    })

    const withArchive = <A, E, R>(body: Effect.Effect<A, E, R>) =>
      Effect.flatMap(archiveSetup, (environment) => body.pipe(Effect.provide(environment)))

    // Files with the given contents, each in its own blob.
    const seed = Effect.fnUntraced(
      function*(contents: ReadonlyArray<{ readonly name: string; readonly body: Uint8Array }>) {
        const db = yield* Database
        const provider = yield* StorageProvider
        const owner = OwnerId.make(randomUUID())

        for (const [index, file] of contents.entries()) {
          const blob = randomUUID()
          const id = ObjectId.make(randomUUID())
          const key = "alpha/objects/" + blob
          const sha256 = createHash("sha256").update(file.body).digest("hex")
          const bytes = file.body.byteLength

          yield* provider.put(provider.primary, key, file.body)
          yield* db.insert(storageBlobs).values({
            id: blob,
            app: "alpha",
            owner,
            bytes,
            sha256,
            location: provider.primary,
            key,
            createdAt: index
          })
          yield* db.insert(objects).values({
            id,
            app: "alpha",
            owner,
            bytes,
            sha256,
            name: file.name,
            mediaType: "application/octet-stream",
            blobId: blob,
            rootId: id,
            version: 1,
            createdAt: index
          })
        }
      }
    )

    it.effect("backs up a catalogue larger than one segment", () =>
      withArchive(Effect.gen(function*() {
        const db = yield* Database
        const provider = yield* StorageProvider
        const owner = OwnerId.make(randomUUID())
        const blob = randomUUID()
        const sha256 = createHash("sha256").digest("hex")

        yield* provider.put(provider.primary, "alpha/objects/" + blob, new Uint8Array())
        yield* db.insert(storageBlobs).values({
          id: blob,
          app: "alpha",
          owner,
          bytes: 0,
          sha256,
          location: provider.primary,
          key: "alpha/objects/" + blob,
          createdAt: 1
        })

        // Long names push the catalogue past the 32 MiB that a single inventory document allowed.
        for (let start = 0; start < 25000; start += 1000) {
          yield* db.insert(objects).values(Array.from({ length: 1000 }, (_, index) => {
            const id = ObjectId.make(randomUUID())

            return {
              id,
              app: "alpha",
              owner,
              bytes: 0,
              sha256,
              name: start + index + "-" + "n".repeat(450) + ".bin",
              mediaType: "application/octet-stream",
              blobId: blob,
              rootId: id,
              version: 1,
              createdAt: 1
            }
          }))
        }

        const captured = yield* Inventory.capture()
        const body = yield* provider.read("recovery", "inventories/" + captured.digest)
        const header = Schema.decodeUnknownSync(Schema.fromJsonString(inventory))(
          Buffer.concat(yield* Stream.runCollect(body)).toString("utf8")
        )

        assert.deepStrictEqual(header.segments.map((entry) => entry.count), [10000, 10000, 5000])
        assert.isAbove(header.segments.reduce((sum, entry) => sum + entry.bytes, 0), 32 * 1024 ** 2)
        assert.strictEqual(captured.count, 25000)
        assert.deepStrictEqual(yield* Inventory.restore(captured.digest), captured)
      })), 60000)

    it.effect("captures unchanged files without reading the archive", () =>
      withArchive(Effect.gen(function*() {
        const reads = new Map<string, number>()
        const provider = counted(yield* StorageProvider, reads)
        const capture = Inventory.capture().pipe(
          Effect.provideService(StorageProvider, provider),
          Effect.provideService(SampleBudget, { share: 0, minimum: 0 })
        )

        yield* seed([
          { name: "one.bin", body: new Uint8Array(3000).fill(1) },
          { name: "two.bin", body: new Uint8Array(9 * 1024 ** 2).fill(2) }
        ])
        yield* provider.product("tide").put("media/cover.png", new Uint8Array(4000).fill(3), "image/png")

        yield* capture
        reads.clear()
        yield* capture

        assert.deepStrictEqual(Object.fromEntries(reads), {})
      })))

    it.effect("restores each archived object with one read", () =>
      withArchive(Effect.gen(function*() {
        const db = yield* Database
        const reads = new Map<string, number>()
        const provider = counted(yield* StorageProvider, reads)
        const files = [
          { name: "three.bin", body: new Uint8Array(5000).fill(4) },
          { name: "four.bin", body: new Uint8Array(9 * 1024 ** 2).fill(5) }
        ]

        yield* seed(files)

        const captured = yield* Inventory.capture().pipe(Effect.provideService(SampleBudget, { share: 0, minimum: 0 }))
        const live = yield* db.select({ key: storageBlobs.key }).from(storageBlobs)

        // An empty replacement bucket: every object comes back from the archive.
        for (const { key } of live) yield* provider.remove(provider.primary, key)
        yield* provider.product("tide").remove("media/cover.png")

        yield* Inventory.restore(captured.digest).pipe(Effect.provideService(StorageProvider, provider))

        // Every blob of this block plus the Tide cover, each read once from the archive and never from primary.
        assert.deepStrictEqual(Object.fromEntries(reads), {
          recovery: 3000 + 9 * 1024 ** 2 + 4000 + 5000 + 9 * 1024 ** 2
        })
      })))
  }
)
