/**
 * Private bucket configurations and scoped S3 clients.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { S3Client } from "@aws-sdk/client-s3"
import { Config, Effect, FileSystem, Option, Redacted, Schema } from "effect"

import { invalid, ProviderError } from "./Errors.ts"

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

type Settings = typeof file.Type[number] & { readonly publicEndpoint?: string }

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

const configuration = Effect.gen(function*() {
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

const client = (settings: Settings, endpoint: string) =>
  Effect.acquireRelease(
    Effect.sync(() => new S3Client({
      endpoint,
      region: settings.region,
      credentials: {
        accessKeyId: Redacted.value(settings.accessKeyId),
        secretAccessKey: Redacted.value(settings.secretAccessKey)
      },
      forcePathStyle: settings.forcePathStyle,
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
      requestHandler: { connectionTimeout: 5000, socketTimeout: 30000, throwOnRequestTimeout: true },
      // Writes are conditional (`IfNoneMatch: "*"`) or idempotent parts, and the SDK never retries a streamed body.
      maxAttempts: 3
    })),
    (s3) => Effect.sync(() => s3.destroy())
  )

const open = Effect.fnUntraced(function*(settings: Settings) {
  const s3 = yield* client(settings, settings.endpoint)
  const origin = new URL(settings.publicEndpoint ?? settings.endpoint)
  const signer = origin.origin === settings.endpoint ? s3 : yield* client(settings, origin.origin)

  if (!settings.forcePathStyle) origin.hostname = settings.bucket + "." + origin.hostname

  return {
    id: settings.id,
    endpoint: settings.endpoint,
    origin: origin.origin,
    s3,
    signer,
    bucket: settings.bucket,
    prefix: settings.id + "/"
  }
})

/**
 * Opens scoped storage clients and signers for the configured locations.
 *
 * @stability unstable
 * @category resource management
 * @since 0.0.1
 */
export const locations = Effect.gen(function*() {
  const entries = yield* configuration
  const backup = yield* Config.option(
    Config.schema(Schema.Literals(["r2", "s3", "filesystem"]), "BACKUP_PROVIDER")
  )
  const settings: Array<Settings> = [...entries]

  if (Option.isSome(backup)) {
    if (entries.some((entry) => entry.id === "recovery")) return yield* invalid

    if (backup.value !== "filesystem") settings.push(yield* remote("recovery", backup.value))
  }

  const clients = yield* Effect.forEach(settings, open)

  return { clients, filesystem: Option.getOrUndefined(backup) === "filesystem" }
})

/**
 * A bucket, object prefix, origin and clients for one configured location.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Location = Effect.Success<ReturnType<typeof open>>

/**
 * A lookup that validates the requested location and object key.
 *
 * @stability unstable
 * @category protocols
 * @since 0.0.1
 */
export type Resolve = (id: string, key: string) => Effect.Effect<Location, ProviderError>

/** @internal */
export const recoveryLocation = Effect.fnUntraced(function*(write: boolean) {
  const prefix = write ? "RESTORE_OBJECT_" : "BACKUP_OBJECT_"
  const region = yield* Config.String(prefix + "REGION").pipe(Config.withDefault(""))

  return yield* open({
    id: "primary",
    endpoint: yield* Config.schema(httpsOrigin, prefix + "ENDPOINT"),
    bucket: yield* Config.schema(fileBucket, prefix + "BUCKET"),
    region: region || "auto",
    forcePathStyle: true,
    accessKeyId: yield* Config.Redacted(prefix + "ACCESS_KEY_ID"),
    secretAccessKey: yield* Config.Redacted(prefix + "SECRET_ACCESS_KEY")
  })
})
