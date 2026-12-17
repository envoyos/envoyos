import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { secretHex } from "@envoyos/crypto/Random"
import { type ConfigurationEdit, configurationPlan, runtimeDefaults } from "@envoyos/protocol/HostProviders"
import { Config, ConfigProvider, Effect, FileSystem, Option } from "effect"
import { randomUUID } from "node:crypto"

import { changeProvider as change } from "../../src/config/ProviderChanges.ts"
import { encryptOverlay, providerConfig, readOverlay } from "../../src/config/ProviderOverlay.ts"

const changeProvider = (edit: typeof ConfigurationEdit.Type, approveRestart = true) =>
  change({ action: "configuration", operation: randomUUID(), edit, approveRestart })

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
      const keep = { ...request, mode: "apply", revision: 1, keep: ["token"] } as const
      assert.isTrue(configurationPlan(next.status, keep)?.restart)
      assert.isUndefined(configurationPlan(next.status, { ...keep, fields: { token } }))
      yield* Effect.flip(changeProvider({ ...request, revision: 1 }, false))
      const disabled = yield* changeProvider({ ...request, revision: 1 })
      yield* fs.writeFileString(active, JSON.stringify(disabled))
      assert.deepStrictEqual(yield* configured, Option.none())
      assert.isFalse(disabled.status.credentials?.telegram.configured)
      assert.notInclude(JSON.stringify(disabled), token)
      const restore = yield* changeProvider({ action: "rollback", revision: 2 })
      assert.isTrue(restore.status.credentials?.telegram.configured)
      assert.strictEqual(restore.status.revision, 3)
      yield* fs.writeFileString(active, JSON.stringify(restore))
      assert.deepStrictEqual(yield* configured, Option.some(token))
      const reset = yield* changeProvider({ ...request, revision: 3, mode: "environment" })
      yield* fs.writeFileString(active, JSON.stringify(reset))
      assert.deepStrictEqual(yield* configured, Option.some(inherited))
      const settings = { ...runtimeDefaults, refreshSeconds: 90 }
      const live = yield* changeProvider({ action: "runtime", revision: 4, settings }, false)
      assert.isFalse(live.status.history?.[0]?.restart)
      yield* fs.writeFileString(active, JSON.stringify(live))
      const edit = { action: "runtime", revision: 5, settings: { ...settings, mcp: 241 } } as const
      yield* Effect.flip(changeProvider(edit, false))
      const applied = yield* changeProvider(edit)
      assert.isTrue(applied.status.history?.[0]?.restart)
      yield* fs.writeFileString(active, JSON.stringify(applied))
      assert.strictEqual(yield* Config.Int("RATE_LIMIT_MCP_RPM").pipe(Effect.provide(providerConfig)), 241)
      yield* fs.writeFileString(active, JSON.stringify({ ...applied, status: { ...applied.status, revision: 7 } }))
      yield* Effect.flip(readOverlay)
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
