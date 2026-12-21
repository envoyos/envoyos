/**
 * Owner telemetry reads.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { telemetry } from "@envoyos/api/Telemetry"
import type * as Telemetry from "@envoyos/protocol/Telemetry"
import * as Diagnostics from "@envoyos/telemetry/operations/Diagnostics"
import { deliveryHealth } from "@envoyos/telemetry/operations/Health"
import * as Summaries from "@envoyos/telemetry/operations/Summaries"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import * as Failure from "../../platform/http/Failure.ts"
import * as IntegrationsFailure from "../integrations/Failure.ts"

const failure = Failure.declare(IntegrationsFailure.integration)

/**
 * Operator routes require a system owner session.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const telemetryRoutes = (apps: ReadonlyArray<string>) => {
  const summary =
    (panel: typeof Telemetry.panel.Type) =>
    ({ query }: { query: { readonly since?: typeof Telemetry.window.Type | undefined } }) =>
      Summaries.read(apps, panel, query.since).pipe(failure)

  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(telemetry),
    "telemetry",
    (handlers) => handlers.handleAll({
      delivery: ({ query }) => deliveryHealth(query.since).pipe(failure),
      overview: summary("overview"),
      health: summary("health"),
      applications: summary("applications"),
      infrastructure: summary("infrastructure"),
      database: summary("database"),
      cache: summary("cache"),
      storage: summary("storage"),
      workflows: summary("workflows"),
      events: summary("events"),
      integrations: summary("integrations"),
      ai: summary("ai"),
      agents: summary("agents"),
      mcp: summary("mcp"),
      errors: summary("errors"),
      notifications: summary("notifications"),
      authentication: summary("authentication"),
      browser: summary("browser"),
      telemetry: summary("telemetry"),
      logs: ({ query }) =>
        Diagnostics.read({ kind: "logs", trace: query.trace, app: query.app, level: query.level }, query.since).pipe(
          failure
        ),
      traces: ({ query }) =>
        Diagnostics.read({ kind: "search", mode: query.mode, app: query.app }, query.since).pipe(failure),
      trace: ({ params, query }) =>
        Diagnostics.read({ kind: "trace", id: params.id }, query.since ?? "24h").pipe(failure)
    })
  )

  return { group: telemetry, layer }
}
