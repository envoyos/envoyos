/**
 * Read a single operational panel without coupling its availability to other sources.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { outside } from "@envoyos/database/Isolation"
import { reject } from "@envoyos/integrations/Authority"
import type * as Telemetry from "@envoyos/protocol/Telemetry"
import { Config, Effect, Option, Schema } from "effect"

import { developmentHost } from "../DevelopmentHost.ts"
import { httpLogMode, logPolicy } from "../LogPolicy.ts"
import { provider } from "../Provider.ts"
import * as Axiom from "./Axiom.ts"
import { panels } from "./Gauges.ts"
import { snapshot } from "./Process.ts"
import { get, interval } from "./Query.ts"

type Panel = typeof Telemetry.panel.Type

const dashboards: Partial<Record<Panel, string>> = {
  database: "postgres",
  applications: "http",
  ai: "intelligence",
  agents: "intelligence",
  mcp: "intelligence",
  cache: "postgres",
  health: "platform",
  overview: "platform",
  errors: "browser",
  notifications: "events"
}

const vector = Schema.Struct({
  status: Schema.Literal("success"),
  data: Schema.Struct({
    result: Schema.Array(Schema.Struct({
      metric: Schema.Record(Schema.String, Schema.String),
      value: Schema.Tuple([Schema.Number, Schema.NumberFromString])
    }))
  })
})

const queryFor = (panel: Panel, period: typeof Telemetry.window.Type, native: boolean) => {
  const counts = (metric: string) => "sum(increase(" + metric + "[" + period + "]))"

  switch (panel) {
    case "overview":
      return {
        requests: counts("platform_http_requests_total"),
        server_errors: counts("platform_http_requests_total{status=\"5xx\"}"),
        p95_seconds: "histogram_quantile(0.95,sum by (le) (rate(platform_http_duration_seconds_bucket[" + period +
          "])))"
      }
    case "health":
      return { up: "min(up{job=~\"workspace|collector|telemetry\"})" }
    case "applications":
      return {
        requests: "sum by (app) (increase(platform_http_requests_total[" + period + "]))",
        errors: "sum by (app) (increase(platform_http_requests_total{status=\"5xx\"}[" + period + "]))"
      }
    case "infrastructure":
      if (native) {
        return {
          cpu_percent: "avg(avg_over_time(platform_dev_host_cpu_percent[" + period +
            "]) and platform_dev_host_cpu_percent)",
          memory_free_bytes: "min(platform_dev_host_memory_free_bytes)",
          root_free_bytes: "min(platform_dev_host_root_free_bytes)"
        }
      }

      return {
        memory_available_bytes: "min(node_memory_MemAvailable_bytes)",
        root_free_bytes: "min(node_filesystem_avail_bytes{mountpoint=\"/\"})",
        cpu_percent: "100 * (1 - avg(rate(node_cpu_seconds_total{mode=\"idle\"}[" + period + "])))"
      }
    case "cache":
      return { hit_percent: "avg(platform_cache_hit_percent)", requests: counts("platform_cache_requests_total") }
    case "errors":
      return {
        reported: counts("platform_error_reports_total{status=\"reported\"}"),
        rejected: counts("platform_error_reports_total{status=\"rejected\"}"),
        dropped: counts("platform_error_reports_total{status=\"dropped\"}"),
        unmapped: counts("platform_error_reports_total{status=\"unmapped\"}")
      }
    case "authentication":
      return { requests: counts("platform_http_requests_total{operation=~\"/identity/.*\"}") }
    case "browser":
      return { events: counts("platform_browser_events_total"), timings: counts("platform_browser_duration_ms_count") }
    case "telemetry":
      return {
        dropped: counts("platform_telemetry_dropped_total"),
        heartbeat: "max(platform_heartbeat_timestamp_seconds)"
      }
    default:
      return {}
  }
}

const metrics = Effect.fnUntraced(
  function*(panel: Panel, period: typeof Telemetry.window.Type, apps: ReadonlyArray<string>) {
    const native = panel === "infrastructure" && (yield* developmentHost)
    const expressions = Object.entries(queryFor(panel, period, native))
    const measurements = [...expressions, ["timestamp", "max(platform_heartbeat_timestamp_seconds)"]]
    const query = measurements.map(([label, expression]) =>
      "label_replace((" + expression + "), \"measurement\", \"" + label + "\", \"__name__\", \".*\")"
    ).join(" or ")
    const response = yield* get("PROMETHEUS", "/api/v1/query", { query, timeout: "2s" })
    const { data } = yield* Schema.decodeUnknownEffect(vector)(response)
    const values: Record<string, number> = {}
    let collectedAt: number | null = null

    for (const { metric, value: [time, value] } of data.result) {
      if (!Number.isFinite(value)) continue

      const name = metric.measurement

      if (name === "timestamp") {
        collectedAt = Math.trunc(value * 1000)
        continue
      }

      if (!expressions.some(([label]) => label === name)) continue
      if (metric.app && !apps.includes(metric.app) && metric.app !== "system") continue

      values[metric.app ? metric.app + "." + name : name] = value

      if (panel === "infrastructure" && !native) collectedAt = Math.trunc(time * 1000)
    }

    if (!Object.keys(values).length) return yield* reject("Unavailable")

    return { collectedAt, values }
  }
)

/**
 * Empty and stale sources never become healthy zeroes. All timestamps are Unix milliseconds.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const read = Effect.fn("Telemetry.summary")(function*(
  apps: ReadonlyArray<string>,
  panel: Panel,
  period: typeof Telemetry.window.Type = "15m"
) {
  const { from, to } = yield* interval(period)
  const dashboard = "workspace-" + (dashboards[panel] ?? panel)
  const source = Object.hasOwn(panels, panel) ? panels[panel as keyof typeof panels] : undefined
  const mode = yield* provider
  const prometheus = mode === "grafana"
  // A filtered stream would count only slow or failed requests and skew latency.
  const hosted = mode === "axiom" && ["overview", "applications", "authentication"].includes(panel) &&
    (yield* httpLogMode) === "all" && (yield* logPolicy).output === 9 &&
    Option.isSome(yield* Config.option(Config.Redacted("AXIOM_READ_TOKEN")))
  const scope = source ? "installation" : hosted ? "axiom" : prometheus ? "prometheus" : "process"
  const query = Effect.gen(function*() {
    if (source) {
      const values = yield* source(apps, to, from)

      return { values, collectedAt: to, from }
    }

    if (scope === "axiom") return { ...yield* Axiom.requests(panel, apps, from, to), from }

    if (scope === "process") {
      const local = yield* snapshot(panel, apps)

      if (!Object.keys(local.values).length) return yield* reject("Unavailable")

      return { ...local, collectedAt: to }
    }

    return { ...yield* metrics(panel, period, apps), from }
  })

  const result = yield* Effect.result(query.pipe(Effect.timeout("4 seconds")))
  const unavailable: typeof Telemetry.panelSummary.Type = {
    panel,
    scope,
    from,
    to,
    dashboard,
    collectedAt: null,
    values: {},
    freshness: "unavailable"
  }

  if (result._tag === "Failure") return unavailable

  const { collectedAt } = result.success
  const freshness = collectedAt !== null && collectedAt <= to + 30000 && collectedAt >= to - 90000 ? "current" : "stale"

  return { panel, scope, to, dashboard, ...result.success, freshness } satisfies typeof Telemetry.panelSummary.Type
}, outside("telemetry.summary"))
