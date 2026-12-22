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

const api = HttpApi.make("workspace").add(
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
 * Set once on the browser registry before mounting any protected queries. `onUnauthorized` runs once for each 401
 * response, before the typed failure reaches the caller. Console passes the grant's revoke. Without it a 401 stays
 * an ordinary typed failure. `observe` wraps the transport, for example to time requests for browser telemetry.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const apiConnectionAtom = Atom.make<
  {
    readonly origin: string
    readonly csrf?: string
    readonly onUnauthorized?: () => void
    readonly observe?: (client: HttpClient.HttpClient) => HttpClient.HttpClient
  } | null
>(null).pipe(Atom.keepAlive)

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
  api,
  httpClient: (get) => {
    const connection = get(apiConnectionAtom)
    if (!connection) {
      return Layer.effect(HttpClient.HttpClient, Effect.die(new ApiConnectionError({ reason: "Missing" })))
    }

    const authenticate = connection.csrf ? authenticated(connection.csrf) : credentials
    const { onUnauthorized, observe = (client: HttpClient.HttpClient) => client } = connection

    return Layer.effect(
      HttpClient.HttpClient,
      Effect.map(HttpClient.HttpClient, (client) =>
        observe(
          authenticate(client).pipe(
            HttpClient.mapRequest(HttpClientRequest.prependUrl(connection.origin)),
            HttpClient.tap((response) =>
              response.status === 401 && onUnauthorized ? Effect.sync(onUnauthorized) : Effect.void
            )
          )
        ))
    ).pipe(Layer.provide(FetchHttpClient.layer))
  }
}) {}
