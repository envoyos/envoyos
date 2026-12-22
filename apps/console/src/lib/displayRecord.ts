/**
 * Records the generic list, inspector and history views show by field name.
 * @stability unstable
 * @since 0.0.1
 */
import type { Page } from "../features/shell/model/pages.ts"
import { humanize, operationNames } from "./humanize.ts"

/**
 * A row the generic views read by field name. Features pass their typed rows, which these views only read.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type DisplayRecord = Readonly<Record<string, unknown>>

/**
 * Stable IDs for navigation, including trace spans and named definitions.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function keyOf(row: DisplayRecord) {
  return String(row.id ?? row.span ?? row.name ?? row.key ?? row.app ?? row.trace ?? title(row))
}

/**
 * Use the briefest label supplied by each domain.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function title(row: DisplayRecord) {
  const label = [
    row.title,
    row.label,
    row.job,
    row.name,
    row.rule,
    row.operation,
    row.action,
    row.service,
    row.provider,
    row.resource,
    row.app,
    row.id
  ].find((value) => typeof value === "string" && value.trim() || typeof value === "number")
  return String(label ?? "—")
}

/**
 * Keep the same DOM node when a newer record arrives above it.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function keyedRows(rows: ReadonlyArray<DisplayRecord>) {
  const seen = new Map<string, number>()
  return rows.map((row) => {
    const id = keyOf(row)
    const occurrence = seen.get(id) ?? 0
    seen.set(id, occurrence + 1)
    return { row, key: occurrence + "/" + id }
  })
}

const auditNames = new Map([
  ["share.create", "Share created"],
  ["share.revoke", "Share revoked"],
  ["device.approve", "Device approved"],
  ["device.revoke", "Device revoked"]
])

/**
 * Keep machine identifiers available to search, links and actions.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function recordName(page: Page, row: DisplayRecord) {
  const value = title(row)
  if (page === "integrations" && operationNames.has(value)) return humanize(value)
  if (page === "integrations" && typeof row.description === "string" && row.description) return row.description
  if (page === "mcp" && row.section === "Tools") return humanize(value)
  if (row.title || row.label || value === row.app || value === row.id) return value
  if (page === "audit") return auditNames.get(value) ?? humanize(value)
  if (
    page === "executions" || page === "events" ||
    page === "workflows" || page === "runs" || page === "queues" || page === "schedules"
  ) {
    return value.includes(" ") ? value : humanize(value)
  }
  return value
}

/**
 * Read boolean flags before falling back to a domain status.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function state(row: DisplayRecord) {
  if (row.revoked || row.suspended) return "Revoked"
  if (row.guest === null && typeof row.redeemUntil === "number" && row.redeemUntil <= Date.now()) return "Expired"
  if (row.resolved) return "Resolved"
  if (row.acknowledged) return "Acknowledged"
  if (row.draining) return "Draining"
  if (row.deleted) return "Deleted"
  if (row.paused === true) return "Paused"
  if (row.nextAt === null && row.rule) return "Finished"
  if (typeof row.expires === "number" && row.expires < Date.now()) return "Expired"
  if (row.confirmed === false) return row.guest ? "Awaiting approval" : "Pending"
  if (row.state === "disconnected") return "Disconnected"
  if (row.state === "reauthorize") return "Reconnect"
  if (row.state === "active" && row.health === "degraded") return "Degraded"
  if (row.online === false) return "Offline"
  return String(
    row.status ?? row.health ?? row.state ?? row.outcome ?? row.decision ?? row.severity ?? row.freshness ??
      (row.online || row.confirmed || row.paused === false ? "Active" : "")
  )
}
