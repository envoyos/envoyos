/**
 * Telemetry projections for the current route.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import type { panel } from "@envoyos/protocol/Telemetry"
import { Data, Effect } from "effect"
import { Atom } from "effect/reactivity"

import type { View } from "../features/records/model/records.ts"
import { type Projection, rows } from "./context.ts"

class TraceFilter extends Data.Class<Pick<View, "since" | "mode">> {}

class TraceSelection extends Data.Class<Pick<View, "since" | "id">> {}

class LogFilter extends Data.Class<Pick<View, "since" | "level">> {}

const logsAtom = Atom.family(({ since, level }: LogFilter) =>
  EnvoyosApiClient.query("telemetry", "logs", {
    query: level ? { since, level } : { since },
    reactivityKeys: queryKeys.telemetry.list
  })
)

const traceAtom = Atom.family(({ id, since }: TraceSelection) =>
  EnvoyosApiClient.query("telemetry", "trace", {
    params: { id },
    query: { since },
    reactivityKeys: queryKeys.telemetry.list
  })
)

const tracesAtom = Atom.family(({ since, mode }: TraceFilter) =>
  EnvoyosApiClient.query("telemetry", "traces", {
    query: { since, mode },
    reactivityKeys: queryKeys.telemetry.list
  })
)

const tracesProjection: Projection = Effect.fnUntraced(function*({ since, id, page, mode, level }, get) {
  const response = page === "logs"
    ? yield* get.result(logsAtom(new LogFilter(level ? { since, level } : { since })))
    : id
    ? yield* get.result(traceAtom(new TraceSelection({ id, since })))
    : yield* get.result(tracesAtom(new TraceFilter({ since, mode })))

  return response.rows.map((item, index) => ({
    ...item,
    id: item.span ?? String(index),
    source: response.source
  }))
})

const alertsAtom = EnvoyosApiClient.query("telemetry", "alerts", { reactivityKeys: queryKeys.telemetry.list })

const incidentsAtom = EnvoyosApiClient.query("telemetry", "incidents", { reactivityKeys: queryKeys.telemetry.list })

class SampleKey extends Data.Class<{ name: typeof panel.Type; since: View["since"] }> {}

const samples = Atom.family(({ name, since }: SampleKey) =>
  EnvoyosApiClient.query("telemetry", name, {
    query: { since },
    reactivityKeys: queryKeys.telemetry.list
  })
)

/**
 * Overview and the full panel share one sample for a given time window.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export function sampleAtom(name: typeof panel.Type, since: View["since"]) {
  return samples(new SampleKey({ name, since }))
}

function metricsProjection(name: typeof panel.Type): Projection {
  return Effect.fnUntraced(function*({ since }, get) {
    const { values, ...sample } = yield* get.result(sampleAtom(name, since))

    return [{ name: "Last sample", ...sample }, ...rows(values).map((item) => ({ ...item, ...sample }))]
  })
}

/**
 * Read telemetry endpoints through the current grant.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const telemetryQueries = {
  "logs": tracesProjection,
  "traces": tracesProjection,
  "alerts": (_view, get) => get.result(alertsAtom),
  "incidents": (_view, get) => get.result(incidentsAtom),
  "database": metricsProjection("database"),
  "infrastructure": metricsProjection("infrastructure"),
  "errors": metricsProjection("errors"),
  "metrics": metricsProjection("overview")
} satisfies Record<string, Projection>

const incidentAtom = Atom.family((id: string) => EnvoyosApiClient.query("telemetry", "incident", {
  params: { id },
  reactivityKeys: queryKeys.telemetry.detail(id)
}))

/**
 * Notes stay in the selected incident and out of shared telemetry attributes.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const incidentNotes: Projection = ({ id }, get) =>
  get.result(incidentAtom(id)).pipe(Effect.map((result) => result.notes))
