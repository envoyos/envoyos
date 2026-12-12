import { S3ServiceException } from "@aws-sdk/client-s3"
import { Effect, Schema } from "effect"

export class ProviderError extends Schema.TaggedError<ProviderError>()("ProviderError", {
  reason: Schema.Literals(["Missing", "Unavailable", "Invalid", "Denied"])
}) {}

export const invalid = Effect.fail(new ProviderError({ reason: "Invalid" }))

export const providerError = (cause: unknown) => {
  if (cause instanceof S3ServiceException) {
    const status = cause.$metadata.httpStatusCode

    if (status === 404 && cause.name !== "NoSuchBucket") return new ProviderError({ reason: "Missing" })
    if (status === 403 || status === 401) return new ProviderError({ reason: "Denied" })
    if (status === 400 || status === 416) return new ProviderError({ reason: "Invalid" })
  }

  return new ProviderError({ reason: "Unavailable" })
}

export const send = <A>(request: (signal: AbortSignal) => Promise<A>) =>
  Effect.tryPromise({ try: request, catch: providerError })

export const removed = (error: ProviderError) => error.reason === "Missing" ? Effect.void : Effect.fail(error)
