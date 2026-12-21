/**
 * Typed app HTTP client. Supply FetchHttpClient.layer at the runtime boundary.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"
import { FetchHttpClient, HttpClient } from "effect/http"
import { HttpApi, HttpApiClient, HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { Forbidden, PayloadTooLarge, RateLimited, Unauthorized, Unavailable } from "./Errors.ts"
import { Session } from "./Session.ts"

/**
 * Read the signed-in actor from the server that owns the current grant. A guest without a grant for the app fails
 * `Forbidden` and stays signed in.
 * @stability unstable
 * @category endpoints
 * @since 0.0.1
 */
export const sessionEndpoint = HttpApiEndpoint.get("session", "/session", {
  success: Session,
  error: [Unauthorized, Forbidden, PayloadTooLarge, RateLimited, Unavailable]
}).annotate(OpenApi.Summary, "Read the current app session and CSRF proof")

/**
 * Mount only the session endpoint under a group chosen by the caller.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const sessionGroup = <const Id extends string>(id: Id) => HttpApiGroup.make(id).add(sessionEndpoint)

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
