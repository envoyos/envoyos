/**
 * Authenticated HTTPS calls for the worker CLI.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, type Redacted, Schema } from "effect"
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"

/**
 * A failure safe to report without the original request or signed URL.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class WorkerError extends Schema.TaggedError<WorkerError>()("WorkerError", {
  reason: Schema.Literals([
    "Unauthorized",
    "Denied",
    "Unavailable",
    "InvalidResponse",
    "InvalidCredential",
    "FileExists",
    "PairExpired",
    "Refused",
    "InvalidImage",
    "LeaseLost"
  ])
}) {
  override get message() {
    return this.reason
  }
}

/**
 * Decodes a bounded control request without forwarding device credentials to object storage.
 *
 * @stability unstable
 * @category requests
 * @since 0.0.1
 */
export const post = Effect.fnUntraced(
  function*<A extends Schema.Constraint & { DecodingServices: never }>(
    url: string,
    payload: unknown,
    schema: A,
    token?: Redacted.Redacted<string>
  ) {
    const request = HttpClientRequest.post(url).pipe(HttpClientRequest.bodyJsonUnsafe(payload))
    const response = yield* HttpClient.execute(token ? HttpClientRequest.bearerToken(request, token) : request)
      .pipe(Effect.mapError(() => new WorkerError({ reason: "Unavailable" })))
    if (response.status !== 200) {
      // Release the connection, then tell a refusal apart from an outage. Only an outage is worth another try.
      yield* Effect.ignore(response.arrayBuffer)

      const { status } = response
      return yield* new WorkerError({
        reason: status === 401
          ? "Unauthorized"
          : status === 403
          ? "Denied"
          : status >= 400 && status < 500 && status !== 408 && status !== 429
          ? "Refused"
          : "Unavailable"
      })
    }

    return yield* HttpClientResponse.schemaBodyJson(schema)(response).pipe(
      Effect.mapError(() => new WorkerError({ reason: "InvalidResponse" }))
    )
  },
  Effect.timeout("10 seconds"),
  Effect.catchTag("TimeoutError", () => Effect.fail(new WorkerError({ reason: "Unavailable" })))
)
