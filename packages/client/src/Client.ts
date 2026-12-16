/**
 * Typed clients for browser applications.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { agents, forApplication as agentGroup } from "@envoyos/api/Agents"
import { exampleGroup, sessionGroup, system } from "@envoyos/api/Api"
import { forApplication, integrations } from "@envoyos/api/Integrations"
import { applicationAI, intelligence } from "@envoyos/api/Intelligence"
import { mcp } from "@envoyos/api/Mcp"
import { pushGroup } from "@envoyos/api/Notifications"
import { recovery } from "@envoyos/api/Recovery"
import { telemetry } from "@envoyos/api/Telemetry"
import { workspaceGroup } from "@envoyos/api/Workspace"
import * as Effect from "effect/Effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"
import * as HttpApi from "effect/http-api/HttpApi"
import * as HttpApiClient from "effect/http-api/HttpApiClient"

/**
 * Include the host-scoped browser cookie on cross-origin API calls.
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
 * Supply the central API origin to request protected system operations.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const systemClient = (baseUrl: string | URL) =>
  HttpApiClient.make(HttpApi.make("workspace").add(system), { baseUrl, transformClient: credentials })

/**
 * Resolve the current principal and CSRF proof at an application or system prefix.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const sessionClient = (baseUrl: string | URL) =>
  HttpApiClient.make(HttpApi.make("workspace").add(sessionGroup("app")), { baseUrl, transformClient: credentials })
    .pipe(Effect.map(({ app }) => app))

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

/**
 * Binds registration requests to the browser's session and CSRF token.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const pushClient = (baseUrl: string | URL, csrf: string) =>
  HttpApiClient.make(HttpApi.make("workspace").add(pushGroup("push")), {
    baseUrl,
    transformClient: authenticated(csrf)
  }).pipe(Effect.map(({ push }) => push))

/**
 * Use the app's central API prefix or its same-origin proxy prefix for granted operations.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const integrationClient = (baseUrl: string | URL, csrf: string) =>
  HttpApiClient.make(HttpApi.make("workspace").add(forApplication("app")), {
    baseUrl,
    transformClient: authenticated(csrf)
  }).pipe(Effect.map(({ app }) => app))

/**
 * The owner client uses the central API origin and system session for connection changes and approvals.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const connectionClient = (baseUrl: string | URL, csrf: string) =>
  HttpApiClient.make(HttpApi.make("workspace").add(integrations), {
    baseUrl,
    transformClient: authenticated(csrf)
  }).pipe(Effect.map(({ integrations }) => integrations))

/**
 * Generate text, stream, search and control delegated runs under the app cookie and CSRF proof.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const intelligenceClient = (baseUrl: string | URL, csrf: string) =>
  HttpApiClient.make(HttpApi.make("workspace").add(applicationAI("ai"), agentGroup("agents")), {
    baseUrl,
    transformClient: authenticated(csrf)
  })

/**
 * Call assigned roles through the current application's authenticated origin.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const applicationModels = (baseUrl: string | URL, csrf: string) =>
  intelligenceClient(baseUrl, csrf).pipe(Effect.map(({ ai }) => {
    type Request = Parameters<typeof ai.generate>[0]["payload"]
    type Task = Omit<Request, "profile" | "prompt" | "key"> & { role: string; input: string; key?: string }
    const payload = ({ role, input, key, ...options }: Task): Request => ({
      ...options,
      profile: role,
      prompt: input,
      key: key ?? crypto.randomUUID()
    })
    return {
      generate: (task: Task) => ai.generate({ payload: payload(task) }),
      stream: (task: Task) => ai.stream({ payload: payload(task) })
    }
  }))

/**
 * Use the system session at the API origin to administer profiles, agents and MCP clients.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const intelligenceAdmin = (baseUrl: string | URL, csrf: string) =>
  HttpApiClient.make(HttpApi.make("workspace").add(intelligence, agents, mcp), {
    baseUrl,
    transformClient: authenticated(csrf)
  })

/**
 * Read operational summaries and manage incidents with a verified owner session.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const telemetryClient = (baseUrl: string | URL, csrf: string) =>
  HttpApiClient.make(HttpApi.make("workspace").add(telemetry), {
    baseUrl,
    transformClient: authenticated(csrf)
  }).pipe(Effect.map(({ telemetry }) => telemetry))

/**
 * Read protected recovery evidence using an enrolled system owner session.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const recoveryClient = (baseUrl: string | URL, csrf: string) =>
  HttpApiClient.make(HttpApi.make("workspace").add(recovery), {
    baseUrl,
    transformClient: authenticated(csrf)
  }).pipe(Effect.map(({ recovery }) => recovery))

export { SystemBootstrap } from "@envoyos/api/Dashboard"
