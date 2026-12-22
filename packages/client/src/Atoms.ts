/**
 * Typed operator client for the central API host. Every request shares one transport per registry, so the rule that
 * a 401 ends the session lives here instead of in each query.
 * @stability unstable
 * @since 0.0.1
 */
import { agents } from "@envoyos/api/Agents"
import { system } from "@envoyos/api/Api"
import { dashboard } from "@envoyos/api/Dashboard"
import { events } from "@envoyos/api/Events"
import { installations } from "@envoyos/api/Installations"
import { integrations } from "@envoyos/api/Integrations"
import { intelligence } from "@envoyos/api/Intelligence"
import { machines } from "@envoyos/api/Machines"
import { mcp } from "@envoyos/api/Mcp"
import { notifications } from "@envoyos/api/Notifications"
import { recovery } from "@envoyos/api/Recovery"
import { schedules } from "@envoyos/api/Schedules"
import { telemetry } from "@envoyos/api/Telemetry"
import { webhooks } from "@envoyos/api/Webhooks"
import { execution } from "@envoyos/api/Workflows"
import { workspaceMaintenance } from "@envoyos/api/Workspace"
import { Effect, Layer, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"
import { HttpApi } from "effect/http-api"
import { Atom, AtomHttpApi } from "effect/reactivity"

import { authenticated, credentials } from "./Client.ts"
import { layerFetch } from "./Endpoint.ts"

/**
 * Every group the operator client calls, as one API. A preview serves the same definition in the page.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const EnvoyosApi = HttpApi.make("workspace").add(
  system,
  dashboard,
  execution,
  events,
  schedules,
  machines,
  notifications,
  agents,
  installations,
  integrations,
  intelligence,
  mcp,
  workspaceMaintenance,
  recovery,
  webhooks,
  telemetry
)

/**
 * Where the operator client sends requests. `Live` reaches the central API at `origin`. `onUnauthorized` runs once for
 * each 401 response, before the typed failure reaches the caller; Console passes the grant's revoke, and without it a
 * 401 stays an ordinary typed failure. `observe` wraps the transport, for example to time requests for browser
 * telemetry.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface LiveConnection {
  readonly _tag: "Live"
  readonly origin: string
  readonly csrf?: string
  readonly onUnauthorized?: () => void
  readonly observe?: (client: HttpClient.HttpClient) => HttpClient.HttpClient
}

/**
 * A connection served inside the page. Requests go to `fetch` under `previewOrigin` and never reach the network or
 * `globalThis.fetch`. `onUnauthorized` behaves as on a live connection, so a simulated signed-out session ends the
 * preview session the same way.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface PreviewConnection {
  readonly _tag: "Preview"
  readonly fetch: typeof globalThis.fetch
  readonly onUnauthorized?: () => void
}

/**
 * A live or preview connection.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ApiConnection = LiveConnection | PreviewConnection

/**
 * The origin preview requests carry. It is reserved (RFC 2606), so a request that escaped the preview fetch could not
 * resolve.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const previewOrigin = "http://preview.invalid"

/**
 * The origin a connection's requests carry, for code that builds URLs beside the typed client, such as the live
 * stream.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const connectionOrigin = (connection: ApiConnection) =>
  connection._tag === "Live" ? connection.origin : previewOrigin

/**
 * Set once on the browser registry before mounting any protected queries.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const apiConnectionAtom = Atom.make<ApiConnection | null>(null).pipe(Atom.keepAlive)

/**
 * A protected query ran before `apiConnectionAtom` was set. The client layer cannot fail, so this reaches the caller
 * as a defect. Set the connection before mounting any protected query.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class ApiConnectionError extends Schema.TaggedError<ApiConnectionError>(
  "@envoyos/client/Atoms/ApiConnectionError"
)("ApiConnectionError", { reason: Schema.Literal("Missing") }) {}

/**
 * The API definition is shared. The origin and session proof belong to one registry.
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class EnvoyosApiClient extends AtomHttpApi.Service<EnvoyosApiClient>()("@envoyos/client/EnvoyosApiClient", {
  api: EnvoyosApi,
  httpClient: (get) => {
    const connection = get(apiConnectionAtom)
    if (!connection) {
      return Layer.effect(HttpClient.HttpClient, Effect.die(new ApiConnectionError({ reason: "Missing" })))
    }

    const { onUnauthorized } = connection
    const signOut = (client: HttpClient.HttpClient) =>
      HttpClient.tap(
        client,
        (response) => response.status === 401 && onUnauthorized ? Effect.sync(onUnauthorized) : Effect.void
      )

    if (connection._tag === "Preview") {
      return Layer.effect(
        HttpClient.HttpClient,
        Effect.map(
          HttpClient.HttpClient,
          (client) => signOut(HttpClient.mapRequest(client, HttpClientRequest.prependUrl(previewOrigin)))
        )
      ).pipe(Layer.provide(layerFetch(connection.fetch)))
    }

    const authenticate = connection.csrf ? authenticated(connection.csrf) : credentials
    const { observe = (client: HttpClient.HttpClient) => client } = connection

    return Layer.effect(
      HttpClient.HttpClient,
      Effect.map(HttpClient.HttpClient, (client) =>
        observe(
          signOut(authenticate(client).pipe(HttpClient.mapRequest(HttpClientRequest.prependUrl(connection.origin))))
        ))
    ).pipe(Layer.provide(FetchHttpClient.layer))
  }
}) {}
