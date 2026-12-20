/**
 * Typed clients for browser applications.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { workspaceGroup } from "@envoyos/api/Workspace"
import { credentials } from "@envoyos/sdk/Client"
import { HttpClient, HttpClientRequest } from "effect/http"
import * as HttpApiClient from "effect/http-api/HttpApiClient"

/**
 * Reads settings and searches through the authenticated application prefix.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const workspaceClient = (baseUrl: string | URL, csrf?: string) =>
  HttpApiClient.fromGroup(workspaceGroup("workspace"), {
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

export { credentials } from "@envoyos/sdk/Client"
