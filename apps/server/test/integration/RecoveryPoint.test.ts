import { assert, it } from "@effect/vitest"
import { read, seal } from "@envoyos/recovery/archive/Repository"
import { ConfigProvider, Effect, FileSystem } from "effect"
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
    const files = new Map<string, string>([
      ["signing", keys.privateKey.export({ type: "pkcs8", format: "pem" }).toString()],
      ["public", keys.publicKey.export({ type: "spki", format: "pem" }).toString()]
    ])

    const load = (record: string) => {
      files.set("/repo/" + id + ".json", record)

      return read(id)
    }

    yield* Effect.gen(function*() {
      const signed = yield* seal(point)

      assert.deepStrictEqual(yield* load(signed), point)
      assert.isTrue(yield* Effect.isFailure(load(signed.replace("release", "substitution"))))
      assert.isTrue(yield* Effect.isFailure(load(yield* seal({ ...point, state: "Pending" }))))

      const objects = { ...point.objects, targetTime: "2026-12-12T15:40:26.057148Z" }

      assert.isTrue(yield* Effect.isFailure(load(yield* seal({ ...point, objects }))))
    }).pipe(
      Effect.provideService(
        FileSystem.FileSystem,
        FileSystem.makeNoop({
          readFileString: (path) => Effect.succeed(files.get(path) ?? "")
        })
      ),
      Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({
        ENVOYOS_RECOVERY_REPOSITORY: "/repo",
        ENVOYOS_RECOVERY_SIGNING_FILE: "signing",
        ENVOYOS_RECOVERY_PUBLIC_FILE: "public"
      })))
    )
  }))
