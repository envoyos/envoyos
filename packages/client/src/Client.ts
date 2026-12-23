/**
 * Typed clients for browser applications.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { workspaceGroup } from "@envoyos/api/Settings"
import { credentials } from "@envoyos/sdk/Credentials"
import { HttpClient, HttpClientRequest } from "effect/http"

import * as Endpoint from "./Endpoint.ts"

/**
 * Reads settings and searches through the authenticated application prefix. The callers come from
 * `@envoyos/client/Endpoint`, so a screen that reads its settings does not load `HttpApiClient`. Requires an
 * `HttpClient`.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const workspaceClient = (baseUrl: string | URL, csrf?: string) =>
  Endpoint.group(workspaceGroup("workspace"), {
    baseUrl,
    transformClient: csrf ? authenticated(csrf) : credentials
  })

/**
 * Send browser credentials and the current grant proof to a trusted API origin.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const authenticated = (csrf: string) => (client: HttpClient.HttpClient) =>
  HttpClient.mapRequest(
    credentials(client),
    (request) => HttpClientRequest.setHeader(request, "x-csrf", csrf)
  )

export { credentials } from "@envoyos/sdk/Credentials"
