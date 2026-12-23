/**
 * The launch read for Home, Console and app shells. It uses only the HTTP client, so a first screen can decode its
 * bootstrap without the typed endpoint client.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"

import { Forbidden, RateLimited, StaleRelease, Unauthorized, Unavailable } from "./Errors.ts"

/**
 * Distinguish a session transition from a policy decision or temporary failure.
 * Supply a schema from bootstrapSchema and the trusted application URL. `pending` is an early request the page
 * started while it loaded. When it yields `null`, this fetches the URL itself. A body that is not JSON or does not
 * decode is a `StaleRelease`: reload to pick up the matching release. A network failure or a 10-second timeout is `Unavailable`.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const bootstrap = Effect.fn("Bootstrap.bootstrap")(
  function*<S extends Schema.Decoder<unknown>>(
    schema: S,
    url: string,
    pending?: Effect.Effect<Response | null>
  ) {
    const request = HttpClientRequest.get(url)
    const early = pending ? yield* pending : null
    const response = early
      ? HttpClientResponse.fromWeb(request, early)
      : yield* HttpClient.execute(request).pipe(
        Effect.provideService(FetchHttpClient.RequestInit, {
          credentials: "include",
          redirect: "error",
          cache: "no-store"
        })
      )

    if (response.status === 401) return yield* new Unauthorized({})
    if (response.status === 403) return yield* new Forbidden({})
    if (response.status === 409) return yield* new StaleRelease({})
    if (response.status === 429) {
      const seconds = Number(response.headers["retry-after"])
      const retryAfter = Number.isSafeInteger(seconds) && seconds >= 1 && seconds <= 3600 ? { retryAfter: seconds } : {}

      return yield* new RateLimited(retryAfter)
    }
    if (response.status < 200 || response.status >= 300) return yield* new Unavailable({})

    // A body that is not JSON comes from another release, like one that does not decode. A failed read is an outage.
    const text = yield* response.text

    return yield* Schema.decodeUnknownEffect(Schema.fromJsonString(schema))(text).pipe(
      Effect.mapError(() => new StaleRelease({}))
    )
  },
  Effect.timeout("10 seconds"),
  Effect.catchTags({
    HttpClientError: () => Effect.fail(new Unavailable({})),
    TimeoutError: () => Effect.fail(new Unavailable({}))
  })
)
