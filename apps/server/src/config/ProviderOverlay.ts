/**
 * Decrypt the host's allowlisted overrides at process startup. Empty values mask Compose defaults.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeServices } from "@effect/platform-node"
import { seal, unseal } from "@envoyos/applications/Envelope"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { ringSource } from "@envoyos/identity/Vault"
import { Address } from "@envoyos/protocol/Domains"
import { HostProviders, ProviderFile, runtimeDefaults, serviceDefaults } from "@envoyos/protocol/HostProviders"
import { Config, ConfigProvider, Effect, FileSystem, Layer, Option, Redacted, Schema } from "effect"
import { Buffer } from "node:buffer"
import { createHmac } from "node:crypto"

/**
 * The environment keys each provider owns, by provider.
 * @internal
 */
export const keys = {
  r2: [
    "STORAGE_PROVIDER",
    "STORAGE_BUCKET",
    "STORAGE_REGION",
    "STORAGE_ENDPOINT",
    "STORAGE_ACCESS_KEY_ID",
    "STORAGE_SECRET_ACCESS_KEY",
    "STORAGE_FILE",
    "S3_SECRET"
  ],
  backup: ["ARCHIVE_ACCESS_KEY_ID", "ARCHIVE_SECRET_ACCESS_KEY"],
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

/**
 * Why the provider overlay is unusable: its sealed file does not open with the vault or does not match its metadata,
 * or the vault names no active key to seal a new revision.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class ProviderOverlayError extends Schema.TaggedError<ProviderOverlayError>()("ProviderOverlayError", {
  reason: Schema.Literals(["Sealed", "MissingKey"])
}) {}

const values = Schema.Record(Schema.String, Schema.String)

/**
 * The decrypted provider overlay: provider status, overriding fields, and the file bucket and origin.
 * @internal
 */
export const snapshot = Schema.Struct({
  status: HostProviders,
  fields: values,
  bucket: Schema.String,
  origin: Schema.String
})

const config = Schema.fromJsonString(Schema.Struct({ ...snapshot.fields, previous: Schema.optionalKey(snapshot) }))

const browserOrigin = ({ status, origin, bucket }: typeof snapshot.Type) =>
  status.r2 !== "managed" ? "" : origin.startsWith("https://s3.") ?
    "https://" + bucket + "." + origin.slice(8) :
    origin

const ring = Schema.fromJsonString(Schema.Struct({
  current: Schema.NonEmptyString,
  keys: Schema.Record(
    Schema.String,
    Schema.RedactedFromValue(Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/)), { disallowEncode: true })
  )
}))

// Bind the sealing key to this purpose and overlay revision, so a sealed file cannot pass for another revision.
const installationKey = (secret: Redacted.Redacted<string>, revision: number) =>
  createHmac("sha256", Buffer.from(Redacted.value(secret), "hex"))
    .update("envoyos:installation-settings:v1:" + revision)
    .digest("hex")

// The ring comes from the configured secrets provider, as it does for the vault itself.
const vault = Effect.gen(function*() {
  const source = yield* ringSource
  return yield* Schema.decodeUnknownEffect(ring)(Redacted.value(source))
})

/**
 * The provider status used before the host writes an overlay, read from the environment.
 * @internal
 */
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
    backup: "disabled",
    services: {
      cache: "environment",
      historySize: yield* Config.Int("TELEMETRY_HISTORY_SIZE").pipe(Config.withDefault(serviceDefaults.historySize)),
      exportPerMinute: yield* Config.Int("TELEMETRY_EXPORT_PER_MINUTE").pipe(
        Config.withDefault(serviceDefaults.exportPerMinute)
      )
    },
    runtime: {
      refreshSeconds: runtimeDefaults.refreshSeconds,
      webhooks: yield* limit("webhooks"),
      mcp: yield* limit("mcp"),
      installed: yield* limit("installed")
    },
    credentials: {
      telegram: yield* configured("TELEGRAM_BOT_TOKEN"),
      backup: { configured: false, changedAt: 0 },
      r2: yield* configured("STORAGE_SECRET_ACCESS_KEY"),
      axiom: yield* configured("AXIOM_READ_TOKEN")
    },
    history: []
  } satisfies typeof HostProviders.Type
})

const providerDirectory = Config.option(Config.NonEmptyString("OS_PROVIDER_DIR"))

const readOverlayAt = Effect.fnUntraced(function*(directory: Option.Option<string>) {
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
  const text = yield* Effect.try({
    try: () => unseal(installationKey(keys[file.key], file.status.revision), file.encrypted),
    catch: () => new ProviderOverlayError({ reason: "Sealed" })
  })
  const overlay = yield* Schema.decodeUnknownEffect(config)(text)

  if (
    !Schema.toEquivalence(HostProviders)(overlay.status, file.status) ||
    file.cacheFingerprint !==
      (overlay.fields.VALKEY_PASSWORD ? sha256Hex(overlay.fields.VALKEY_PASSWORD) : undefined) ||
    file.storageFingerprint !== (overlay.bucket ? sha256Hex(overlay.origin + "/" + overlay.bucket) : "") ||
    file.storageOrigin !== browserOrigin(overlay)
  ) {
    return yield* new ProviderOverlayError({ reason: "Sealed" })
  }

  return Redacted.make(overlay)
}, (effect) =>
  // File, decoder and vault failures can quote sealed values, so every one reports only that the overlay is sealed.
  Effect.mapError(effect, () => new ProviderOverlayError({ reason: "Sealed" })))

