/**
 * Requests to fixed monitoring destinations, with response size, timeout and redirect limits.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Schema, Stream } from "effect"
import { FetchHttpClient, HttpClient, type HttpClientRequest } from "effect/http"

/**
 * A monitoring destination answered without a usable body. `Missing` means it returned 404, and `Unavailable` that it
 * returned another non-200 status or a body over 2 MiB.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class MonitoringError extends Schema.TaggedError<MonitoringError>()("MonitoringError", {
  reason: Schema.Literals(["Missing", "Unavailable"])
}) {}

/**
 * Sends one request and decodes its JSON body. Redirects are not followed, so no redirect can carry a monitoring
 * credential to a different host. The request is untraced and times out after 3 seconds.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const execute = Effect.fnUntraced(
  function*(request: HttpClientRequest.HttpClientRequest) {
    const client = HttpClient.withScope(yield* HttpClient.HttpClient)
    const response = yield* client.execute(request)

    if (response.status !== 200) {
      return yield* new MonitoringError({ reason: response.status === 404 ? "Missing" : "Unavailable" })
    }

    const chunks: Array<Uint8Array> = []
    let size = 0

    yield* Stream.runForEach(response.stream, (chunk) => {
      size += chunk.length

      if (size > 2 * 1024 * 1024) return Effect.fail(new MonitoringError({ reason: "Unavailable" }))

      chunks.push(chunk)

      return Effect.void
    })

    return yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Json))(Buffer.concat(chunks).toString())
  },
  Effect.scoped,
  Effect.provideService(HttpClient.TracerDisabledWhen, () => true),
  Effect.provideService(HttpClient.TracerPropagationEnabled, false),
  Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }),
  Effect.timeout("3 seconds")
)
