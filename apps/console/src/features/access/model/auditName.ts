/**
 * Audit actions in words.
 * @stability unstable
 * @since 0.0.1
 */
import { type DisplayRecord, title } from "../../../lib/displayRecord.ts"
import { humanize } from "../../../lib/humanize.ts"

const auditNames = new Map([
  ["share.create", "Share created"],
  ["share.revoke", "Share revoked"],
  ["device.approve", "Device approved"],
  ["device.revoke", "Device revoked"]
])

/**
 * An audit entry's action, such as "Share created" for `share.create`.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function auditName(row: DisplayRecord) {
  const value = title(row)
  if (row.title || row.label || value === row.app || value === row.id) return value

  return auditNames.get(value) ?? humanize(value)
}
