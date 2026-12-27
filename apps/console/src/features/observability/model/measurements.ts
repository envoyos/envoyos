/**
 * Names, units and scopes for telemetry readings.
 * @stability unstable
 * @since 0.0.1
 */
import type { PanelSummary, TimeWindow } from "@envoyos/protocol/Telemetry"
import type { Format } from "@envoyos/ui/format"

import { display } from "../../../lib/displayValue.ts"
import { humanize } from "../../../lib/humanize.ts"
import { windowLabel } from "./window.ts"

/**
 * One counter on a telemetry dashboard. `name` is a provider metric key (`p95_seconds`) or, for sampled counters, a
 * display name. A reading whose source failed has `freshness: "unavailable"` and no value.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Reading {
  readonly name: string
  readonly value: number | null
  readonly freshness: typeof PanelSummary.Type["freshness"]
  readonly scope?: typeof PanelSummary.Type["scope"] | undefined
  readonly unit?: "ms" | undefined
  readonly operation?: string | undefined
}

const names: Record<string, string> = {
  database_size_bytes: "Database size",
  database_connections: "Connections",
  database_connection_limit: "Connection limit",
  storage_bytes: "Stored",
  storage_objects: "Objects",
  workflows_queued: "Queued",
  workflows_oldest_seconds: "Oldest queued",
  installed_jobs_running: "Active jobs",
  cpu_seconds: "CPU time",
  cpu_percent: "CPU usage",
  resident_memory_bytes: "Memory used",
  memory_free_bytes: "Free memory",
  memory_available_bytes: "Available memory",
  up: "Monitored services",
  root_free_bytes: "Free disk space",
  reported: "Reported errors",
  reports: "Reports"
}

/**
 * The readable name of a measurement key, from the known names or from the key without its unit suffix.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function measurementName(key: string) {
  const label = key.replace(/_(bytes|seconds|percent)$/, "").replaceAll("_", " ")

  return names[key] ?? label.charAt(0).toUpperCase() + label.slice(1)
}

/**
 * A measurement value formatted by the unit its key ends with.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function measurementValue(key: string, value: unknown, format: Format) {
  if (typeof value !== "number") return display(key, value, format)
  if (key.endsWith("_bytes")) return format.bytes(value)
  if (key.endsWith("_percent")) return format.percent(value / 100)
  if (key === "up") return value === 1 ? "All online" : "Some offline"
  if (key.endsWith("_seconds")) return format.duration(value * 1000)
  return display(key, value, format)
}

/**
 * Where a reading's value comes from, or `null` when the scope says nothing useful.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function measurementScope(
  row: { readonly scope?: unknown; readonly panel?: unknown; readonly name?: unknown },
  since: typeof TimeWindow.Type
) {
  if (row.scope === "process") {
    return row.panel === "infrastructure" && row.name !== "cpu_seconds" ? "API process" : "Since API startup"
  }
  if (row.scope === "axiom") return "Over " + windowLabel(since)
  return null
}

const labels: Record<string, string> = {
  requests: "Requests",
  "Error ratio": "Error rate",
  Throughput: "Request rate",
  server_errors: "Server errors",
  p95_seconds: "Slowest 5%",
  workflows_queued: "Ready to run",
  workflows_oldest_seconds: "Oldest queued",
  waiting_approval: "Needs approval",
  waiting_capacity: "Waiting for a worker",
  waiting_children: "Waiting for other runs",
  machines_stale: "Workers not answering",
  machines_utilization_percent: "Workers busy",
  machines_slots: "Worker slots"
}

/**
 * The label of a workspace metric key.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function metricLabel(name: string) {
  return labels[name] ?? (name.includes(" ") ? name : humanize(name))
}

/**
 * A workspace metric value with its unit.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function measurement(name: string, value: number | null, format: Format) {
  if (value === null) return display("", value, format)
  if (name.endsWith("_seconds")) return format.duration(value * 1000)
  if (name === "Throughput") return format.number(value, { maximumFractionDigits: 1 }) + "/min"
  if (name === "Error ratio" || name.endsWith("_percent")) return format.percent(value / 100)

  return format.number(value)
}
