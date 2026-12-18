import { bytes } from "./collection.ts"
import { display, type Entry } from "./records.ts"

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

/** @internal */
export function missingHostReadings() {
  return location.hostname.endsWith(".localhost")
    ? "Waiting for host metrics. Refresh in 30 seconds. If readings are still missing, check the local collector."
    : "Check that Node Exporter is connected to Prometheus, then refresh."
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

/** @stability unstable */
export function measurementScope(row: Entry, since: string) {
  if (row.scope === "process") {
    return row.panel === "infrastructure" && row.name !== "cpu_seconds" ? "API process" : "Since API startup"
  }
  if (row.scope === "installation") return "Installation"
  if (
    row.scope === "prometheus" &&
    (row.panel === "health" || row.panel === "infrastructure" && row.name !== "cpu_percent")
  ) return "Prometheus"
  if (row.scope === "prometheus" || row.scope === "axiom") return "Last " + since
  return null
}
