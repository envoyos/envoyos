/**
 * Keep provider totals and sampled activity separate on application dashboards.
 * @stability unstable
 * @since 0.0.1
 */
import type { Installed } from "@envoyos/api/Installations"
import type { panelSummary } from "@envoyos/protocol/Telemetry"

import type { Entry } from "../../../lib/records.ts"
import { intervals, type MetricChart, metricCharts } from "./metrics.ts"

/** @internal */
export type Dashboard = NonNullable<typeof Installed.Type["dashboard"]>
type Panel = Dashboard[number]
type Sample = Pick<typeof panelSummary.Type, "values" | "scope" | "freshness">

const systemDashboard: Dashboard = [
  { name: "Log entries", display: "counter", metric: "logs" },
  { name: "Warnings", display: "counter", metric: "warnings" },
  { name: "Failed traces", display: "chart", metric: "failures" },
  { name: "Warning activity", display: "chart", metric: "warnings" }
]

const labels = {
  traces: "Traces",
  failures: "Failed",
  p50: "Median",
  p95: "P95",
  logs: "Log entries",
  warnings: "Warnings",
  errors: "Errors"
}

function reading(rows: ReadonlyArray<Entry>, { operation, metric }: Panel) {
  const items = operation ? rows.filter((row) => row.operation === operation) : rows
  switch (metric) {
    case "p50":
    case "p95": {
      const values = items.flatMap((row) => typeof row.durationMs === "number" ? [row.durationMs] : []).sort((a, b) =>
        a - b
      )
      return values[Math.ceil(values.length * (metric === "p95" ? .95 : .5)) - 1] ?? null
    }
    case "warnings":
      return items.filter((row) => /^warn(ing)?$/i.test(String(row.outcome))).length
    case "errors":
    case "failures":
      return items.filter((row) => /error|fail|fatal|^2$/i.test(String(row.outcome))).length
    default:
      return items.length
  }
}

/** @internal */
export function appMetrics(
  app: string,
  traces: ReadonlyArray<Entry> | undefined,
  logs: ReadonlyArray<Entry> | undefined,
  totals: Sample | undefined,
  dashboard: Dashboard = app === "system" ? systemDashboard : []
): Array<Entry> {
  const rows: Array<Entry> = []
  const apps = app.split(",")

  for (const slug of apps) {
    const requests = totals?.values[slug + ".requests"]
    const errors = totals?.values[slug + ".errors"]
    rows.push({
      section: "Traffic",
      app: slug,
      requests,
      errors,
      scope: totals?.scope,
      freshness: totals?.freshness ?? "unavailable"
    })
  }

  const traceRange = intervals(traces ?? [])
  const logRange = intervals(logs ?? [])
  if (!traces) rows.push({ name: "Traces", freshness: "unavailable" })
  if (!logs) rows.push({ name: "Logs", freshness: "unavailable" })

  const defaults: Dashboard = [
    { name: "Traces", metric: "traces", display: "counter" },
    { name: "Failed traces", metric: "failures", display: "counter" },
    { name: "Typical duration", metric: "p50", display: "counter" },
    { name: "95% finished within", metric: "p95", display: "counter" },
    { name: "Log errors", metric: "errors", display: "counter" }
  ]

  for (const panel of [...defaults, ...dashboard]) {
    const { metric, name, operation } = panel
    const log = metric === "logs" || metric === "warnings" || metric === "errors"
    const range = log ? logRange : traceRange
    const unit = log ? "logs" : metric === "p50" || metric === "p95" ? "ms" : "traces"
    const source = log ? logs : traces
    const section = defaults.includes(panel) ? "Samples" : "Custom"

    if (panel.display === "counter" || !range) {
      rows.push({ section, name, operation, unit, metric, value: source ? reading(source, panel) : null })
      continue
    }

    const chart: MetricChart = {
      name,
      unit,
      source: String(range.samples[0]?.source ?? "preview"),
      times: range.times,
      count: range.samples.filter((row) => !operation || row.operation === operation).length,
      series: [{
        name: labels[metric],
        values: range.buckets.map((items) => items.length ? reading(items, panel) : null)
      }]
    }
    rows.push({ ...chart, section })
  }

  return [
    ...rows,
    ...metricCharts(traces ?? [], logs ?? []).filter((chart) =>
      apps.length > 1 || !chart.name.endsWith("by application")
    )
  ]
}
