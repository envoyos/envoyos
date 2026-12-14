/**
 * Typed app HTTP client. Supply FetchHttpClient.layer at the runtime boundary.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"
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
