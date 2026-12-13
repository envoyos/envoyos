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

const file = Schema.fromJsonString(Schema.NonEmptyArray(Schema.Struct({
  id: Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9_-]{0,62}$/)),
  endpoint: httpsOrigin,
  bucket: Schema.String.check(Schema.isPattern(/^(?!.*\.\.)(?![0-9.]+$)[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/)),
  region: Schema.String.check(Schema.isPattern(/^[a-z0-9-]+$/)),
  forcePathStyle: Schema.Boolean,
  accessKeyId: Schema.RedactedFromValue(Schema.NonEmptyString, { disallowEncode: true }),
  secretAccessKey: Schema.RedactedFromValue(Schema.NonEmptyString, { disallowEncode: true })
})))

type Settings = typeof file.Type[number] & { readonly publicEndpoint?: string }

const configuration = Effect.gen(function*() {
  const path = yield* Config.option(Config.String("ENVOYOS_STORAGE_FILE"))

  if (Option.isSome(path)) {
    const fs = yield* FileSystem.FileSystem
    const entries = yield* fs.readFileString(path.value).pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(file)),
      Effect.mapError(() => new ProviderError({ reason: "Invalid" }))
    )

    if (new Set(entries.map((entry) => entry.id)).size !== entries.length) return yield* invalid
    if (entries.some((entry) => !entry.forcePathStyle && entry.bucket.includes("."))) return yield* invalid
    return entries
  }

  const secret = yield* Config.option(Config.Redacted("ENVOYOS_S3_SECRET"))
  if (Option.isNone(secret)) return []
  if (Redacted.value(secret.value).length === 0) return yield* invalid

  const port = yield* Config.option(Config.Port("ENVOYOS_S3_PORT"))
  const https = yield* Config.option(Config.Port("ENVOYOS_HTTPS_PORT"))
  const endpoint = Option.isSome(port) ? "http://127.0.0.1:" + port.value : "http://seaweedfs:8333"
  const publicEndpoint = yield* Config.schema(httpsOrigin, "ENVOYOS_S3_PUBLIC_ORIGIN").pipe(
    Config.withDefault(Option.isSome(https) ? "https://storage.envoyos.localhost:" + https.value : endpoint)
  )

  return ["primary", "archive"].map((id) => ({
    id,
    endpoint,
    publicEndpoint,
    bucket: "envoyos",
    region: "us-east-1",
    forcePathStyle: true,
    accessKeyId: Redacted.make("envoyos"),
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
      maxAttempts: 1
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
export const locations = Effect.flatMap(configuration, (entries) => Effect.forEach(entries, open))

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
