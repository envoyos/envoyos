/**
 * Private bucket checks for file storage and independent off-host backup credentials.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import type { ProviderRequest } from "@envoyos/protocol/HostProviders"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { Config, ConfigProvider, Effect, Layer, Redacted, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { ProviderCheckError } from "./ProviderCheckError.ts"
import type { snapshot } from "./ProviderOverlay.ts"

const token = Schema.String.check(Schema.isPattern(/^\S{1,4096}$/))
const credentials = {
  bucket: Schema.String.check(Schema.isPattern(/^(?!xn--)(?!.*-s3alias$)[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/)),
  access: token,
  secret: Schema.RedactedFromValue(token, { disallowEncode: true })
}

const destination = Schema.Union([
  Schema.Struct({ ...credentials, account: Schema.String.check(Schema.isPattern(/^[a-f0-9]{32}$/)) }),
  Schema.Struct({ ...credentials, region: Schema.String.check(Schema.isPattern(/^[a-z]{2}(?:-[a-z]+){1,3}-[1-9]$/)) })
])

const value = (key: string) => Config.String(key).pipe(Config.withDefault(""))
const redacted = (key: string) => Config.Redacted(key).pipe(Config.withDefault(Redacted.make("")))

/**
 * Writes, verifies and removes a random probe object in the bucket, then checks that it is gone.
 * @internal
 */
export const checkObject = Effect.fnUntraced(function*(id: "primary" | "recovery", installation: string) {
  const store = yield* StorageProvider
  const path = "envoyos-probe/" + sha256Hex(installation).slice(0, 24) + "/"
  const key = path + randomUUID()
  const bytes = new TextEncoder().encode(randomUUID())
  yield* store.list(id, path)
  // Even an interrupted PUT can have reached the bucket. Clean up only our random key.
  yield* Effect.uninterruptibleMask((restore) => Effect.gen(function*() {
    const result = yield* restore(Effect.gen(function*() {
      yield* store.put(id, key, bytes)
      const digest = yield* store.verify(id, key)
      if (digest.sha256 !== sha256Hex(bytes) || digest.size !== bytes.length) {
        return yield* new ProviderCheckError({ reason: "Rejected" })
      }
    })).pipe(Effect.exit)
    yield* store.remove(id, key).pipe(Effect.timeout("5 seconds"))
    yield* result
  }))
  const head = yield* store.head(id, key).pipe(Effect.result)
  if (head._tag !== "Failure" || head.failure.reason !== "Missing") {
    return yield* new ProviderCheckError({ reason: "Rejected" })
  }
})

/**
 * Validates a requested bucket destination and rejects one that collides with another configured bucket.
 * @internal
 */
export const checkDestination = Effect.fnUntraced(function*(
  request: typeof ProviderRequest.Type,
  current: typeof snapshot.Type
) {
  const backup = request.provider === "backup"
  const { retentionDays, ...input } = request.fields
  if (backup ? !/^[1-9]\d{0,3}$/.test(retentionDays) || Number(retentionDays) > 3650 : retentionDays !== undefined) {
    return yield* new ProviderCheckError({ reason: "Invalid" })
  }
  const target = yield* Schema.decodeUnknownEffect(destination, { onExcessProperty: "error" })(input).pipe(
    Effect.mapError(() => new ProviderCheckError({ reason: "Invalid" }))
  )
  const { bucket, access } = target
  const secret = Redacted.value(target.secret)
  const region = "region" in target ? target.region : "auto"
  const endpoint = "account" in target ?
    "https://" + target.account + ".r2.cloudflarestorage.com" :
    "https://s3." + region + ".amazonaws.com"
  const other = backup ? "STORAGE_" : "ARCHIVE_"
  const remote = current.status.archive
  const active = backup ? remote : current.status.files
  if (
    (active && (endpoint !== active.endpoint || bucket !== active.bucket)) ||
    (backup ?
      bucket === current.bucket || bucket === (yield* value("STORAGE_BUCKET")) :
      bucket === remote?.bucket || bucket === (yield* value("BACKUP_BUCKET"))) ||
    access === current.fields[other + "ACCESS_KEY_ID"] ||
    secret === current.fields[other + "SECRET_ACCESS_KEY"] ||
    (backup &&
      (access === (yield* value("STORAGE_ACCESS_KEY_ID")) ||
        secret === Redacted.value(yield* redacted("STORAGE_SECRET_ACCESS_KEY"))))
  ) return yield* new ProviderCheckError({ reason: "Bucket" })
  if (
    !backup && (yield* value("STORAGE_PROVIDER")) &&
    ((yield* value("STORAGE_ENDPOINT")) !== endpoint || (yield* value("STORAGE_BUCKET")) !== bucket)
  ) {
    return yield* new ProviderCheckError({ reason: "Bucket" })
  }

  const prefix = backup ? "BACKUP_" : "STORAGE_"
  const fields = {
    [prefix + "PROVIDER"]: region === "auto" ? "r2" : "s3",
    [prefix + "REGION"]: region,
    [prefix + "ENDPOINT"]: endpoint,
    [prefix + "BUCKET"]: bucket,
    [prefix + "ACCESS_KEY_ID"]: access,
    [prefix + "SECRET_ACCESS_KEY"]: secret
  }
  // oxlint-disable-next-line envoyos/no-call-provide -- The check builds a provider from the settings it is testing.
  const candidate = Layer.provide(StorageProvider.layer, ConfigProvider.layer(ConfigProvider.fromEnvRecord(fields)))
  yield* checkObject(backup ? "recovery" : "primary", yield* value("DOMAIN")).pipe(
    Effect.provide(candidate),
    Effect.timeout("20 seconds"),
    Effect.catchTags({
      ProviderError: ({ reason }) =>
        new ProviderCheckError({ reason: reason === "Unavailable" ? "Unreachable" : "Rejected" }),
      TimeoutError: () => new ProviderCheckError({ reason: "Unreachable" })
    })
  )

  // Do not redirect the existing backup writer before a verified recovery point exists.
  return backup ?
    {
      fields: { ARCHIVE_ACCESS_KEY_ID: access, ARCHIVE_SECRET_ACCESS_KEY: secret },
      status: {
        archive: { bucket, endpoint, region, prefix: "recovery/" as const, retentionDays: Number(retentionDays) }
      }
    } :
    {
      fields,
      status: { files: { bucket, endpoint, region, prefix: "primary/" as const } }
    }
})
