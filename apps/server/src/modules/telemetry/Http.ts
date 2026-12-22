/**
 * Owner telemetry reads.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { telemetry } from "@envoyos/api/Telemetry"
import * as Diagnostics from "@envoyos/operations/Diagnostics"
import { deliveryHealth } from "@envoyos/operations/Health"
import * as Summaries from "@envoyos/operations/Summaries"
import type * as Telemetry from "@envoyos/protocol/Telemetry"
import { Effect } from "effect"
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
    (panel: typeof Telemetry.Panel.Type) =>
    ({ query }: { query: { readonly since?: typeof Telemetry.TimeWindow.Type | undefined } }) =>
      Summaries.read(apps, panel, query.since).pipe(failure)

  // The session check runs once for the request. Each panel keeps its own failure and time limit, so a slow or
  // failing source only marks its own entry unavailable.
  const reading = (panel: typeof Telemetry.Panel.Type, since: typeof Telemetry.TimeWindow.Type | undefined) =>
    Summaries.read(apps, panel, since).pipe(
      Effect.timeout("3 seconds"),
      Effect.catch((error) =>
        Effect.logWarning("Telemetry panel unavailable", error).pipe(
          Effect.annotateLogs({ panel }),
          Effect.as({ freshness: "unavailable" as const })
        )
      ),
      Effect.map((summary) => [panel, summary] as const)
    )

  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(telemetry),
    "telemetry",
    (handlers) => handlers.handleAll({
      delivery: ({ query }) => deliveryHealth(query.since).pipe(failure),
      readings: ({ query }) =>
        Effect.forEach(query.panels, (panel) => reading(panel, query.since), { concurrency: "unbounded" }).pipe(
          Effect.map(Object.fromEntries)
        ),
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
