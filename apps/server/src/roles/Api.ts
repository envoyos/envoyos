/**
 * API role assembly and Scalar documentation.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { system } from "@envoyos/api/Api"
import { platformVersion } from "@envoyos/protocol/Version"
import { Layer } from "effect"
import { HttpApi, HttpApiBuilder, type HttpApiGroup, HttpApiScalar, OpenApi } from "effect/http-api"

import type { ServerConfig } from "../config/ServerConfig.ts"
import { agentRoutes, applicationAgents } from "../modules/agents/Http.ts"
import { applicationIntelligence, intelligenceRoutes } from "../modules/ai/Http.ts"
import { eventRoutes } from "../modules/events/Http.ts"
import { fixtureRoutes } from "../modules/fixtures/http.ts"
import { reads } from "../modules/fixtures/Reads.ts"
import { accountRoutes, ceremonyRoutes, domainRoutes } from "../modules/identity/Ceremony.ts"
import { identityConfirmRoutes, systemConfirmRoutes } from "../modules/identity/Confirm.ts"
import { deviceRoutes } from "../modules/identity/Devices.ts"
import { installedRoutes } from "../modules/identity/Installed.ts"
import * as BrowserSession from "../modules/identity/Middleware.ts"
import { ownerCeremonyRoutes } from "../modules/identity/Owner.ts"
import { ownerReferenceRoutes } from "../modules/identity/References.ts"
import { shareRoutes } from "../modules/identity/Shares.ts"
import { applicationIntegrations, integrationRoutes } from "../modules/integrations/Http.ts"
import { live, systemLiveRoutes } from "../modules/live/Http.ts"
import { mcpRoutes } from "../modules/mcp/Http.ts"
import { notifications, pushRegistration } from "../modules/notifications/Http.ts"
import { recoveryRoutes } from "../modules/recovery/Http.ts"
import { setupRoutes } from "../modules/setup/Http.ts"
import { library, shareTransfers, transfers } from "../modules/storage/http.ts"
import { localTransfers } from "../modules/storage/LocalTransfers.ts"
import { wallpaperTransfers } from "../modules/storage/Wallpapers.ts"
import { accessManagementRoutes } from "../modules/system/AccessManagement.ts"
import { activityRoutes } from "../modules/system/Activity.ts"
import { dashboardBootstrapRoutes, dashboardRoutes } from "../modules/system/Dashboard.ts"
import { ownerRoutes } from "../modules/system/http.ts"
import { installationRoutes } from "../modules/system/Installations.ts"
import { intentRoutes } from "../modules/system/Intents.ts"
import { operationRoutes } from "../modules/system/Operations.ts"
import { overviewRoutes } from "../modules/system/OverviewSummary.ts"
import { browserTelemetry, servedRoutes, shareTelemetry } from "../modules/telemetry/Browser.ts"
import { telemetryRoutes } from "../modules/telemetry/Http.ts"
import { webhookRelayRoutes, webhookRoutes } from "../modules/webhooks/Http.ts"
import type { workerDispatch } from "../modules/workflows/Availability.ts"
import { management, runRoutes, submissionRoutes } from "../modules/workflows/Http.ts"
import { workerRoutes } from "../modules/workflows/Installed.ts"
import { machineRoutes, machineWorkerRoutes } from "../modules/workflows/Machines.ts"
import { schedules } from "../modules/workflows/Schedules.ts"
import {
  directory,
  operations,
  ownerLinks,
  ownerSearch,
  systemWorkspace,
  workspace
} from "../modules/workspace/http.ts"
import * as Security from "../platform/http/Security.ts"

const documented = <Id extends string, Groups extends HttpApiGroup.Constraint>(api: HttpApi.HttpApi<Id, Groups>) =>
  api.annotateMerge(
    OpenApi.annotations({
      title: "workspace API",
      version: platformVersion,
      description:
        "Use the application prefix on the central API host. Local fixture items persist in the development database."
    })
  )

// Builds the HTTP API and the route module behind each group from one registry, so the served routes, the OpenAPI
// reference and the contract test read the same declaration. Not exported: its inferred type is too long to write
// into a declaration file, so exported callers see the routes or the erased contract.
const registry = (config: ServerConfig) => {
  const { apps, revision } = config
  const ids = apps.map((a) => a.id)
  // Filled once the API below is built, before any request arrives. Browser telemetry labels routes with it.
  const templates: Array<string> = []
  const served = servedRoutes(templates)
  // Only FIXTURES registers static apps, so every registered app is a reference fixture.
  const modules = [
    ...fixtureRoutes(apps, revision),
    ceremonyRoutes(config),
    domainRoutes,
    accountRoutes(config),
    ownerCeremonyRoutes(config),
    identityConfirmRoutes(config),
    systemConfirmRoutes(config),
    accessManagementRoutes(config),
    deviceRoutes(config),
    shareRoutes(config),
    installationRoutes(ids),
    setupRoutes(config),
    dashboardBootstrapRoutes(config),
    dashboardRoutes(config),
    overviewRoutes(config),
    telemetryRoutes(ids),
    recoveryRoutes(ids),
    // Console and Home report under the system surface, whose session cookie both hold.
    ...[...ids, "system"].map((app) => browserTelemetry(app, revision, served)),
    shareTelemetry(served),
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
    // Home registers its devices under the system surface.
    ...[...ids, "system"].map((app) => pushRegistration(ids, app)),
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
    ownerSearch(ids, config),
    ownerLinks(ids),
    ownerReferenceRoutes(ids),
    intentRoutes(ids),
    operationRoutes(ids),
    activityRoutes(),
    ...ids.map((app) => workspace(ids, app, config)),
    shareTransfers(ids),
    ...ids.map((id) => transfers(ids, id)),
    ...ids.map(library)
  ]

  const api = documented(HttpApi.make("workspace").add(system, ...modules.map(({ group }) => group)))

  HttpApi.reflect(api, {
    onGroup: () => {},
    onEndpoint: ({ endpoint }) => {
      templates.push(endpoint.method + " " + endpoint.path)
    }
  })

  return { api, modules }
}

/**
 * The HTTP API contract every served route belongs to, with its group types erased, for checks that walk the
 * endpoints at runtime.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const apiContract = (config: ServerConfig): HttpApi.HttpApi<"workspace", HttpApiGroup.Constraint> => {
  const groups: readonly [HttpApiGroup.Constraint, ...Array<HttpApiGroup.Constraint>] = [
    system,
    ...registry(config).modules.map(({ group }) => group)
  ]

  return documented(HttpApi.make("workspace").add(...groups))
}

/**
 * Builds the OpenAPI contract and live route layers from the same registry.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const apiRoutes = (config: ServerConfig, workers: ReturnType<typeof workerDispatch>) => {
  const { api, modules } = registry(config)
  const ids = config.apps.map((a) => a.id)

  // The reference lists every route, including operator and recovery routes, so only developers get it.
  const reference = config.branding.developerTools || config.fixtures

  return Layer.mergeAll(
    HttpApiBuilder.layer(api, reference ? { openapiPath: "/openapi.json" } : {}).pipe(
      Layer.provide([ownerRoutes(config), ...modules.map(({ layer }) => layer)]),
      Layer.provide(Security.layer(config).pipe(Layer.provide(BrowserSession.layer)))
    ),
    localTransfers,
    wallpaperTransfers(ids),
    installedRoutes(config),
    workerRoutes(config, workers),
    ...ids.map(reads),
    reference
      ? HttpApiScalar.layer(api, { path: "/docs", scalar: { withDefaultFonts: false, agent: { disabled: true } } })
      : Layer.empty
  )
}
