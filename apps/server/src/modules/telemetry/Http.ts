/**
 * Authenticate once per operator request and release the transaction before external reads.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { telemetry } from "@envoyos/api/Telemetry"
import { denied, Unauthorized } from "@envoyos/identity/Contract"
import { IntegrationError, type Principal } from "@envoyos/integrations/Authority"
import type * as Telemetry from "@envoyos/protocol/Telemetry"
import * as Registry from "@envoyos/telemetry/incidents/Registry"
import * as Diagnostics from "@envoyos/telemetry/operations/Diagnostics"
import { deliveryHealth } from "@envoyos/telemetry/operations/Health"
import * as Summaries from "@envoyos/telemetry/operations/Summaries"
import { Effect } from "effect"
import { HttpServerResponse } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import { session } from "../identity/BrowserSession.ts"

const failure = (error: unknown) => {
  const respond = (status: number, _tag: string) => Effect.succeed(HttpServerResponse.jsonUnsafe({ _tag }, { status }))

  if (error instanceof Unauthorized) return respond(401, "Unauthorized")

  if (error instanceof IntegrationError) {
    switch (error.reason) {
      case "Invalid":
        return respond(400, "Invalid")
      case "Conflict":
        return respond(409, "Conflict")
      case "Missing":
        return respond(404, "Missing")
    }
  }

  return respond(503, "Unavailable")
}

/**
 * Operator routes require a system owner session. Only the internal service host admits alert webhooks.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const telemetryRoutes = (apps: ReadonlyArray<string>) => {
  const owner = <A, E, R>(work: (actor: Principal) => Effect.Effect<A, E, R>) =>
    session(apps, "system", (call) =>
      call.actor?.kind === "owner"
        ? Effect.succeed({ owner: call.actor.id, apps, fresh: call.actor.fresh, trace: call.traceId })
        : denied).pipe(Effect.flatMap(work), Effect.catch(failure))

  const summary =
    (panel: typeof Telemetry.panel.Type) =>
    ({ query }: { query: { readonly since?: typeof Telemetry.window.Type | undefined } }) =>
      owner(() => Summaries.read(apps, panel, query.since))

  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(telemetry),
    "telemetry",
    (handlers) => handlers.handleAll({
      delivery: ({ query }) => owner(() => deliveryHealth(query.since)),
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
        owner(() =>
          Diagnostics.read({ kind: "logs", trace: query.trace, app: query.app, level: query.level }, query.since)
        ),
      traces: ({ query }) =>
        owner(() => Diagnostics.read({ kind: "search", mode: query.mode, app: query.app }, query.since)),
      trace: ({ params, query }) =>
        owner(() => Diagnostics.read({ kind: "trace", id: params.id }, query.since ?? "24h")),
      alerts: () => owner(() => Registry.list(true)),
      incidents: () => owner(() => Registry.list()),
      incident: ({ params }) => owner(() => Registry.inspect(params.id)),
      acknowledge: ({ params }) => owner((actor) => Registry.change(actor, params.id, { kind: "acknowledge" })),
      resolve: ({ params }) => owner((actor) => Registry.change(actor, params.id, { kind: "resolve" })),
      note: ({ params, payload }) =>
        owner((actor) => Registry.change(actor, params.id, { kind: "note", body: payload.body })),
      silence: ({ params, payload }) =>
        owner((actor) => Registry.change(actor, params.id, { kind: "silence", minutes: payload.minutes })),
      webhook: ({ request, payload }) => {
        const { host, origin, authorization } = request.headers

        if (!host || !/^server:[0-9]+$/.test(host) || origin !== undefined) return failure(new Unauthorized())

        return Registry.receive(authorization, payload).pipe(Effect.catch(failure))
      }
    })
  )

  return { group: telemetry, layer }
}
