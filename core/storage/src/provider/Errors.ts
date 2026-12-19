/**
 * Translation of provider failures into storage error reasons.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { S3ServiceException } from "@aws-sdk/client-s3"
import { Effect, type PlatformError, Schema } from "effect"

/**
 * A storage failure with a provider-independent reason. `Exists` means a write-once key already holds an object.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class ProviderError extends Schema.TaggedError<ProviderError>()("ProviderError", {
  reason: Schema.Literals(["Missing", "Unavailable", "Invalid", "Denied", "Exists"])
}) {}

/**
 * A failed effect for invalid provider input or an unusable response.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export const invalid = Effect.failSync(() => new ProviderError({ reason: "Invalid" }))

/**
 * Maps S3 response status codes to storage failure reasons.
 *
 * @stability unstable
 * @category error handling
 * @since 0.0.1
 */
export const providerError = (cause: unknown) => {
  if (cause instanceof S3ServiceException) {
    const status = cause.$metadata.httpStatusCode

    if (status === 404 && cause.name !== "NoSuchBucket") return new ProviderError({ reason: "Missing" })
    if (status === 403 || status === 401) return new ProviderError({ reason: "Denied" })
    if (status === 400 || status === 416) return new ProviderError({ reason: "Invalid" })
    // A conditional write with `IfNoneMatch: "*"` answers 412 when the key is already taken.
    if (status === 412) return new ProviderError({ reason: "Exists" })
  }

  return new ProviderError({ reason: "Unavailable" })
}

/**
 * Runs an SDK request with an interruption signal and translates provider errors.
 *
 * @stability unstable
 * @category running
 * @since 0.0.1
 */
export const send = <A>(request: (signal: AbortSignal) => Promise<A>) =>
  Effect.tryPromise({ try: request, catch: providerError })

/**
 * Treats a missing object as a successful deletion while preserving other failures.
 *
 * @stability unstable
 * @category error handling
 * @since 0.0.1
 */
export const removed = (error: ProviderError) => error.reason === "Missing" ? Effect.void : Effect.fail(error)

/**
 * Maps a filesystem failure to a storage failure reason.
 *
 * @stability unstable
 * @category error handling
 * @since 0.0.1
 */
export const fileError = (error: PlatformError.PlatformError) =>
  new ProviderError({
    reason: error.reason._tag === "NotFound"
      ? "Missing"
      : error.reason._tag === "AlreadyExists"
      ? "Exists"
      : "Unavailable"
  })
