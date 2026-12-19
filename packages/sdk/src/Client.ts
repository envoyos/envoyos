/**
 * Typed app HTTP client. Supply FetchHttpClient.layer at the runtime boundary.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import { HttpApi, HttpApiClient } from "effect/http-api"

import { Forbidden, RateLimited, StaleRelease, Unauthorized, Unavailable } from "./Errors.ts"
import { sessionGroup } from "./Session.ts"

const api = HttpApi.make("application").add(sessionGroup("app"))

/**
 * Include the browser cookie only when calling a trusted platform origin.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const credentials = (client: HttpClient.HttpClient) =>
  HttpClient.transformResponse(
    client,
    (response) => Effect.provideService(response, FetchHttpClient.RequestInit, { credentials: "include" })
  )

/**
 * Resolve the current app session. The base URL includes the app prefix.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const session = Effect.fn("Client.session")(function*(baseUrl: string | URL) {
  const client = yield* HttpApiClient.make(api, { baseUrl, transformClient: credentials })

  return yield* client.app.session()
})

/**
 * Distinguish a session transition from a policy decision or temporary failure.
 * Supply a schema from bootstrapSchema and the trusted application URL. `pending` is an early request the page
 * started while it loaded. When it yields `null`, this fetches the URL itself. A body that does not decode is a
 * `StaleRelease`: reload to pick up the matching release. A network failure or a 10-second timeout is `Unavailable`.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const bootstrap = Effect.fn("Client.bootstrap")(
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

    const body = yield* response.json

    return yield* Schema.decodeUnknownEffect(schema)(body).pipe(Effect.mapError(() => new StaleRelease({})))
  },
  Effect.timeout("10 seconds"),
  Effect.catchTags({
    HttpClientError: () => Effect.fail(new Unavailable({})),
    TimeoutError: () => Effect.fail(new Unavailable({}))
  })
)
