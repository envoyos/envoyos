/**
 * The `telemetry` group: panel summaries, logs, traces and delivery. Reads answer from the world through
 * `telemetryFixtures`, so the encode test checks what is served. The handlers apply each request's window and filters
 * the way the server does: newest first, at most 100 rows, `truncated` when the window held more.
 * @stability unstable
 * @since 0.0.1
 */
import type { telemetry } from "@envoyos/api/Telemetry"
import { EnvoyosApi } from "@envoyos/client/Atoms"
import * as Store from "@envoyos/preview/Store"
import type * as Testing from "@envoyos/preview/Testing"
import type { Delivery, Level, Panel, PanelSummary, Records, Search, TimeWindow } from "@envoyos/protocol/Telemetry"
import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"

import type { Row } from "../world/observability.ts"
import type { World } from "../world/World.ts"

const world = Store.read<World>()

const minute = 60_000

const windows: Record<typeof TimeWindow.Type, number> = {
  "5m": 5 * minute,
  "15m": 15 * minute,
  "1h": 60 * minute,
  "6h": 360 * minute,
  "24h": 1440 * minute
}

// Providers cap each read; a trace's spans have a larger cap than a search.
const limit = 100
const spanLimit = 500

const severity: Record<string, number> = { info: 0, warning: 1, error: 2 }

const readRows = (
  current: World,
  since: typeof TimeWindow.Type,
  rows: ReadonlyArray<Row>,
  cap = limit
): typeof Records.Type => {
  const from = current.now - windows[since]
  const within = current.observability.freshness === "empty" ? [] : rows.filter((row) => row.at >= from)

  return {
    source: current.observability.provider === "local" ? "local" : "axiom",
    from,
    to: current.now,
    truncated: within.length > cap,
    rows: within.slice(0, cap)
  }
}

