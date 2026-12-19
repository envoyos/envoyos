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
import { sampleAtom } from "../../../atoms/samples.ts"

import { type Projection, rows } from "../../../atoms/context.ts"
import type { Entry, View } from "../../../lib/records.ts"
import { installationsAtom } from "../../platform/atoms/platform.ts"
import { appMetrics } from "../model/dashboard.ts"
import { logRows } from "../model/logRows.ts"
import { metricCharts } from "../model/metrics.ts"

type TraceMode = Exclude<View["mode"], "slow,failures">
class TraceFilter extends Data.Class<Pick<View, "since" | "app"> & { mode: TraceMode }> {}

class TraceSelection extends Data.Class<Pick<View, "since" | "id">> {}

class LogFilter extends Data.Class<Pick<View, "since" | "level" | "app" | "trace">> {}

const logsAtom = Atom.family((query: LogFilter) =>
  EnvoyosApiClient.query("telemetry", "logs", {
    query,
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

const tracesAtom = Atom.family((query: TraceFilter) =>
  EnvoyosApiClient.query("telemetry", "traces", {
    query,
    reactivityKeys: queryKeys.telemetry.list
  })
)

const tracesProjection: Projection = Effect.fnUntraced(function*({ since, id, page, mode, level, app, trace }, get) {
  const detail = page === "traces" && id
  const scopes = app?.split(",") ?? [undefined]
  const modes: ReadonlyArray<TraceMode> = mode === "slow,failures" ? ["slow", "failures"] : [mode]
  const queries = scopes.flatMap((scope) => {
    const query = scope ? { since, app: scope } : { since }
    if (page === "logs") {
      return [logsAtom(new LogFilter({ ...query, ...(trace ? { trace } : {}), ...(level ? { level } : {}) }))]
    }
    return modes.map((type) => tracesAtom(new TraceFilter({ ...query, mode: type })))
  })
  const responses = detail
    ? [yield* get.result(traceAtom(new TraceSelection({ id, since })))]
    : yield* Effect.forEach(queries, (query) => get.result(query), { concurrency: 4 })

  const seen = new Set<string>()
  const items = responses.flatMap(({ rows, source }) => rows.map((item) => ({ ...item, source })))
  if (responses.length > 1) items.sort((a, b) => b.at - a.at)
  if (page === "logs") return logRows(items)
  return items.filter(({ trace }) => {
    if (detail || !trace || responses.length === 1) return true
    if (seen.has(trace)) return false
    seen.add(trace)
    return true
  }).map((item, index) => ({
    ...item,
    id: item.span ?? item.trace ?? String(index)
  }))
})

/** @internal */
export const deliveryAtom = Atom.family((since: View["since"]) => EnvoyosApiClient.query("telemetry", "delivery", {
  query: { since },
  reactivityKeys: queryKeys.telemetry.list
}))

const alertsAtom = EnvoyosApiClient.query("telemetry", "alerts", { reactivityKeys: queryKeys.telemetry.list })

const incidentsAtom = EnvoyosApiClient.query("telemetry", "incidents", { reactivityKeys: queryKeys.telemetry.list })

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
  "errors": Effect.fnUntraced(function*(view, get) {
    if (view.app) {
      const failures = yield* tracesProjection({ ...view, page: "traces", mode: "failures" }, get)
      return failures.map((item) => ({ ...item, section: "Failures" }))
    }

    const [summary, failures, delivery] = yield* Effect.all([
      metricsProjection("errors")(view, get).pipe(Effect.result),
      get.result(tracesAtom(new TraceFilter({ since: view.since, mode: "failures" }))).pipe(Effect.result),
      get.result(deliveryAtom(view.since)).pipe(Effect.result)
    ], { concurrency: 2 })
    if (summary._tag === "Failure" && failures._tag === "Failure" && delivery._tag === "Failure") {
      return yield* Effect.fail(summary.failure)
    }
    return [
      ...delivery._tag === "Success"
        ? delivery.success.faults.map((row) => ({ ...row, section: "Reported" })) :
        [{ name: "Error delivery", freshness: "unavailable" }],
      ...summary._tag === "Success" && summary.success.length > 1
        ? summary.success
        : [{ name: "Error metrics", freshness: "unavailable" }],
      ...failures._tag === "Success"
        ? failures.success.rows.map((row) => ({ ...row, source: failures.success.source, section: "Failures" }))
        : [{ name: "Failed traces", freshness: "unavailable" }]
    ]
  }),
  "metrics": Effect.fnUntraced(function*(view, get) {
    if (view.app) {
      const [traces, logs, totals, apps] = yield* Effect.all([
        tracesProjection({ ...view, page: "traces", mode: "all" }, get).pipe(Effect.result),
        tracesProjection({ ...view, page: "logs" }, get).pipe(Effect.result),
        get.result(sampleAtom("applications", view.since)).pipe(Effect.result),
        get.result(installationsAtom).pipe(Effect.result)
      ], { concurrency: 4 })
      if (traces._tag === "Failure" && logs._tag === "Failure" && totals._tag === "Failure") {
        return yield* Effect.fail(traces.failure)
      }

      return appMetrics(
        view.app,
        traces._tag === "Success" ? traces.success : undefined,
        logs._tag === "Success" ? logs.success : undefined,
        totals._tag === "Success" ? totals.success : undefined,
        apps._tag === "Success" ? apps.success.find((item) => item.slug === view.app)?.dashboard : undefined
      )
    }

    const { since } = view
    const [summary, traces, logs, delivery, workflows] = yield* Effect.all([
      get.result(sampleAtom("overview", since)).pipe(Effect.result),
      get.result(tracesAtom(new TraceFilter({ since, mode: "all" }))).pipe(Effect.result),
      get.result(logsAtom(new LogFilter({ since }))).pipe(Effect.result),
      get.result(deliveryAtom(since)).pipe(Effect.result),
      get.result(sampleAtom("workflows", since)).pipe(Effect.result)
    ], { concurrency: 3 })

    if (
      summary._tag === "Failure" && traces._tag === "Failure" && logs._tag === "Failure" &&
      delivery._tag === "Failure" && workflows._tag === "Failure"
    ) {
      return yield* Effect.fail(summary.failure)
    }
    const cards: Array<Entry> = []
    if (summary._tag === "Success") {
      const { values, ...sample } = summary.success
      if (Object.keys(values).length) {
        cards.push(...rows(values).map((item) => ({ ...item, ...sample })))
        if (values.requests >= 0 && sample.to > sample.from) {
          cards.push({ ...sample, name: "Throughput", value: values.requests * 1000 / (sample.to - sample.from) })
        }
        if (values.requests > 0 && values.server_errors >= 0) {
          cards.push({ ...sample, name: "Error ratio", value: 100 * values.server_errors / values.requests })
        }
      } else cards.push({ name: "Overview", ...sample })
    } else cards.push({ name: "Overview", freshness: "unavailable" })

    if (workflows._tag === "Success") {
      const { values, ...sample } = workflows.success
      if (Object.keys(values).length) {
        cards.push(
          ...rows({ ...values, machines_utilization_percent: values.machines_utilization_percent ?? null }).map((
            item
          ) => ({ ...item, ...sample }))
        )
      } else cards.push({ name: "Worker capacity", ...sample })
    } else cards.push({ name: "Worker capacity", freshness: "unavailable" })
    if (delivery._tag === "Success") cards.push({ name: "Delivery", delivery: delivery.success })
    else cards.push({ name: "Delivery", freshness: "unavailable" })

    const records = (name: string, response: typeof traces) => {
      if (response._tag === "Success") {
        return response.success.rows.map((row) => ({ ...row, source: response.success.source }))
      }
      const provider = delivery._tag === "Success" ? delivery.success.provider : undefined
      const reader = provider === "grafana"
        ? name === "Traces" ? "Tempo" : "Loki"
        : provider === "axiom"
        ? "Axiom"
        : provider === "local"
        ? "Local"
        : null
      cards.push({ name: reader ? name + " from " + reader : name, freshness: "unavailable" })
      return []
    }
    const charts = metricCharts(records("Traces", traces), records("Logs", logs))
    return [...cards, ...charts]
  })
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
