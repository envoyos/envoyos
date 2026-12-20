/**
 * API role assembly and Scalar documentation.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { system } from "@envoyos/api/Api"
import { platformVersion } from "@envoyos/protocol/Version"
import { Layer } from "effect"
import { HttpApi, HttpApiBuilder, HttpApiScalar, OpenApi } from "effect/http-api"

import type { ServerConfig } from "../config/ServerConfig.ts"
import { agentRoutes, applicationAgents } from "../modules/agents/Http.ts"
import { applicationIntelligence, intelligenceRoutes } from "../modules/ai/Http.ts"
import { eventRoutes } from "../modules/events/Http.ts"
import { fixtureRoutes, productSession } from "../modules/fixtures/http.ts"
import { reads } from "../modules/fixtures/Reads.ts"
import { accountRoutes, ceremonyRoutes, domainRoutes } from "../modules/identity/Ceremony.ts"
import { deviceRoutes } from "../modules/identity/Devices.ts"
import { installedRoutes } from "../modules/identity/Installed.ts"
import { ownerAccountRoutes } from "../modules/identity/Owner.ts"
import { shareRoutes } from "../modules/identity/Shares.ts"
import { applicationIntegrations, integrationRoutes } from "../modules/integrations/Http.ts"
import { live, systemLiveRoutes } from "../modules/live/Http.ts"
import { mcpRoutes } from "../modules/mcp/Http.ts"
import { notifications, pushRegistration } from "../modules/notifications/Http.ts"
import { recoveryRoutes } from "../modules/recovery/Http.ts"
import { library, shareTransfers, transfers } from "../modules/storage/http.ts"
import { localTransfers } from "../modules/storage/LocalTransfers.ts"
import { wallpaperTransfers } from "../modules/storage/Wallpapers.ts"
import { dashboardBootstrapRoutes, dashboardRoutes } from "../modules/system/Dashboard.ts"
import { ownerRoutes } from "../modules/system/http.ts"
import { installationRoutes } from "../modules/system/Installations.ts"
import { browserTelemetry } from "../modules/telemetry/Browser.ts"
import { telemetryAlertRoutes, telemetryRoutes } from "../modules/telemetry/Http.ts"
import { webhookRelayRoutes, webhookRoutes } from "../modules/webhooks/Http.ts"
import type { workerDispatch } from "../modules/workflows/Availability.ts"
import { management, runRoutes, submissionRoutes } from "../modules/workflows/Http.ts"
import { workerRoutes } from "../modules/workflows/Installed.ts"
import { machineRoutes, machineWorkerRoutes } from "../modules/workflows/Machines.ts"
import { schedules } from "../modules/workflows/Schedules.ts"
import { directory, operations, ownerSearch, systemWorkspace, workspace } from "../modules/workspace/http.ts"
import * as Security from "../platform/http/Security.ts"

/**
 * Builds the HTTP API contract and the route module behind each group from one registry, so the served routes, the
 * OpenAPI reference and the contract test read the same declaration.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const apiContract = (config: ServerConfig) => {
  const { apps, revision } = config
  const ids = apps.map((a) => a.id)
  const fixtures = apps.filter((app) => config.fixtures && (app.id === "alpha" || app.id === "beta"))
  const modules = [
    ...fixtureRoutes(fixtures, revision),
    ...apps.filter((app) => !fixtures.includes(app)).map((app) => productSession(app.id)),
    ceremonyRoutes(config),
    domainRoutes,
    accountRoutes(config),
    ownerAccountRoutes(config),
    deviceRoutes(config),
    shareRoutes(config),
    installationRoutes(ids),
    dashboardBootstrapRoutes(config),
    dashboardRoutes(config),
    telemetryRoutes(ids),
    telemetryAlertRoutes(),
    recoveryRoutes(),
    ...ids.map((app) => browserTelemetry(app, revision)),
    agentRoutes(ids),
    ...ids.map((app) => applicationAgents(ids, app)),
    intelligenceRoutes(ids),
    ...ids.map((app) => applicationIntelligence(ids, app)),
    mcpRoutes(config),
    management(),
    eventRoutes(),
    ...integrationRoutes(config),
    ...ids.map((app) => applicationIntegrations(app)),
    webhookRoutes(ids),
    webhookRelayRoutes(ids),
    notifications(ids),
    ...ids.map((app) => pushRegistration(ids, app)),
    ...ids.map((app) => live(ids, app)),
    systemLiveRoutes(ids),
    ...ids.map(runRoutes),
    ...[...ids, "system"].map(submissionRoutes),
    machineRoutes(ids),
    machineWorkerRoutes(ids),
    schedules(ids),
    operations(ids),
    directory(ids),
    systemWorkspace(ids),
    ownerSearch(ids),
    ...ids.map((app) => workspace(ids, app)),
    shareTransfers(ids),
    ...ids.map((id) => transfers(ids, id)),
    ...ids.map(library)
  ]

  const api = HttpApi.make("workspace").add(system, ...modules.map(({ group }) => group)).annotateMerge(
    OpenApi.annotations({
      title: "workspace API",
      version: platformVersion,
      description:
        "Use the application prefix on the central API host. Local fixture items persist in the development database."
    })
  )

  return { api, fixtures, modules }
}

/**
 * Builds the OpenAPI contract and live route layers from the same registry.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const apiRoutes = (config: ServerConfig, workers: ReturnType<typeof workerDispatch>) => {
  const { api, fixtures, modules } = apiContract(config)
  const ids = config.apps.map((a) => a.id)

  // The reference lists every route, including operator and recovery routes, so only developers get it.
  const reference = config.branding.developerTools || config.fixtures

  return Layer.mergeAll(
    HttpApiBuilder.layer(api, reference ? { openapiPath: "/openapi.json" } : {}).pipe(
      Layer.provide([ownerRoutes(config), ...modules.map(({ layer }) => layer)]),
      Layer.provide(Security.layer(config))
    ),
    localTransfers,
    wallpaperTransfers(ids),
    installedRoutes(config),
    workerRoutes(config, workers),
    ...fixtures.map((a) => reads(a.id)),
    reference
      ? HttpApiScalar.layer(api, { path: "/docs", scalar: { withDefaultFonts: false, agent: { disabled: true } } })
      : Layer.empty
  )
}