/**
 * Reads and decrypts the provider overlay, or the environment defaults when the host has none.
 * @internal
 */
export const readOverlay = Effect.flatMap(providerDirectory, readOverlayAt)

/**
 * Seals the next overlay revision with the vault's current key and builds the provider file the host stores.
 * @internal
 */
export const encryptOverlay = Effect.fnUntraced(function*(next: typeof config.Type) {
  const ring = yield* vault
  if (!Object.hasOwn(ring.keys, ring.current)) return yield* new ProviderOverlayError({ reason: "MissingKey" })
  const path = yield* Config.option(Config.NonEmptyString("ARCHIVE_KEY_FILE"))
  const { archive, files, revision } = next.status
  const projection = {
    ...archive && {
      endpoint: archive.endpoint,
      region: archive.region,
      bucket: archive.bucket,
      days: String(archive.retentionDays),
      access: next.fields.ARCHIVE_ACCESS_KEY_ID,
      secret: next.fields.ARCHIVE_SECRET_ACCESS_KEY
    },
    ...files && {
      sourceEndpoint: files.endpoint,
      sourceRegion: files.region,
      sourceBucket: files.bucket,
      sourceAccess: next.fields.STORAGE_ACCESS_KEY_ID,
      sourceSecret: next.fields.STORAGE_SECRET_ACCESS_KEY
    }
  }
  const archiveEnvelope = Option.isSome(path) && (archive || files) ?
    seal(
      yield* (yield* FileSystem.FileSystem).readFileString(path.value),
      JSON.stringify({ revision, fields: projection })
    ) :
    undefined

  const encrypted = seal(
    installationKey(ring.keys[ring.current], next.status.revision),
    yield* Schema.encodeEffect(config)(next)
  )
  return {
    key: ring.current,
    encrypted,
    ...archiveEnvelope ? { archiveEnvelope } : {},
    ...next.fields.VALKEY_PASSWORD ? { cacheFingerprint: sha256Hex(next.fields.VALKEY_PASSWORD) } : {},
    status: next.status,
    storageFingerprint: next.bucket ? sha256Hex(next.origin + "/" + next.bucket) : "",
    storageOrigin: browserOrigin(next)
  }
})

/**
 * A config provider that layers the decrypted overlay and the active domain over the environment.
 * @internal
 */
export const providerConfig = ConfigProvider.layer(Effect.gen(function*() {
  const directory = yield* providerDirectory
  const { fields, status } = Redacted.value(yield* readOverlayAt(directory))
  const env = yield* ConfigProvider.ConfigProvider
  const fs = yield* FileSystem.FileSystem
  const path = Option.isSome(directory) ? directory.value + "/domain.json" : ""
  const active = path && (yield* fs.exists(path)) ?
    yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Address))(yield* fs.readFileString(path)) :
    undefined
  const installed = yield* Config.option(Config.String("DOMAIN"))
  // The installer turns passkeys off on its private address. A move to another address restores the default.
  const moved = active !== undefined && Option.isSome(installed) && active.domain !== installed.value
  const routing = active
    ? {
      DOMAIN: active.domain,
      OS_DOMAIN: active.domain,
      OS_HOME_SUBDOMAIN: active.subdomain ? "home" : "",
      ...(moved ? { OS_PASSKEYS: "on" } : {})
    }
    : {}
  const budgets = status.runtime ?
    {
      RATE_LIMIT_MCP_RPM: String(status.runtime.mcp),
      RATE_LIMIT_WEBHOOKS_RPM: String(status.runtime.webhooks),
      RATE_LIMIT_INSTALLED_RPM: String(status.runtime.installed)
    } :
    {}
  const cache = status.services?.cache
  const services = status.services ?
    {
      TELEMETRY_HISTORY_SIZE: String(status.services.historySize),
      TELEMETRY_EXPORT_PER_MINUTE: String(status.services.exportPerMinute),
      ...(cache === "managed" ?
        {
          CACHE_PROVIDER: "valkey",
          CACHE_ENV: "production",
          VALKEY_PASSWORD: fields.VALKEY_PASSWORD,
          VALKEY_HOST: "envoyos-cache",
          VALKEY_PORT: "6379"
        } :
        cache === "disabled"
        ? { CACHE_PROVIDER: "memory" }
        : {})
    } :
    {}
  const overrides = ConfigProvider.fromEnvRecord({ ...fields, ...budgets, ...routing, ...services })
  const allowed = new Set(Object.values(keys).flat())

  return ConfigProvider.make((path) => {
    const name = path.join("_")
    if (cache === "managed" && name === "VALKEY_PASSWORD_FILE") return overrides.load(path)
    return (Object.hasOwn(services, name) || Object.hasOwn(routing, name) || Object.hasOwn(budgets, name) ||
        (allowed.has(name) && Object.hasOwn(fields, name))
      ? overrides
      : env).load(
        path
      )
  })
})).pipe(Layer.provide(NodeServices.layer))
