/**
 * Typed operator client for the central API host.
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
import { inbox } from "@envoyos/api/Notifications"
import { recovery } from "@envoyos/api/Recovery"
import { schedules } from "@envoyos/api/Schedules"
import { telemetry } from "@envoyos/api/Telemetry"
import { webhooks } from "@envoyos/api/Webhooks"
import { operations } from "@envoyos/api/Workflows"
import { maintenance } from "@envoyos/api/Workspace"
import { Effect, Layer } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"
import { HttpApi } from "effect/http-api"
import { Atom, AtomHttpApi } from "effect/reactivity"

import { authenticated, credentials } from "./Client.ts"

const api = HttpApi.make("workspace").add(
  system,
  dashboard,
  operations,
  events,
  schedules,
  machines,
  inbox,
  agents,
  installations,
  integrations,
  intelligence,
  mcp,
  maintenance,
  recovery,
  webhooks,
  telemetry
)

/**
 * Set once on the browser registry before mounting any protected queries.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const apiConnectionAtom = Atom.make<{ readonly origin: string; readonly csrf?: string } | null>(null).pipe(
  Atom.keepAlive
)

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
    if (!connection) return Layer.effect(HttpClient.HttpClient, Effect.die("Missing API connection"))
    const authenticate = connection.csrf ? authenticated(connection.csrf) : credentials

    return Layer.effect(
      HttpClient.HttpClient,
      Effect.map(
        HttpClient.HttpClient,
        (client) => authenticate(client).pipe(HttpClient.mapRequest(HttpClientRequest.prependUrl(connection.origin)))
      )
    ).pipe(Layer.provide(FetchHttpClient.layer))
  }
}) {}
