/**
 * Storage settings: object locations, local files, scanning, quotas and upload lifetimes.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Context, Effect, FileSystem, Layer, Option, Redacted, Schema } from "effect"

import { invalid, ProviderError } from "./provider/Errors.ts"

const httpsOrigin = Schema.String.check(Schema.makeFilter((value) => {
  const url = URL.parse(value)

  return url !== null && url.protocol === "https:" && url.origin === value
}))

const fileBucket = Schema.String.check(Schema.isPattern(/^(?!.*\.\.)(?![0-9.]+$)[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/))

const fileRegion = Schema.String.check(Schema.isPattern(/^[a-z0-9-]+$/))

const file = Schema.fromJsonString(Schema.NonEmptyArray(Schema.Struct({
  id: Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9_-]{0,62}$/)),
  endpoint: httpsOrigin,
  bucket: fileBucket,
  region: fileRegion,
  forcePathStyle: Schema.Boolean,
  accessKeyId: Schema.RedactedFromValue(Schema.NonEmptyString, { disallowEncode: true }),
  secretAccessKey: Schema.RedactedFromValue(Schema.NonEmptyString, { disallowEncode: true })
})))

/**
 * One bucket location: its id, S3 endpoint, bucket, region, addressing style and credentials. `publicEndpoint` is the
 * origin that signed URLs use when it differs from the endpoint.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type LocationSettings = typeof file.Type[number] & { readonly publicEndpoint?: string }

const lifetime = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 365 * 86_400_000 }))

const remote = Effect.fnUntraced(function*(id: "primary" | "recovery", provider: "r2" | "s3" | "minio") {
  const prefix = id === "primary" ? "STORAGE_" : "BACKUP_"
  const region = provider === "r2"
    ? "auto"
    : yield* Config.schema(fileRegion, prefix + "REGION").pipe(Config.withDefault("us-east-1"))
  const endpoint = yield* Config.schema(httpsOrigin, prefix + "ENDPOINT").pipe(
    Config.withDefault(provider === "s3" ? "https://s3." + region + ".amazonaws.com" : "")
  )
  const bucket = yield* Config.schema(fileBucket, prefix + "BUCKET")
  const accessKeyId = yield* Config.Redacted(prefix + "ACCESS_KEY_ID")
  const secretAccessKey = yield* Config.Redacted(prefix + "SECRET_ACCESS_KEY")

  if (!endpoint || !Redacted.value(accessKeyId) || !Redacted.value(secretAccessKey)) return yield* invalid

  return {
    id,
    endpoint,
    bucket,
    region,
    forcePathStyle: provider !== "s3" || bucket.includes("."),
    accessKeyId,
    secretAccessKey
  }
})

// `STORAGE_FILE` lists every location. Otherwise `STORAGE_PROVIDER` selects one remote bucket, or `S3_SECRET` the
// bundled object store with a primary and an archive location.
const primaryLocations = Effect.gen(function*() {
  const provider = yield* Config.option(
    Config.schema(Schema.Literals(["local", "r2", "s3", "minio"]), "STORAGE_PROVIDER")
  )

  const path = yield* Config.option(Config.String("STORAGE_FILE"))

  if (Option.isSome(path)) {
    if (Option.isSome(provider)) return yield* invalid

    const fs = yield* FileSystem.FileSystem
    const entries = yield* fs.readFileString(path.value).pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(file)),
      Effect.mapError(() => new ProviderError({ reason: "Invalid" }))
    )

    if (new Set(entries.map((entry) => entry.id)).size !== entries.length) return yield* invalid
    if (entries.some((entry) => !entry.forcePathStyle && entry.bucket.includes("."))) return yield* invalid
    return entries
  }

  if (Option.isSome(provider) && provider.value !== "local") return [yield* remote("primary", provider.value)]

  const secret = yield* Config.option(Config.Redacted("S3_SECRET"))
  if (Option.isNone(secret)) {
    if (Option.isSome(provider) && !(yield* Config.String("STORAGE_DIRECTORY").pipe(Config.withDefault("")))) {
      return yield* invalid
    }
    return []
  }
  if (Redacted.value(secret.value).length === 0) return yield* invalid

  const port = yield* Config.option(Config.Port("S3_PORT"))
  const https = yield* Config.option(Config.Port("HTTPS_PORT"))
  const endpoint = Option.isSome(port) ? "http://127.0.0.1:" + port.value : "http://seaweedfs:8333"
  const publicEndpoint = yield* Config.schema(httpsOrigin, "S3_PUBLIC_ORIGIN").pipe(
    Config.withDefault(Option.isSome(https) ? "https://storage.os.localhost:" + https.value : endpoint)
  )

  return ["primary", "archive"].map((id) => ({
    id,
    endpoint,
    publicEndpoint,
    bucket: "workspace",
    region: "us-east-1",
    forcePathStyle: true,
    accessKeyId: Redacted.make("workspace"),
    secretAccessKey: secret.value
  }))
})

/**
 * Storage settings:
 * - `locations` are the configured buckets. `BACKUP_PROVIDER` adds a `recovery` bucket for `r2` or `s3`, or sets
 *   `backupDirectory` from `BACKUP_DIRECTORY` for `filesystem`.
 * - `directory` is `STORAGE_DIRECTORY`, the root of local private files, or empty.
 * - `apiOrigin` is the API origin that signed local file grants point to, from `OS_DOMAIN` (or `DOMAIN`) and
 *   `HTTPS_PORT`.
 * - `scanner` is `SCAN_PROVIDER`. Empty or `off` disables upload scanning.
 * - `quotaBytes` is `STORAGE_QUOTA_BYTES`, the default owner quota.
 * - `uploadTtlMs` and `temporaryTtlMs` are `STORAGE_UPLOAD_TTL_MS` and `STORAGE_TEMPORARY_TTL_MS`, the lifetimes of
 *   a pending upload and of a temporary object.
 *
 * The layer fails with `ProviderError` when the locations are invalid.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class StorageConfig extends Context.Service<StorageConfig, {
  readonly locations: ReadonlyArray<LocationSettings>
  readonly backupDirectory: string | undefined
  readonly directory: string
  readonly apiOrigin: string
  readonly scanner: string
  readonly quotaBytes: number
  readonly uploadTtlMs: number
  readonly temporaryTtlMs: number
}>()("@envoyos/storage/StorageConfig") {
  static readonly layer = Layer.effect(
    StorageConfig,
    Effect.gen(function*() {
      const entries = yield* primaryLocations
      const backup = yield* Config.option(
        Config.schema(Schema.Literals(["r2", "s3", "filesystem"]), "BACKUP_PROVIDER")
      )
      const locations: Array<LocationSettings> = [...entries]

      if (Option.isSome(backup)) {
        if (entries.some((entry) => entry.id === "recovery")) return yield* invalid

        if (backup.value !== "filesystem") locations.push(yield* remote("recovery", backup.value))
      }

      const backupDirectory = Option.getOrUndefined(backup) === "filesystem"
        ? yield* Config.NonEmptyString("BACKUP_DIRECTORY")
        : undefined

      const domain = yield* Config.String("OS_DOMAIN").pipe(
        Config.orElse(() => Config.String("DOMAIN")),
        Config.withDefault("os.localhost")
      )
      const port = yield* Config.Port("HTTPS_PORT").pipe(Config.withDefault(443))

      return {
        locations,
        backupDirectory,
        directory: yield* Config.String("STORAGE_DIRECTORY").pipe(Config.withDefault("")),
        apiOrigin: "https://api." + domain + (port === 443 ? "" : ":" + port),
        scanner: yield* Config.String("SCAN_PROVIDER").pipe(Config.withDefault("")),
        quotaBytes: yield* Config.schema(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)), "STORAGE_QUOTA_BYTES")
          .pipe(Config.withDefault(10 * 1024 ** 3)),
        uploadTtlMs: yield* Config.schema(lifetime, "STORAGE_UPLOAD_TTL_MS").pipe(Config.withDefault(86_400_000)),
        temporaryTtlMs: yield* Config.schema(lifetime, "STORAGE_TEMPORARY_TTL_MS").pipe(
          Config.withDefault(86_400_000)
        )
      }
    })
  )
}

/**
 * The read-only source bucket (`BACKUP_OBJECT_*`) or the empty replacement bucket (`RESTORE_OBJECT_*`) of a physical
 * recovery rehearsal, with the live (`STORAGE_BUCKET`) and archive (`BACKUP_BUCKET`) bucket names it must not be.
 * Only the rehearsal reads these, so they are not part of `StorageConfig`.
 *
 * @internal
 */
export const recoveryBucketConfig = Effect.fnUntraced(function*(write: boolean) {
  const prefix = write ? "RESTORE_OBJECT_" : "BACKUP_OBJECT_"
  const region = yield* Config.String(prefix + "REGION").pipe(Config.withDefault(""))

  const location: LocationSettings = {
    id: "primary",
    endpoint: yield* Config.schema(httpsOrigin, prefix + "ENDPOINT"),
    bucket: yield* Config.schema(fileBucket, prefix + "BUCKET"),
    region: region || "auto",
    forcePathStyle: true,
    accessKeyId: yield* Config.Redacted(prefix + "ACCESS_KEY_ID"),
    secretAccessKey: yield* Config.Redacted(prefix + "SECRET_ACCESS_KEY")
  }

  return {
    location,
    archive: yield* Config.String("BACKUP_BUCKET").pipe(Config.withDefault("")),
    live: yield* Config.String("STORAGE_BUCKET").pipe(Config.withDefault("")),
    reader: yield* Config.String("BACKUP_OBJECT_BUCKET").pipe(Config.withDefault(""))
  }
})
