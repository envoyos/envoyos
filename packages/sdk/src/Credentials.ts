/**
 * Browser credentials for calls to a trusted platform origin. It holds no API definition, so a screen that only sends
 * requests does not load `HttpApiClient`.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"
import { FetchHttpClient, HttpClient } from "effect/http"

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
