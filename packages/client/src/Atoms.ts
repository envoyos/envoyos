/**
 * Typed operator client for the central API host. Every request shares the registry's `Connection` transport, so the
 * rule that a 401 ends the session lives there instead of in each query.
 * @stability unstable
 * @since 0.0.1
 */
import { agents } from "@envoyos/api/Agents"
import { system } from "@envoyos/api/Api"
import { systemConfirm } from "@envoyos/api/Confirm"
import { dashboard } from "@envoyos/api/Dashboard"
import { events } from "@envoyos/api/Events"
import { installations } from "@envoyos/api/Installations"
import { integrations } from "@envoyos/api/Integrations"
import { intelligence } from "@envoyos/api/Intelligence"
import { machines } from "@envoyos/api/Machines"
import { mcp } from "@envoyos/api/Mcp"
import { notifications } from "@envoyos/api/Notifications"
import { overview } from "@envoyos/api/Overview"
import { recovery } from "@envoyos/api/Recovery"
import { schedules } from "@envoyos/api/Schedules"
import { telemetry } from "@envoyos/api/Telemetry"
import { webhooks } from "@envoyos/api/Webhooks"
import { execution } from "@envoyos/api/Workflows"
import { workspaceMaintenance } from "@envoyos/api/Workspace"
import { HttpApi } from "effect/http-api"
import { AtomHttpApi } from "effect/reactivity"

import * as Connection from "./Connection.ts"

/**
 * Every group the operator client calls, as one API. A preview serves the same definition in the page.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const EnvoyosApi = HttpApi.make("workspace").add(
  system,
  dashboard,
  overview,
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
  telemetry,
  systemConfirm
)

/**
 * The API definition is shared. The origin and session proof belong to one registry.
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class EnvoyosApiClient extends AtomHttpApi.Service<EnvoyosApiClient>()("@envoyos/client/EnvoyosApiClient", {
  api: EnvoyosApi,
  httpClient: (get) => Connection.layer(get(Connection.apiConnectionAtom), get.registry)
}) {}
