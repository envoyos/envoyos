/**
 * The metrics page as one typed model, built from the responses that loaded.
 * @stability unstable
 * @since 0.0.1
 */
import type { Delivery, PanelSummary } from "@envoyos/protocol/Telemetry"

import { type AppDashboard, appMetrics, type Dashboard } from "./dashboard.ts"
import type { Reading } from "./measurements.ts"
import { type MetricChart, metricCharts } from "./metrics.ts"
import type { Signals } from "./signal.ts"
import type { ChartWindow } from "./window.ts"

type Summary = typeof PanelSummary.Type

/**
 * Workspace traffic and worker readings, sampled charts, delivery health and, with an app filter, that app's
 * dashboard. `unavailable` names each source that failed to load. `stale` is true when a provider summary kept its
 * last values; `sampledAt` is when the oldest of them was collected, if the provider said.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface MetricsPage extends AppDashboard {
  readonly traffic: ReadonlyArray<Reading>
  readonly workers: ReadonlyArray<Reading>
  readonly delivery: typeof Delivery.Type | undefined
  readonly stale: boolean
  readonly sampledAt: number | undefined
}

/**
 * The responses behind the workspace metrics page. A source that failed is `undefined`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface WorkspaceSources {
  readonly overview: Summary | undefined
  readonly workflows: Summary | undefined
  readonly traces: Signals | undefined
  readonly logs: Signals | undefined
  readonly delivery: typeof Delivery.Type | undefined
  readonly window: ChartWindow
}

/**
 * The responses behind an app metrics page. A source that failed is `undefined`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface AppSources {
  readonly traces: Signals | undefined
  readonly logs: Signals | undefined
  readonly totals: Summary | undefined
  readonly dashboard: Dashboard | undefined
  readonly window: ChartWindow
}

const hidden = new Set(["total_seconds", "machines_busy"])

function readings(summary: Summary): Array<Reading> {
  const { values, scope, freshness } = summary

  return Object.entries(values).filter(([name]) => !hidden.has(name)).map(([name, value]) => ({
    name,
    value,
    scope,
    freshness
  }))
}

function traffic(summary: Summary | undefined): Array<Reading> {
  if (!summary) return []
  if (!Object.keys(summary.values).length) return [{ name: "Overview", value: null, freshness: summary.freshness }]

  const { values, scope, freshness, from, to } = summary
  const derived: Array<Reading> = []

  if (values.requests >= 0 && to > from) {
    derived.push({ name: "Throughput", value: values.requests * 60_000 / (to - from), scope, freshness })
  }
  if (values.requests > 0 && values.server_errors >= 0) {
    derived.push({ name: "Error ratio", value: 100 * values.server_errors / values.requests, scope, freshness })
  }

  return [...readings(summary), ...derived]
}

function workers(summary: Summary | undefined): Array<Reading> {
  if (!summary) return []
  if (!Object.keys(summary.values).length) {
    return [{ name: "Worker capacity", value: null, freshness: summary.freshness }]
  }

  const rows = readings(summary)

  return rows.some((row) => row.name === "machines_utilization_percent")
    ? rows
    : [...rows, {
      name: "machines_utilization_percent",
      value: null,
      scope: summary.scope,
      freshness: summary.freshness
    }]
}

function staleness(summaries: ReadonlyArray<Summary | undefined>): Pick<MetricsPage, "stale" | "sampledAt"> {
  const stale = summaries.filter((summary) => summary?.freshness === "stale")
  const times = stale.flatMap((summary) => summary?.collectedAt == null ? [] : [summary.collectedAt])

  return { stale: stale.length > 0, sampledAt: times.length ? Math.min(...times) : undefined }
}

const reader = { axiom: "Axiom", local: "Local" }

/**
 * Build the workspace page. Records that failed to load are named after the provider that should have served them.
 *
 * ```ts
 * import { workspaceMetrics } from "./features/observability/model/metricsPage.ts"
 *
 * workspaceMetrics({
 *   overview: undefined,
 *   workflows: undefined,
 *   traces: undefined,
 *   logs: undefined,
 *   delivery: undefined,
 *   window: { from: 0, to: 3_600_000 }
 * }).unavailable // ["Overview", "Worker capacity", "Delivery", "Traces", "Logs"]
 * ```
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function workspaceMetrics(sources: WorkspaceSources): MetricsPage {
  const provider = sources.delivery ? reader[sources.delivery.provider] : undefined
  const records = (name: string, signals: Signals | undefined) =>
    signals ? [] : [provider ? name + " from " + provider : name]
  const charts: ReadonlyArray<MetricChart> = metricCharts(
    sources.traces ?? { rows: [], truncated: false },
    sources.logs ?? { rows: [], truncated: false },
    sources.window
  )

  return {
    traffic: traffic(sources.overview),
    workers: workers(sources.workflows),
    delivery: sources.delivery,
    ...staleness([sources.overview, sources.workflows]),
    charts,
    scopes: [],
    samples: [],
    custom: [],
    panels: [],
    truncated: !!(sources.traces?.truncated || sources.logs?.truncated),
    unavailable: [
      ...sources.overview ? [] : ["Overview"],
      ...sources.workflows ? [] : ["Worker capacity"],
      ...sources.delivery ? [] : ["Delivery"],
      ...records("Traces", sources.traces),
      ...records("Logs", sources.logs)
    ]
  }
}

/**
 * Build the page for one or more apps (`app` is a comma list).
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function appMetricsPage(app: string, sources: AppSources): MetricsPage {
  return {
    ...appMetrics(app, sources.traces, sources.logs, sources.totals, sources.window, sources.dashboard),
    traffic: [],
    workers: [],
    delivery: undefined,
    ...staleness([sources.totals])
  }
}
