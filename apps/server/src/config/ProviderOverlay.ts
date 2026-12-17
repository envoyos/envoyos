/**
 * Decrypt the host's allowlisted overrides at process startup. Empty values mask Compose defaults.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeServices } from "@effect/platform-node"
import { seal, unseal } from "@envoyos/applications/Envelope"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { HostProviders, ProviderFile } from "@envoyos/protocol/HostProviders"
import { Config, ConfigProvider, Effect, FileSystem, Layer, Option, Redacted, Schema } from "effect"
import { createHmac } from "node:crypto"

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
const config = Schema.fromJsonString(Schema.Struct({
  status: HostProviders,
  fields: values,
  bucket: Schema.String,
  origin: Schema.String
}))

const ring = Schema.fromJsonString(Schema.Struct({
  current: Schema.NonEmptyString,
  keys: Schema.Record(Schema.String, Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/)))
}))

const vault = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const file = yield* Config.String("VAULT_FILE")
  return yield* Schema.decodeUnknownEffect(ring)(yield* fs.readFileString(file))
})

function key(secret: string) {
  return createHmac("sha256", Buffer.from(secret, "hex")).update("envoyos:host-provider-overlay:v1").digest("hex")
}

/** @internal */
export const readOverlay = Effect.gen(function*() {
  const directory = yield* Config.option(Config.NonEmptyString("OS_PROVIDER_DIR"))
  const fs = yield* FileSystem.FileSystem
  const path = Option.isSome(directory) ? directory.value + "/settings.json" : ""
  if (!path || !(yield* fs.exists(path))) {
    return Redacted.make<typeof config.Type>({
      status: { revision: 0, telegram: "environment", axiom: "environment", r2: "environment" },
      fields: {},
      bucket: "",
      origin: ""
    })
  }
  const file = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(ProviderFile))(yield* fs.readFileString(path))
  const { keys } = yield* vault
  const text = yield* Effect.try(() => unseal(key(keys[file.key]), file.encrypted))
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
  const encrypted = seal(key(ring.keys[ring.current]), yield* Schema.encodeEffect(config)(next))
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
  const { fields } = Redacted.value(yield* readOverlay)
  const env = yield* ConfigProvider.ConfigProvider
  const overrides = ConfigProvider.fromEnvRecord(fields)
  const allowed = new Set(Object.values(keys).flat())

  return ConfigProvider.make((path) => {
    const name = path.join("_")
    return (allowed.has(name) && Object.hasOwn(fields, name) ? overrides : env).load(path)
  })
})).pipe(Layer.provide(NodeServices.layer))
