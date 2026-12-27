/**
 * Keep provider totals and sampled activity separate on application dashboards.
 * @stability unstable
 * @since 0.0.1
 */
import type { PanelSummary } from "@envoyos/protocol/Telemetry"
import type { Dashboard as Panels } from "@envoyos/sdk/Manifest"

import type { Reading } from "./measurements.ts"
import { intervals, type MetricChart, metricCharts, percentile } from "./metrics.ts"
import { outcome } from "./outcome.ts"
import type { Signal, Signals } from "./signal.ts"
import type { ChartWindow } from "./window.ts"

/**
 * The panels an installed app declares in its manifest.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Dashboard = typeof Panels.Type
type Panel = Dashboard[number]

/**
 * Provider request totals for one app.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface AppTraffic {
  readonly app: string
  readonly requests: number | undefined
  readonly errors: number | undefined
  readonly scope: typeof PanelSummary.Type["scope"] | undefined
  readonly freshness: typeof PanelSummary.Type["freshness"]
}

/**
 * The app part of the metrics page: request totals per app, counters sampled from records, the app's own panels and
 * the sampled charts. `truncated` is true when a capped read fed the sampled counters.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface AppDashboard {
  readonly scopes: ReadonlyArray<AppTraffic>
  readonly samples: ReadonlyArray<Reading>
  readonly custom: ReadonlyArray<Reading>
  readonly panels: ReadonlyArray<MetricChart>
  readonly charts: ReadonlyArray<MetricChart>
  readonly unavailable: ReadonlyArray<string>
  readonly truncated: boolean
}

const systemDashboard: Dashboard = [
  { name: "Log entries", display: "counter", metric: "logs" },
  { name: "Warnings", display: "counter", metric: "warnings" },
  { name: "Failed traces", display: "chart", metric: "failures" },
  { name: "Warning activity", display: "chart", metric: "warnings" }
]

const defaults: Dashboard = [
  { name: "Traces", metric: "traces", display: "counter" },
  { name: "Failed traces", metric: "failures", display: "counter" },
  { name: "Typical duration", metric: "p50", display: "counter" },
  { name: "Slowest 5%", metric: "p95", display: "counter" },
  { name: "Log errors", metric: "errors", display: "counter" }
]

const labels = {
  traces: "Traces",
  failures: "Failed",
  p50: "Typical",
  p95: "Slowest 5%",
  logs: "Log entries",
  warnings: "Warnings",
  errors: "Errors"
}

function reading(rows: ReadonlyArray<Signal>, { operation, metric }: Panel) {
  const items = operation ? rows.filter((row) => row.operation === operation) : rows

  switch (metric) {
    case "p50":
    case "p95":
      return percentile(items, metric === "p95" ? .95 : .5)
    case "warnings":
      return items.filter((row) => outcome(row.outcome) === "warning").length
    case "errors":
    case "failures":
      return items.filter((row) => outcome(row.outcome) === "failed").length
    default:
      return items.length
  }
}

/**
 * Build the dashboard of one or more apps (`app` is a comma list) from sampled traces and logs and the provider's
 * request totals. A missing source is `undefined` and appears in `unavailable`. A chart panel stays when the window
 * holds none of its records, so the page says so in its place.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function appMetrics(
  app: string,
  traces: Signals | undefined,
  logs: Signals | undefined,
  totals: Pick<typeof PanelSummary.Type, "values" | "scope" | "freshness"> | undefined,
  window: ChartWindow,
  dashboard: Dashboard = app === "system" ? systemDashboard : []
): AppDashboard {
  const apps = app.split(",")
  const scopes = apps.map((slug): AppTraffic => ({
    app: slug,
    requests: totals?.values[slug + ".requests"],
    errors: totals?.values[slug + ".errors"],
    scope: totals?.scope,
    freshness: totals?.freshness ?? "unavailable"
  }))
  const samples: Array<Reading> = []
  const custom: Array<Reading> = []
  const panels: Array<MetricChart> = []

  for (const panel of [...defaults, ...dashboard]) {
    const { metric, name, operation } = panel
    const log = metric === "logs" || metric === "warnings" || metric === "errors"
    const source = log ? logs : traces
    const unit = log ? "logs" : metric === "p50" || metric === "p95" ? "ms" : "traces"
    const counters = defaults.includes(panel) ? samples : custom

    if (panel.display === "counter" || !source) {
      counters.push({
        name,
        operation,
        unit: unit === "ms" ? "ms" : undefined,
        value: source ? reading(source.rows, panel) : null,
        freshness: source ? "current" : "unavailable"
      })
      continue
    }

    const range = intervals(source, window)
    const own = range?.samples.filter((row) => !operation || row.operation === operation) ?? []

    panels.push({
      name,
      unit,
      truncated: source.truncated,
      times: range?.times ?? [],
      width: range?.width ?? 0,
      count: own.length,
      series: [{
        name: labels[metric],
        values: range?.buckets.map((items) => reading(items, panel)) ?? [],
        total: reading(own, panel)
      }]
    })
  }

  return {
    scopes,
    samples,
    custom,
    panels,
    charts: metricCharts(traces ?? empty, logs ?? empty, window).filter((chart) =>
      apps.length > 1 || !chart.name.endsWith("by application")
    ),
    unavailable: [...traces ? [] : ["Traces"], ...logs ? [] : ["Logs"]],
    truncated: !!(traces?.truncated || logs?.truncated)
  }
}

const empty: Signals = { rows: [], truncated: false }
