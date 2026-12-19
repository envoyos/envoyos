import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { list, publish, read, seal } from "@envoyos/recovery/archive/Repository"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { expectFailure } from "@envoyos/testing/Failures"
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
      BACKUP_PROVIDER: "filesystem",
      BACKUP_DIRECTORY: root,
      RECOVERY_SIGNING_FILE: root + "/signing",
      RECOVERY_PUBLIC_FILE: root + "/public"
    }))
    yield* Effect.gen(function*() {
      const signed = yield* seal(point)
      yield* publish(id, "pending", signed)
      assert.deepStrictEqual(yield* list, [])
      yield* publish(id, "json", signed)
      assert.deepStrictEqual(yield* list, [id])

      const overwrite = yield* publish(id, "json", "overwritten").pipe(expectFailure({ _tag: "PlatformError" }))

      assert.strictEqual(overwrite.reason._tag, "AlreadyExists")
      assert.deepStrictEqual(yield* read(id), point)

      yield* load(signed.replace("release", "substitution")).pipe(
        expectFailure({ _tag: "RecoveryError", reason: "Signature" })
      )

      const pending = yield* load(yield* seal({ ...point, state: "Pending" })).pipe(
        expectFailure({ _tag: "SchemaError" })
      )

      assert.strictEqual(pending.message, "Expected \"Verified\"\n  at [\"state\"]")

      const objects = { ...point.objects, targetTime: "2026-12-12T15:40:26.057148Z" }
      const mismatch = yield* load(yield* seal({ ...point, objects })).pipe(expectFailure({ _tag: "SchemaError" }))

      assert.strictEqual(mismatch.message, "Expected <filter>")
    }).pipe(Effect.provide(StorageProvider.layer.pipe(Layer.provideMerge(settings))))
  }).pipe(Effect.provide(NodeServices.layer)))
