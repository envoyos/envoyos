/**
 * Names, units and scopes for telemetry readings.
 * @stability unstable
 * @since 0.0.1
 */
import type { panelSummary, window } from "@envoyos/protocol/Telemetry"

import { bytes } from "../../../lib/collection.ts"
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
  readonly freshness: typeof panelSummary.Type["freshness"]
  readonly scope?: typeof panelSummary.Type["scope"] | undefined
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
  memory_free_bytes: "Free memory",
  memory_available_bytes: "Available memory",
  up: "Monitored services",
  root_free_bytes: "Free disk space",
  reported: "Reported errors",
  reports: "Reports"
}

/** @stability unstable */
export function measurementName(key: string) {
  const label = key.replace(/_(bytes|seconds|percent)$/, "").replaceAll("_", " ")
  return names[key] ?? label.charAt(0).toUpperCase() + label.slice(1)
}

/** @stability unstable */
export function measurementValue(key: string, value: unknown) {
  if (typeof value !== "number") return display(key, value)
  if (key.endsWith("_bytes")) return bytes(value)
  if (key.endsWith("_percent")) return value.toLocaleString(undefined, { maximumFractionDigits: 1 }) + "%"
  if (key === "up") return value === 1 ? "All online" : "Some offline"
  if (key.endsWith("_seconds")) {
    if (value >= 86400) return Math.floor(value / 86400) + "d " + Math.floor(value % 86400 / 3600) + "h"
    if (value >= 3600) return Math.floor(value / 3600) + "h " + Math.floor(value % 3600 / 60) + "m"
    if (value >= 60) return Math.floor(value / 60) + "m " + Math.floor(value % 60) + "s"
    return value.toLocaleString(undefined, { maximumFractionDigits: 2 }) + "s"
  }
  return display(key, value)
}

/**
 * Where a reading's value comes from, or `null` when the scope says nothing useful.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function measurementScope(
  row: { readonly scope?: unknown; readonly panel?: unknown; readonly name?: unknown },
  since: typeof window.Type
) {
  if (row.scope === "process") {
    return row.panel === "infrastructure" && row.name !== "cpu_seconds" ? "API process" : "Since API startup"
  }
  if (row.scope === "installation") return "Installation"
  if (row.scope === "axiom") return "Over " + windowLabel(since)
  return null
}

const labels: Record<string, string> = {
  requests: "Requests",
  "Error ratio": "Error rate",
  Throughput: "Request rate",
  server_errors: "Server errors",
  p95_seconds: "Request time, 95th percentile",
  workflows_queued: "Ready to run",
  workflows_oldest_seconds: "Oldest queued",
  machines_stale: "Stale workers",
  machines_utilization_percent: "Worker utilization",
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
export function measurement(name: string, value: number | null) {
  if (value === null) return display("", value)
  if (name === "p95_seconds") return display("durationMs", value * 1000)
  if (name.endsWith("_seconds")) return display("", value) + " s"
  if (name === "Throughput") return display("", value) + "/s"
  if (name === "Error ratio" || name.endsWith("_percent")) return display("", value) + "%"

  return display("", value)
}
