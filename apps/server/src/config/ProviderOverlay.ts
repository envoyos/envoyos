/**
 * Decrypt the host's allowlisted overrides at process startup. Empty values mask Compose defaults.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeServices } from "@effect/platform-node"
import { seal, unseal } from "@envoyos/applications/Envelope"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { Address } from "@envoyos/protocol/Domains"
import { HostProviders, ProviderFile, runtimeDefaults } from "@envoyos/protocol/HostProviders"
import { installationKey } from "@envoyos/settings/Installation"
import { Config, ConfigProvider, Effect, FileSystem, Layer, Option, Redacted, Schema } from "effect"

/** @internal */
export const keys = {
  r2: [
    "STORAGE_PROVIDER",
    "STORAGE_BUCKET",
    "STORAGE_ENDPOINT",
    "STORAGE_ACCESS_KEY_ID",
    "STORAGE_SECRET_ACCESS_KEY",
    "STORAGE_FILE",
    "S3_SECRET"
  ],
  telegram: ["TELEGRAM_BOT_TOKEN", "TELEGRAM_BOT_USERNAME", "TELEGRAM_WEBHOOK_SECRET"],
  axiom: [
    "AXIOM_DOMAIN",
    "AXIOM_READ_TOKEN",
    "AXIOM_LOGS",
    "AXIOM_METRICS",
    "AXIOM_TRACES",
    "TELEMETRY_PROVIDER",
    "TELEMETRY_ENDPOINT",
    "AXIOM_DIRECT_TOKEN"
  ]
}

const values = Schema.Record(Schema.String, Schema.String)

/** @internal */
export const snapshot = Schema.Struct({
  status: HostProviders,
  fields: values,
  bucket: Schema.String,
  origin: Schema.String
})

const config = Schema.fromJsonString(Schema.Struct({ ...snapshot.fields, previous: Schema.optionalKey(snapshot) }))

const ring = Schema.fromJsonString(Schema.Struct({
  current: Schema.NonEmptyString,
  keys: Schema.Record(Schema.String, Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/)))
}))

const vault = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const file = yield* Config.String("VAULT_FILE")
  return yield* Schema.decodeUnknownEffect(ring)(yield* fs.readFileString(file))
})

/** @internal */
export const defaults = Effect.gen(function*() {
  const configured = (name: string) =>
    Config.Redacted(name).pipe(
      Config.option,
      Config.map((value) => ({ configured: Option.isSome(value) && !!Redacted.value(value.value), changedAt: 0 }))
    )

  const limit = (key: "webhooks" | "mcp" | "installed") =>
    Config.Int("RATE_LIMIT_" + key.toUpperCase() + "_RPM").pipe(Config.withDefault(runtimeDefaults[key]))

  return {
    revision: 0,
    telegram: "environment",
    axiom: "environment",
    r2: "environment",
    runtime: {
      refreshSeconds: runtimeDefaults.refreshSeconds,
      webhooks: yield* limit("webhooks"),
      mcp: yield* limit("mcp"),
      installed: yield* limit("installed")
    },
    credentials: {
      telegram: yield* configured("TELEGRAM_BOT_TOKEN"),
      r2: yield* configured("STORAGE_SECRET_ACCESS_KEY"),
      axiom: yield* configured("AXIOM_READ_TOKEN")
    },
    history: []
  } satisfies typeof HostProviders.Type
})

/** @internal */
export const readOverlay = Effect.gen(function*() {
  const directory = yield* Config.option(Config.NonEmptyString("OS_PROVIDER_DIR"))
  const fs = yield* FileSystem.FileSystem
  const path = Option.isSome(directory) ? directory.value + "/settings.json" : ""

  if (!path || !(yield* fs.exists(path))) {
    return Redacted.make<typeof config.Type>({
      status: yield* defaults,
      fields: {},
      bucket: "",
      origin: ""
    })
  }

  const file = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(ProviderFile))(yield* fs.readFileString(path))
  const { keys } = yield* vault
  const text = yield* Effect.try(() => unseal(installationKey(keys[file.key], file.status.revision), file.encrypted))
  const overlay = yield* Schema.decodeUnknownEffect(config)(text)

  if (
    !Schema.toEquivalence(HostProviders)(overlay.status, file.status) ||
    file.storageFingerprint !== (overlay.bucket ? sha256Hex(overlay.origin + "/" + overlay.bucket) : "") ||
    file.storageOrigin !== (overlay.status.r2 === "managed" ? overlay.origin : "")
  ) {
    return yield* Effect.fail("Provider metadata mismatch.")
  }

  return Redacted.make(overlay)
}).pipe(Effect.mapError(() => "Cannot open the encrypted provider configuration. Restore the matching vault."))

/** @internal */
export const encryptOverlay = Effect.fnUntraced(function*(next: typeof config.Type) {
  const ring = yield* vault
  if (!Object.hasOwn(ring.keys, ring.current)) return yield* Effect.fail("Missing active vault key.")
  const encrypted = seal(
    installationKey(ring.keys[ring.current], next.status.revision),
    yield* Schema.encodeEffect(config)(next)
  )
  return {
    key: ring.current,
    encrypted,
    status: next.status,
    storageFingerprint: next.bucket ? sha256Hex(next.origin + "/" + next.bucket) : "",
    storageOrigin: next.status.r2 === "managed" ? next.origin : ""
  }
})

/** @internal */
export const providerConfig = ConfigProvider.layer(Effect.gen(function*() {
  const { fields, status } = Redacted.value(yield* readOverlay)
  const env = yield* ConfigProvider.ConfigProvider
  const directory = yield* Config.option(Config.NonEmptyString("OS_PROVIDER_DIR"))
  const fs = yield* FileSystem.FileSystem
  const path = Option.isSome(directory) ? directory.value + "/domain.json" : ""
  const active = path && (yield* fs.exists(path)) ?
    yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Address))(yield* fs.readFileString(path)) :
    undefined
  const routing = active
    ? { DOMAIN: active.domain, OS_DOMAIN: active.domain, OS_HOME_SUBDOMAIN: active.subdomain ? "home" : "" }
    : {}
  const budgets = status.runtime ?
    {
      RATE_LIMIT_MCP_RPM: String(status.runtime.mcp),
      RATE_LIMIT_WEBHOOKS_RPM: String(status.runtime.webhooks),
      RATE_LIMIT_INSTALLED_RPM: String(status.runtime.installed)
    } :
    {}
  const overrides = ConfigProvider.fromEnvRecord({ ...fields, ...budgets, ...routing })
  const allowed = new Set(Object.values(keys).flat())

  return ConfigProvider.make((path) => {
    const name = path.join("_")
    return (Object.hasOwn(routing, name) || Object.hasOwn(budgets, name) ||
        (allowed.has(name) && Object.hasOwn(fields, name))
      ? overrides
      : env).load(
        path
      )
  })
})).pipe(Layer.provide(NodeServices.layer))