/**
 * The log lines of one search: at least `level`, for one app or trace.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const logsOf = (current: World, query: {
  readonly since?: typeof TimeWindow.Type | undefined
  readonly app?: string | undefined
  readonly level?: typeof Level.Type | undefined
  readonly trace?: string | undefined
}) =>
  readRows(
    current,
    query.since ?? "15m",
    current.observability.logs.filter((row) =>
      (!query.app || row.app === query.app) && (!query.trace || row.trace === query.trace) &&
      (!query.level || (severity[row.outcome] ?? 0) >= severity[query.level]!)
    )
  )

const failedTraces = (spans: ReadonlyArray<Row>) =>
  new Set(spans.filter((span) => span.outcome === "failed").map((span) => span.trace))

/**
 * The root span of each trace one search finds: every trace, the slow ones (a second or more) or the failed ones.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const tracesOf = (current: World, query: {
  readonly since?: typeof TimeWindow.Type | undefined
  readonly mode: typeof Search.Type
  readonly app?: string | undefined
}) => {
  const { spans } = current.observability
  const failed = failedTraces(spans)
  const roots = spans.filter((span) =>
    span.parent === null && (!query.app || span.app === query.app) &&
    (query.mode === "all" || (query.mode === "slow" ? (span.durationMs ?? 0) >= 1000 : failed.has(span.trace)))
  )

  return readRows(current, query.since ?? "15m", roots)
}

/**
 * Every span of trace `id`, in start order. A trace outside the window answers no rows, as the provider does.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const traceOf = (current: World, id: string, since: typeof TimeWindow.Type = "15m") => {
  const spans = current.observability.spans.filter((span) => span.trace === id)
  const root = spans.find((span) => span.parent === null)
  const read = readRows(current, since, root ? [root] : [])

  return { ...read, rows: read.rows.length ? spans.slice(0, spanLimit) : [], truncated: spans.length > spanLimit }
}

/**
 * The panel's summary over `since`. Stale sources keep their last values; an install that reported nothing answers
 * `unavailable` with no values.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const summaryOf = (
  current: World,
  name: typeof Panel.Type,
  since: typeof TimeWindow.Type = "15m"
): typeof PanelSummary.Type => {
  const { freshness, summaries } = current.observability
  const found = summaries.find((summary) => summary.panel === name)
  const from = current.now - windows[since]

  if (!found || freshness === "empty") {
    return {
      panel: name,
      scope: "installation",
      from,
      to: current.now,
      freshness: "unavailable",
      collectedAt: null,
      values: {}
    }
  }

  return {
    ...found,
    from,
    to: current.now,
    freshness,
    collectedAt: freshness === "stale" ? current.now - 45 * minute : current.now - 15_000
  }
}

// Export counters per signal: a degraded pipeline drops some logs, a failing one loses most of everything.
const countsOf = (current: World): Record<string, number> => {
  const { delivery, freshness, faults, provider } = current.observability
  if (freshness === "empty") return {}
  const lost = delivery === "failing" ? 0.8 : 0
  const signals = provider === "local" ? [] : (["traces", "logs", "metrics"] as const)
  const exported = { traces: 1840, logs: 6420, metrics: 9200 }

  return {
    ...Object.fromEntries(signals.flatMap((signal) => [
      [signal + "_exported", Math.round(exported[signal] * (1 - lost))],
      [
        signal + "_dropped",
        Math.round(exported[signal] * lost) + (delivery === "degraded" && signal === "logs" ? 18 : 0)
      ]
    ])),
    errors_reported: faults.length,
    errors_rejected: delivery === "failing" ? 4 : 0,
    redacted_messages: 2,
    application_dropped: delivery === "degraded" ? 6 : 0
  }
}

/**
 * Where telemetry goes and what it lost since `since`, with the faults reported inside the window.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const deliveryOf = (current: World, since: typeof TimeWindow.Type = "15m"): typeof Delivery.Type => {
  const from = current.now - windows[since]

  return {
    provider: current.observability.provider,
    errors: current.observability.provider === "local" ? "internal" : "axiom",
    since: from,
    counts: countsOf(current),
    faults: current.observability.faults.filter((row) => row.at >= from)
  }
}

// The overview cards' readings, aged like the panel summaries when the sources stop reporting.
const readingsOf = (current: World) => {
  const { freshness, readings } = current.observability
  // With no data yet the server still answers each panel, with no values in the window.
  return Object.fromEntries(readings.map((reading) => [
    reading.panel,
    freshness === "empty"
      ? { ...reading, values: {} }
      : freshness === "stale"
      ? { ...reading, freshness, collectedAt: current.now - 45 * minute }
      : reading
  ]))
}

const summary = (name: typeof Panel.Type) => (current: World) => summaryOf(current, name)

/**
 * What each simulated read of `telemetry` serves, built from the world, for the default window and no filters.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const telemetryFixtures = {
  telemetry: {
    // Domain C: observability, intelligence and connections
    delivery: (current) => deliveryOf(current),
    readings: readingsOf,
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
    logs: (current) => logsOf(current, {}),
    traces: (current) => tracesOf(current, { mode: "all" })
  }
} satisfies Testing.Fixtures<typeof telemetry, World>

const panelRead =
  (name: typeof Panel.Type) => ({ query }: { readonly query: { readonly since?: typeof TimeWindow.Type } }) =>
    Effect.map(world, (current) => summaryOf(current, name, query.since))

/**
 * The `telemetry` handlers.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const telemetryGroup = HttpApiBuilder.group(EnvoyosApi, "telemetry", (handlers) =>
  handlers.handleAll({
    // Domain C: observability, intelligence and connections
    delivery: ({ query }) => Effect.map(world, (current) => deliveryOf(current, query.since)),
    readings: ({ query }) =>
      Effect.map(world, (current) => {
        const served = readingsOf(current)

        // A panel the world has no reading for answers as one the server could not read.
        return Object.fromEntries(
          query.panels.map((name) => [name, served[name] ?? { freshness: "unavailable" as const }])
        )
      }),
    overview: panelRead("overview"),
    health: panelRead("health"),
    applications: panelRead("applications"),
    infrastructure: panelRead("infrastructure"),
    database: panelRead("database"),
    cache: panelRead("cache"),
    storage: panelRead("storage"),
    workflows: panelRead("workflows"),
    events: panelRead("events"),
    integrations: panelRead("integrations"),
    ai: panelRead("ai"),
    agents: panelRead("agents"),
    mcp: panelRead("mcp"),
    errors: panelRead("errors"),
    notifications: panelRead("notifications"),
    authentication: panelRead("authentication"),
    browser: panelRead("browser"),
    telemetry: panelRead("telemetry"),
    logs: ({ query }) => Effect.map(world, (current) => logsOf(current, query)),
    traces: ({ query }) => Effect.map(world, (current) => tracesOf(current, query)),
    trace: ({ params, query }) => Effect.map(world, (current) => traceOf(current, params.id, query.since))
  }))
