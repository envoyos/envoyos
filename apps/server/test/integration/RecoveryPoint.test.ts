import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { list, publish, read, seal } from "@envoyos/recovery/archive/Repository"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { ConfigProvider, Effect, FileSystem, Layer } from "effect"
import { generateKeyPairSync, randomUUID } from "node:crypto"

it.effect("rejects a substituted release, an incomplete point and even a signed mismatch between files and WAL", () =>
  Effect.gen(function*() {
    const keys = generateKeyPairSync("ed25519")
    const id = randomUUID()
    const targetTime = "2026-12-12T15:40:26.057149Z"
    const digest = "a".repeat(64)
    const lsn = "0/07004390"
    const point = {
      id,
      format: 1 as const,
      state: "Verified" as const,
      started: 1,
      verified: 2,
      environment: "fixture",
      revision: "release",
      migration: "schema",
      image: "example.com/server@sha256:" + digest,
      keyId: "offline",
      bundle: digest,
      objects: { targetTime, digest, count: 2, bytes: 12, lsn },
      database: { targetTime, lsn, timeline: 1, backupId: "20261212-131020F", wal: "000000010000000000000007" }
    }
    const fs = yield* FileSystem.FileSystem
    const root = yield* fs.makeTempDirectoryScoped()
    yield* fs.writeFileString(root + "/signing", keys.privateKey.export({ type: "pkcs8", format: "pem" }))
    yield* fs.writeFileString(root + "/public", keys.publicKey.export({ type: "spki", format: "pem" }))

    const load = (record: string) =>
      fs.writeFileString(root + "/" + id + ".json", record).pipe(Effect.andThen(read(id)))

    const settings = ConfigProvider.layer(ConfigProvider.fromUnknown({
      ENVOYOS_BACKUP_PROVIDER: "filesystem",
      ENVOYOS_BACKUP_DIRECTORY: root,
      ENVOYOS_RECOVERY_SIGNING_FILE: root + "/signing",
      ENVOYOS_RECOVERY_PUBLIC_FILE: root + "/public"
    }))
    yield* Effect.gen(function*() {
      const signed = yield* seal(point)
      yield* publish(id, "pending", signed)
      assert.deepStrictEqual(yield* list, [])
      yield* publish(id, "json", signed)
      assert.deepStrictEqual(yield* list, [id])
      assert.isTrue(yield* Effect.isFailure(publish(id, "json", "overwritten")))
      assert.deepStrictEqual(yield* read(id), point)
      assert.isTrue(yield* Effect.isFailure(load(signed.replace("release", "substitution"))))
      assert.isTrue(yield* Effect.isFailure(load(yield* seal({ ...point, state: "Pending" }))))

      const objects = { ...point.objects, targetTime: "2026-12-12T15:40:26.057148Z" }

      assert.isTrue(yield* Effect.isFailure(load(yield* seal({ ...point, objects }))))
    }).pipe(Effect.provide(StorageProvider.layer.pipe(Layer.provideMerge(settings))))
  }).pipe(Effect.provide(NodeServices.layer)))
