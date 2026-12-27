/**
 * Records the generic list, inspector and history views show by field name.
 * @stability unstable
 * @since 0.0.1
 */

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
export function keyedRows<Row extends DisplayRecord>(rows: ReadonlyArray<Row>) {
  const seen = new Map<string, number>()
  return rows.map((row) => {
    const id = keyOf(row)
    const occurrence = seen.get(id) ?? 0
    seen.set(id, occurrence + 1)

    return { row, key: occurrence + "/" + id }
  })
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
  if (row.draining) return "Finishing up"
  if (row.deleted) return "Deleted"
  if (row.paused === true) return "Paused"
  if (row.nextAt === null && row.rule) return "Finished"
  if (typeof row.expires === "number" && row.expires < Date.now()) return "Expired"
  if (row.confirmed === false) return row.guest ? "Awaiting approval" : "Pending"
  if (row.state === "disconnected") return "Disconnected"
  if (row.state === "reauthorize") return "Needs reconnecting"
  if (row.state === "active" && row.health === "degraded") return "Having trouble"
  if (row.online === false) return "Offline"

  return String(
    row.status ?? row.health ?? row.state ?? row.outcome ?? row.decision ?? row.severity ?? row.freshness ??
      (row.online || row.confirmed || row.paused === false ? "Active" : "")
  )
}
