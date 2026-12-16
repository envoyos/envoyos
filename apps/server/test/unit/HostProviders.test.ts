import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { secretHex } from "@envoyos/crypto/Random"
import { Config, ConfigProvider, Effect, FileSystem, Option } from "effect"
import { changeProvider } from "../../src/config/ProviderChanges.ts"
import { encryptOverlay, providerConfig, readOverlay } from "../../src/config/ProviderOverlay.ts"

it.effect("seals credentials, rejects stale changes and masks inherited settings until defaults are restored", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const dir = yield* fs.makeTempDirectoryScoped()
    const vault = dir + "/vault"
    const active = dir + "/settings.json"
    const inherited = secretHex()
    const token = secretHex()
    yield* fs.writeFileString(vault, JSON.stringify({ current: "v1", keys: { v1: secretHex() } }))
    const env = ConfigProvider.fromEnvRecord({ OS_PROVIDER_DIR: dir, VAULT_FILE: vault, TELEGRAM_BOT_TOKEN: inherited })
    yield* Effect.gen(function*() {
      const request = { action: "provider", provider: "telegram", mode: "disable", revision: 0, fields: {} } as const
      const configured = Config.option(Config.String("TELEGRAM_BOT_TOKEN")).pipe(Effect.provide(providerConfig))
      const next = yield* encryptOverlay({
        status: { revision: 1, r2: "environment", telegram: "managed", axiom: "environment" },
        fields: { TELEGRAM_BOT_TOKEN: token },
        bucket: "",
        origin: ""
      })
      assert.isFalse(JSON.stringify(next).includes(token))
      assert.deepStrictEqual(yield* configured, Option.some(inherited))
      yield* fs.writeFileString(active, JSON.stringify(next))
      assert.deepStrictEqual(yield* configured, Option.some(token))
      yield* Effect.flip(changeProvider(request))
      const disabled = yield* changeProvider({ ...request, revision: 1 })
      yield* fs.writeFileString(active, JSON.stringify(disabled))
      assert.deepStrictEqual(yield* configured, Option.none())
      const reset = yield* changeProvider({ ...request, revision: 2, mode: "environment" })
      yield* fs.writeFileString(active, JSON.stringify(reset))
      assert.deepStrictEqual(yield* configured, Option.some(inherited))
      yield* fs.writeFileString(active, JSON.stringify({ ...next, encrypted: "invalid" }))
      yield* Effect.flip(readOverlay)
    }).pipe(Effect.provideService(ConfigProvider.ConfigProvider, env))
  }).pipe(Effect.provide(NodeServices.layer)))

it.effect("refuses custom probe destinations, injected settings and a new bucket on rotation", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const dir = yield* fs.makeTempDirectoryScoped()
    const account = secretHex().slice(0, 32)
    const request = { action: "provider", mode: "apply", revision: 0 } as const
    const env = ConfigProvider.fromEnvRecord({
      OS_PROVIDER_DIR: dir,
      STORAGE_PROVIDER: "r2",
      STORAGE_BUCKET: "existing",
      STORAGE_ENDPOINT: "https://" + account + ".r2.cloudflarestorage.com"
    })
    for (
      const input of [
        {
          provider: "axiom",
          fields: {
            region: "example.org",
            logs: "logs",
            traces: "traces",
            metrics: "metrics",
            ingest: secretHex(),
            read: secretHex()
          }
        },
        { provider: "telegram", fields: { token: "123:" + secretHex(), DATABASE_URL: "invalid" } },
        { provider: "r2", fields: { account, bucket: "different", access: secretHex(), secret: secretHex() } }
      ] as const
    ) {
      const error = yield* changeProvider({ ...request, ...input }).pipe(
        Effect.flip,
        Effect.provideService(ConfigProvider.ConfigProvider, env)
      )
      assert.strictEqual(error, "Provider check failed.")
    }
    assert.isFalse(yield* fs.exists(dir + "/settings.json"))
  }).pipe(Effect.provide(NodeServices.layer)))
