/**
 * Typed app HTTP client. Supply FetchHttpClient.layer at the runtime boundary.
 * @stability unstable
 * @since 0.0.1
 */
import { Clock, Effect, Predicate, Schema } from "effect"
import { FetchHttpClient, HttpClient } from "effect/http"
import { HttpApi, HttpApiClient } from "effect/http-api"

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
export const session = Effect.fn("App.session")(function*(baseUrl: string | URL) {
  const client = yield* HttpApiClient.make(api, { baseUrl, transformClient: credentials })

  return yield* client.app.session()
})

/**
 * Distinguish a session transition from a policy decision or temporary failure.
 * Supply a schema from bootstrapSchema and the trusted application URL.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const bootstrap = Effect.fn("App.bootstrap")(
  function*<S extends Schema.Decoder<unknown>>(
    schema: S,
    url: string,
    pending?: Promise<Response | null>
  ) {
    const response = yield* Effect.tryPromise((signal) =>
      pending ?? fetch(url, {
        credentials: "include",
        redirect: "error",
        cache: "no-store",
        signal
      })
    )
    if (response?.status === 401) return yield* Effect.fail({ _tag: "Unauthorized" } as const)
    if (response?.status === 403) return yield* Effect.fail({ _tag: "Forbidden" } as const)
    if (response?.status === 409) return yield* Effect.fail({ _tag: "StaleRelease" } as const)
    if (response?.status === 429) {
      const seconds = Number(response.headers.get("Retry-After"))
      const retryAt = Number.isSafeInteger(seconds) && seconds > 0 && seconds <= 60
        ? (yield* Clock.currentTimeMillis) + seconds * 1000
        : undefined

      return yield* Effect.fail({ _tag: "RateLimited", retryAt } as const)
    }
    if (!response?.ok) return yield* Effect.fail({ _tag: "Unavailable" } as const)

    const body: unknown = yield* Effect.tryPromise(() => response.json())
    if (Predicate.isObject(body) && "version" in body && body.version !== 1) {
      return yield* Effect.fail({ _tag: "StaleRelease" } as const)
    }
    return yield* Schema.decodeUnknownEffect(schema)(body)
  },
  Effect.timeout("10 seconds"),
  Effect.mapError((error) => {
    if (
      error._tag === "Unauthorized" || error._tag === "Forbidden" || error._tag === "StaleRelease" ||
      error._tag === "RateLimited"
    ) return error
    return { _tag: "Unavailable" } as const
  })
)
