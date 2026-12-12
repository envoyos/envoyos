/**
 * Typed clients for browser applications.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { exampleGroup, system } from "@envoyos/api/Api"
import { workspaceGroup } from "@envoyos/api/Workspace"
import * as Effect from "effect/Effect"
import { FetchHttpClient, HttpClient } from "effect/http"
import * as HttpApi from "effect/http-api/HttpApi"
import * as HttpApiClient from "effect/http-api/HttpApiClient"

const credentials = (client: HttpClient.HttpClient) =>
  HttpClient.transformResponse(
    client,
    (response) => Effect.provideService(response, FetchHttpClient.RequestInit, { credentials: "include" })
  )

/**
 * Supply the central API origin to request protected system operations.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const systemClient = (baseUrl: string | URL) =>
  HttpApiClient.make(HttpApi.make("envoyos").add(system), { baseUrl, transformClient: credentials })

const examples = HttpApi.make("envoyos").add(exampleGroup("fixture"))

/**
 * Browser entry point. Use an absolute base URL ending in the application ID or its same-origin proxy prefix.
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
export const workspaceClient = (baseUrl: string | URL) =>
  HttpApiClient.make(HttpApi.make("envoyos").add(workspaceGroup("workspace")), {
    baseUrl,
    transformClient: credentials
  }).pipe(Effect.map(({ workspace }) => workspace))
