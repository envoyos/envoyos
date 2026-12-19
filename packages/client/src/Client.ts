/**
 * Typed clients for browser applications.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { exampleGroup } from "@envoyos/api/Api"
import { workspaceGroup } from "@envoyos/api/Workspace"
import { credentials } from "@envoyos/sdk/Client"
import * as Effect from "effect/Effect"
import { HttpClient, HttpClientRequest } from "effect/http"
import * as HttpApi from "effect/http-api/HttpApi"
import * as HttpApiClient from "effect/http-api/HttpApiClient"

const examples = HttpApi.make("workspace").add(exampleGroup("fixture"))

/**
 * Fixture browser entry point. Use an absolute base URL ending in the application ID or its same-origin proxy prefix.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const makeClient = (baseUrl: string | URL) =>
  HttpApiClient.make(examples, { baseUrl, transformClient: credentials }).pipe(Effect.map(({ fixture }) => fixture))

/**
 * Reads settings and searches through the authenticated application prefix.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const workspaceClient = (baseUrl: string | URL, csrf?: string) =>
  HttpApiClient.make(HttpApi.make("workspace").add(workspaceGroup("workspace")), {
    baseUrl,
    transformClient: csrf ? authenticated(csrf) : credentials
  }).pipe(Effect.map(({ workspace }) => workspace))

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
