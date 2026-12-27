/**
 * Tests the sealed provider overlay, provider changes and the Axiom probe.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { secretHex } from "@envoyos/crypto/Random"
import {
  type ConfigurationEdit,
  configurationPlan,
  runtimeDefaults,
  StorageOrigin
} from "@envoyos/protocol/HostProviders"
import { expectFailure } from "@envoyos/testing/Failures"
import { Config, ConfigProvider, Effect, FileSystem, Layer, Option, Redacted, Schema } from "effect"
import { HttpClient, type HttpClientRequest, HttpClientResponse } from "effect/http"
import { randomUUID } from "node:crypto"

import { probeAxiom } from "../../src/config/AxiomProbe.ts"
import { changeProviders } from "../../src/config/ProviderBatch.ts"
import { changeProvider as change } from "../../src/config/ProviderChanges.ts"
import type { ProviderCheckError } from "../../src/config/ProviderCheckError.ts"
import { encryptOverlay, providerConfig, readOverlay } from "../../src/config/ProviderOverlay.ts"

// Every case here must be refused or accepted before any provider request.
const offline = Layer.succeed(
  HttpClient.HttpClient,
  HttpClient.make((request) => Effect.die("Unexpected request to " + request.url))
)

const changeProvider = (edit: typeof ConfigurationEdit.Type, approveRestart = true) =>
  change({ action: "configuration", operation: randomUUID(), edit, approveRestart }).pipe(Effect.provide(offline))

const sealed = { _tag: "ProviderOverlayError", reason: "Sealed" } as const

const refused = (reason: typeof ProviderCheckError.fields.reason.Type) =>
  expectFailure({ _tag: "ProviderCheckError", reason } as const)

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
      yield* changeProvider(request).pipe(refused("Stale"))
      const keep = { ...request, mode: "apply", revision: 1, keep: ["token"] } as const
      assert.isTrue(configurationPlan(next.status, keep)?.restart)
      assert.isUndefined(configurationPlan(next.status, { ...keep, fields: { token } }))
      yield* changeProvider({ ...request, revision: 1 }, false).pipe(refused("Invalid"))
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
      yield* changeProvider(edit, false).pipe(refused("Invalid"))
      const applied = yield* changeProvider(edit)
      assert.isTrue(applied.status.history?.[0]?.restart)
      yield* fs.writeFileString(active, JSON.stringify(applied))
      assert.strictEqual(yield* Config.Int("RATE_LIMIT_MCP_RPM").pipe(Effect.provide(providerConfig)), 241)
      yield* fs.writeFileString(active, JSON.stringify({ ...applied, status: { ...applied.status, revision: 7 } }))
      yield* readOverlay.pipe(expectFailure(sealed))
      yield* fs.writeFileString(active, JSON.stringify({ ...next, encrypted: "invalid" }))
      yield* readOverlay.pipe(expectFailure(sealed))
    }).pipe(Effect.provideService(ConfigProvider.ConfigProvider, env))
  }).pipe(Effect.provide([NodeServices.layer, offline])))

it.effect("turns passkeys back on after the installation moves off its install address", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const dir = yield* fs.makeTempDirectoryScoped()
    const vault = dir + "/vault"
    yield* fs.writeFileString(vault, JSON.stringify({ current: "v1", keys: { v1: secretHex() } }))
    const env = ConfigProvider.fromEnvRecord({
      OS_PROVIDER_DIR: dir,
      VAULT_FILE: vault,
      DOMAIN: "workspace.localhost",
      OS_PASSKEYS: "off"
    })
    const address = (domain: string) =>
      fs.writeFileString(
        dir + "/domain.json",
        JSON.stringify({ domain, subdomain: false, wildcard: false, target: "edge.test", transport: "proxy" })
      )

    yield* Effect.gen(function*() {
      const passkeys = Config.String("OS_PASSKEYS").pipe(Effect.provide(providerConfig))
      assert.strictEqual(yield* passkeys, "off")

      yield* address("example.org")
      assert.strictEqual(yield* passkeys, "on")

      yield* address("workspace.localhost")
      assert.strictEqual(yield* passkeys, "off")
    }).pipe(Effect.provideService(ConfigProvider.ConfigProvider, env))
  }).pipe(Effect.provide([NodeServices.layer, offline])))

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
    const cases = [
      [{
        provider: "axiom",
        fields: {
          region: "example.org",
          logs: "logs",
          traces: "traces",
          metrics: "metrics",
          ingest: secretHex(),
          read: secretHex()
        }
      }, "Invalid"],
      [{ provider: "telegram", fields: { token: "123:" + secretHex(), DATABASE_URL: "invalid" } }, "Invalid"],
      [{ provider: "r2", fields: { account, bucket: "different", access: secretHex(), secret: secretHex() } }, "Bucket"]
    ] as const

    for (const [input, reason] of cases) {
      yield* changeProvider({ ...request, ...input }).pipe(
        refused(reason),
        Effect.provideService(ConfigProvider.ConfigProvider, env)
      )
    }

    assert.isFalse(yield* fs.exists(dir + "/settings.json"))
  }).pipe(Effect.provide([NodeServices.layer, offline])))

it.effect("keeps the generated cache password secret and restores it with the previous limits", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const dir = yield* fs.makeTempDirectoryScoped()
    const vault = dir + "/vault"
    const active = dir + "/settings.json"
    yield* fs.writeFileString(vault, JSON.stringify({ current: "v1", keys: { v1: secretHex() } }))
    const env = ConfigProvider.fromEnvRecord({
      OS_PROVIDER_DIR: dir,
      VAULT_FILE: vault,
      VALKEY_PASSWORD_FILE: "/inherited"
    })
    yield* Effect.gen(function*() {
      const settings = { cache: "managed", historySize: 300, exportPerMinute: 25 } as const
      const request = { action: "services", revision: 0, settings } as const
      const password = Config.String("VALKEY_PASSWORD").pipe(Effect.provide(providerConfig))
      const managed = yield* changeProvider(request)
      yield* fs.writeFileString(active, JSON.stringify(managed))
      const key = yield* password
      assert.lengthOf(key, 64)
      assert.notInclude(JSON.stringify(managed), key)
      assert.isTrue(
        Option.isNone(yield* Config.option(Config.String("VALKEY_PASSWORD_FILE")).pipe(Effect.provide(providerConfig)))
      )
      assert.strictEqual(yield* Config.Int("TELEMETRY_HISTORY_SIZE").pipe(Effect.provide(providerConfig)), 300)
      const off = yield* changeProvider({
        ...request,
        revision: 1,
        settings: { ...settings, cache: "disabled", exportPerMinute: 50 }
      })
      yield* fs.writeFileString(active, JSON.stringify(off))
      assert.strictEqual(yield* Config.String("CACHE_PROVIDER").pipe(Effect.provide(providerConfig)), "memory")
      assert.isUndefined(off.cacheFingerprint)
      const restored = yield* changeProvider({ action: "rollback", revision: 2 })
      yield* fs.writeFileString(active, JSON.stringify(restored))
      assert.strictEqual(yield* password, key)
      assert.strictEqual(yield* Config.Int("TELEMETRY_EXPORT_PER_MINUTE").pipe(Effect.provide(providerConfig)), 25)
    }).pipe(Effect.provideService(ConfigProvider.ConfigProvider, env))
  }).pipe(Effect.provide([NodeServices.layer, offline])))

it.effect("seals and opens the overlay with a key ring held by the secrets provider", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const dir = yield* fs.makeTempDirectoryScoped()
    const ring = JSON.stringify({ current: "v1", keys: { v1: secretHex() } })
    const token = secretHex()
    const env = ConfigProvider.fromEnvRecord({
      OS_PROVIDER_DIR: dir,
      SECRETS_PROVIDER: "vault",
      VAULT_KV_URL: "https://vault.test/v1/kv/data/envoyos",
      VAULT_TOKEN: "vault-token"
    })
    const secrets = Layer.succeed(
      HttpClient.HttpClient,
      HttpClient.make((request) =>
        request.url === "https://vault.test/v1/kv/data/envoyos" ?
          Effect.succeed(HttpClientResponse.fromWeb(request, Response.json({ data: { data: { ring } } }))) :
          Effect.die("Unexpected request to " + request.url)
      )
    )
    yield* Effect.gen(function*() {
      const next = yield* encryptOverlay({
        status: { revision: 1, r2: "environment", telegram: "managed", axiom: "environment" },
        fields: { TELEGRAM_BOT_TOKEN: token },
        bucket: "",
        origin: ""
      })
      yield* fs.writeFileString(dir + "/settings.json", JSON.stringify(next))
      assert.strictEqual(Redacted.value(yield* readOverlay).fields.TELEGRAM_BOT_TOKEN, token)
    }).pipe(
      Effect.provideService(ConfigProvider.ConfigProvider, env),
      Effect.provide(secrets)
    )
  }).pipe(Effect.provide(NodeServices.layer)))

it.effect("requires Axiom to return its synthetic trace and reject no data points", () =>
  Effect.gen(function*() {
    const read = secretHex()
    const ingest = secretHex()
    const bodies: Array<string> = []
    let trace: string | undefined
    let reject = false
    const check = (request: HttpClientRequest.HttpClientRequest) => {
      const { url } = request
      const body = request.body._tag === "Uint8Array" ? new TextDecoder().decode(request.body.body) : ""
      bodies.push(body)
      if (url.endsWith("/logs")) trace = body.match(/"traceId":"([0-9a-f]+)"/)?.[1]
      if (url.includes("/query/")) return Effect.succeed({ tables: [{ columns: [[trace]] }] })
      if (reject && url.endsWith("/metrics")) return Effect.succeed({ partialSuccess: { rejectedDataPoints: "1" } })
      return Effect.succeed({})
    }
    const probe = probeAxiom(
      check,
      "https://example.invalid",
      Redacted.make(read),
      Redacted.make(ingest),
      "logs",
      "traces",
      "metrics"
    )
    yield* probe
    assert.lengthOf(trace!, 32)
    assert.lengthOf(bodies.filter((body) => body.includes(trace!)), 4)
    assert.notInclude(bodies.join(""), ingest)
    assert.notInclude(bodies.join(""), read)
    reject = true
    yield* probe.pipe(refused("Rejected"))
  }))

it.effect("saves the providers of a batch that pass and reports why the others failed", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const dir = yield* fs.makeTempDirectoryScoped()
    const vault = dir + "/vault"
    const token = "123:" + secretHex()
    const ingest = secretHex()
    yield* fs.writeFileString(vault, JSON.stringify({ current: "v1", keys: { v1: secretHex() } }))
    const env = ConfigProvider.fromEnvRecord({ OS_PROVIDER_DIR: dir, VAULT_FILE: vault })
    let telegram = 200
    const providers = Layer.succeed(
      HttpClient.HttpClient,
      HttpClient.make((request) =>
        Effect.succeed(HttpClientResponse.fromWeb(
          request,
          request.url.startsWith("https://api.telegram.org/") ?
            Response.json({ ok: true, result: { is_bot: true, username: "workspace_bot" } }, { status: telegram }) :
            Response.json({ message: "token " + ingest + " lacks access" }, { status: 403 })
        ))
      )
    )
    const batch = {
      action: "batch",
      revision: 0,
      changes: [
        { provider: "telegram", fields: { token } },
        {
          provider: "axiom",
          fields: {
            region: "us-east-1.aws.edge.axiom.co",
            logs: "logs",
            traces: "traces",
            metrics: "metrics",
            read: ingest,
            ingest
          }
        }
      ]
    } as const satisfies typeof ConfigurationEdit.Type
    const run = Effect.suspend(() =>
      changeProviders({ action: "configuration", operation: randomUUID(), edit: batch, approveRestart: true })
    ).pipe(Effect.provideService(ConfigProvider.ConfigProvider, env), Effect.provide(providers))

    const { file, results } = yield* run
    assert.deepStrictEqual(results.map(({ provider, reason }) => [provider, reason]), [
      ["telegram", undefined],
      ["axiom", "Rejected"]
    ])
    assert.notInclude(JSON.stringify({ file, results }), ingest)
    assert.strictEqual(file?.status.revision, 1)
    assert.strictEqual(file?.status.telegram, "managed")
    assert.strictEqual(file?.status.axiom, "environment")
    assert.isTrue(file?.status.credentials?.telegram.configured)

    telegram = 401
    assert.isNull((yield* run).file)
  }).pipe(Effect.provide(NodeServices.layer)))

it.effect("separates backup buckets and limits Share to the verified file origin", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const dir = yield* fs.makeTempDirectoryScoped()
    const vault = dir + "/vault"
    yield* fs.writeFileString(vault, JSON.stringify({ current: "v1", keys: { v1: secretHex() } }))
    const env = ConfigProvider.fromEnvRecord({ OS_PROVIDER_DIR: dir, VAULT_FILE: vault })
    yield* Effect.gen(function*() {
      const region = "eu-west-1"
      const endpoint = "https://s3.eu-west-1.amazonaws.com"
      const bucket = "workspace-files"
      const secret = secretHex()
      const access = secretHex()
      const status = {
        revision: 1,
        r2: "managed",
        telegram: "environment",
        axiom: "environment",
        files: { region, prefix: "primary/", bucket, endpoint }
      } as const
      const file = yield* encryptOverlay({
        status,
        origin: endpoint,
        bucket,
        fields: { STORAGE_ACCESS_KEY_ID: access, STORAGE_SECRET_ACCESS_KEY: secret }
      })
      assert.isTrue(Schema.is(StorageOrigin)(file.storageOrigin))
      assert.strictEqual(file.storageOrigin, "https://workspace-files.s3.eu-west-1.amazonaws.com")
      assert.isFalse(Schema.is(StorageOrigin)(file.storageOrigin + ".example.org"))
      yield* fs.writeFileString(dir + "/settings.json", JSON.stringify(file))
      const edit = { action: "provider", provider: "backup", mode: "apply", revision: 1 } as const
      const fields = { region, bucket: "offsite", access, secret, retentionDays: "30" }
      const plan = configurationPlan(status, { ...edit, fields })
      assert.isFalse(plan?.edge)
      assert.notInclude(JSON.stringify(plan), secret)
      const cases = [
        [{ ...fields, bucket, access: secretHex(), secret: secretHex() }, "Bucket"],
        [{ ...fields, region: "example.org", access: secretHex(), secret: secretHex() }, "Invalid"],
        [{ ...fields, retentionDays: "0" }, "Invalid"]
      ] as const

      for (const [invalid, reason] of cases) {
        yield* changeProvider({ ...edit, fields: invalid }).pipe(refused(reason))
      }
      assert.deepStrictEqual(JSON.parse(yield* fs.readFileString(dir + "/settings.json")), file)
    }).pipe(Effect.provideService(ConfigProvider.ConfigProvider, env))
  }).pipe(Effect.provide([NodeServices.layer, offline])))
