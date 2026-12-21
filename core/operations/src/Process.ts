/**
 * A compact installation can inspect process counters without running a time-series store.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type * as Telemetry from "@envoyos/protocol/Telemetry"
import { Effect, Metric } from "effect"
import { performance } from "node:perf_hooks"
import { cpuUsage, memoryUsage, uptime } from "node:process"

/**
 * Read only instruments maintained by this server. Counters cover the current process lifetime.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const snapshot = Effect.fnUntraced(function*(panel: typeof Telemetry.panel.Type, apps: ReadonlyArray<string>) {
  const from = Math.floor(performance.timeOrigin)

  if (panel === "infrastructure") {
    const memory = memoryUsage()
    const cpu = cpuUsage()
    const values: Record<string, number> = {
      resident_memory_bytes: memory.rss,
      heap_used_bytes: memory.heapUsed,
      cpu_seconds: (cpu.user + cpu.system) / 1_000_000
    }

    return { values, from }
  }

  const rows = yield* Metric.snapshot
  const values: Record<string, number> = panel === "health"
    ? { requests: 0, server_errors: 0, uptime_seconds: Math.floor(uptime()) }
    : {}
  const latency = new Map<number, number>()
  let samples = 0

  const add = (key: string, value: number) => {
    values[key] = (values[key] ?? 0) + value
  }

  for (const row of rows) {
    const labels = row.attributes ?? {}

    if (row.type === "Histogram") {
      if (panel === "browser" && row.id === "platform_browser_duration_ms") {
        add("timings", row.state.count)
        add("total_ms", row.state.sum)
      }

      if (panel === "overview" && row.id === "platform_http_duration_seconds") {
        add("total_seconds", row.state.sum)
        samples += row.state.count

        for (const [upper, count] of row.state.buckets) {
          if (Number.isFinite(upper)) latency.set(upper, (latency.get(upper) ?? 0) + count)
        }
      }

      continue
    }

    if (row.type === "Gauge") {
      if (panel === "telemetry" && row.id === "platform_heartbeat_timestamp_seconds") {
        values.heartbeat = Math.max(values.heartbeat ?? 0, Number(row.state.value))
      }

      continue
    }

    if (row.type !== "Counter") continue

    const count = Number(row.state.count)

    if (row.id === "platform_http_requests_total") {
      const app = String(labels.app)
      const failed = labels.status === "5xx"

      if (panel === "applications" && (app === "system" || apps.includes(app))) {
        add(app + ".requests", count)
        add(app + ".errors", failed ? count : 0)
      }

      if (
        panel === "health" || panel === "overview" ||
        panel === "authentication" && String(labels.operation).startsWith("/identity/")
      ) {
        add("requests", count)
        add("server_errors", failed ? count : 0)
      }
    }

    if (panel === "cache" && row.id === "platform_cache_requests_total") {
      add("requests", count)
      add("hits", labels.result === "miss" ? 0 : count)
    }

    if (panel === "telemetry" && row.id === "platform_telemetry_redacted_messages_total") {
      add("redacted_messages", count)
    }

    if (panel === "telemetry" && row.id === "platform_telemetry_dropped_total") {
      add("dropped", count)
      add(String(labels.signal) + "_dropped", count)
    }

    if (panel === "telemetry" && row.id === "platform_telemetry_exported_total") {
      add(String(labels.signal) + "_exported", count)
    }
    if (panel === "browser" && row.id === "platform_browser_events_total") add("events", count)
    if (panel === "errors" && row.id === "platform_error_reports_total") add(String(labels.status), count)
  }

  if (samples > 0) {
    const target = 0.95 * samples
    let previous = 0
    let lower = 0

    // Linear interpolation inside the bucket that crosses the 95th percentile.
    for (const [upper, count] of latency) {
      if (count >= target) {
        values.p95_seconds = lower + (upper - lower) * (target - previous) / (count - previous)
        break
      }

      lower = upper
      previous = count
    }

    values.p95_seconds ??= lower
  }

  if (panel === "cache" && values.requests > 0) values.hit_percent = 100 * values.hits / values.requests

  return { values, from }
})
