/**
 * Telemetry projections for the current route.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect } from "effect"

import { type Projection, rows } from "./context.ts"

const tracesProjection: Projection = Effect.fnUntraced(function*({ since, id, page, mode }, get) {
  const response = page === "logs"
    ? yield* get.result(
      EnvoyosApiClient.query("telemetry", "logs", {
        query: { since },
        reactivityKeys: queryKeys.telemetry.list
      })
    )
    : id
    ? yield* get.result(
      EnvoyosApiClient.query("telemetry", "trace", {
        params: { id },
        query: { since },
        reactivityKeys: queryKeys.telemetry.list
      })
    )
    : yield* get.result(
      EnvoyosApiClient.query("telemetry", "traces", {
        query: { since, mode },
        reactivityKeys: queryKeys.telemetry.list
      })
    )
  return response.rows.map((item, index) => ({
    ...item,
    id: item.span ?? String(index),
    source: response.source
  }))
})

const incidentsProjection = (page: "alerts" | "incidents"): Projection => (_view, get) =>
  get.result(
    EnvoyosApiClient.query("telemetry", page, { reactivityKeys: queryKeys.telemetry.list })
  )

const metricsProjection = (page: "database" | "infrastructure" | "errors" | "metrics"): Projection =>
  Effect.fnUntraced(function*({ since }, get) {
    const result = yield* get.result(
      EnvoyosApiClient.query("telemetry", page === "metrics" ? "overview" : page, {
        query: { since },
        reactivityKeys: queryKeys.telemetry.list
      })
    )
    const { values, ...sample } = result
    return [{ name: "Last sample", ...sample }, ...rows(values).map((item) => ({ ...item, ...sample }))]
  })

/**
 * Read telemetry endpoints through the current grant.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const telemetryQueries = {
  "logs": tracesProjection,
  "traces": tracesProjection,
  "alerts": incidentsProjection("alerts"),
  "incidents": incidentsProjection("incidents"),
  "database": metricsProjection("database"),
  "infrastructure": metricsProjection("infrastructure"),
  "errors": metricsProjection("errors"),
  "metrics": metricsProjection("metrics")
} satisfies Record<string, Projection>
