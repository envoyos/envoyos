/**
 * Owner telemetry reads and incident commands, and the Grafana alert webhook.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { telemetry, telemetryAlerts } from "@envoyos/api/Telemetry"
import { IntegrationError, type Principal } from "@envoyos/integrations/Authority"
import type * as Telemetry from "@envoyos/protocol/Telemetry"
import { Invalid } from "@envoyos/sdk/Errors"
import * as Registry from "@envoyos/telemetry/incidents/Registry"
import * as Diagnostics from "@envoyos/telemetry/operations/Diagnostics"
import { deliveryHealth } from "@envoyos/telemetry/operations/Health"
import * as Summaries from "@envoyos/telemetry/operations/Summaries"
import { Effect } from "effect"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import { currentOwner } from "../../platform/http/Call.ts"
import * as Failure from "../../platform/http/Failure.ts"

const failure = Failure.declare(Failure.integration)

/**
 * Operator routes require a system owner session.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const telemetryRoutes = (apps: ReadonlyArray<string>) => {
  // The span joins the request trace when one exists, so the audit row always carries a trace ID.
  const principal = Effect.gen(function*() {
    const actor = yield* currentOwner
    const { traceId } = yield* Effect.orDie(Effect.currentSpan)

    return { owner: actor.id, apps, fresh: actor.fresh, trace: traceId } satisfies Principal
  }).pipe(Effect.withSpan("Telemetry.principal"))

  const owner = <A, E, R>(work: (actor: Principal) => Effect.Effect<A, E, R>) =>
    Effect.flatMap(principal, work).pipe(failure)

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
        Diagnostics.read({ kind: "trace", id: params.id }, query.since ?? "24h").pipe(failure),
      alerts: () => Registry.list(true).pipe(failure),
      incidents: () => Registry.list().pipe(failure),
      incident: ({ params }) => Registry.inspect(params.id).pipe(failure),
      acknowledge: ({ params }) => owner((actor) => Registry.change(actor, params.id, { kind: "acknowledge" })),
      resolve: ({ params }) => owner((actor) => Registry.change(actor, params.id, { kind: "resolve" })),
      note: ({ params, payload }) =>
        owner((actor) => Registry.change(actor, params.id, { kind: "note", body: payload.body })),
      silence: ({ params, payload }) =>
        owner((actor) => Registry.change(actor, params.id, { kind: "silence", minutes: payload.minutes }))
    })
  )

  return { group: telemetry, layer }
}

/**
 * The Grafana alert webhook. `ServiceBearer` checks the host and the alert token before the body is read, so the
 * handler only records the alerts.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const telemetryAlertRoutes = () => ({
  group: telemetryAlerts,
  layer: HttpApiBuilder.group(
    HttpApi.make("workspace").add(telemetryAlerts),
    "telemetryAlerts",
    (handlers) =>
      handlers.handle("webhook", ({ payload }) =>
        Registry.receive(payload).pipe(
          Failure.declare((error) =>
            error instanceof IntegrationError && error.reason === "Invalid" ? new Invalid() : undefined
          )
        ))
  )
})
