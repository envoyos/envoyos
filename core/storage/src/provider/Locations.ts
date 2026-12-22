/**
 * Private bucket configurations and scoped S3 clients.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { S3Client } from "@aws-sdk/client-s3"
import { Effect, Redacted } from "effect"

import { type LocationSettings, recoveryBucketConfig, StorageConfig } from "../StorageConfig.ts"
import type { ProviderError } from "./Errors.ts"

const client = (settings: LocationSettings, endpoint: string) =>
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

const open = Effect.fnUntraced(function*(settings: LocationSettings) {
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
  const config = yield* StorageConfig
  const clients = yield* Effect.forEach(config.locations, open)

  return { clients, backupDirectory: config.backupDirectory }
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

/**
 * Opens the configured recovery bucket and returns its client with the bucket names it must not overlap.
 * @internal
 */
export const recoveryLocation = Effect.fnUntraced(function*(write: boolean) {
  const { location, ...buckets } = yield* recoveryBucketConfig(write)

  return { ...yield* open(location), ...buckets }
})
