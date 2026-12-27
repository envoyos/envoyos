/**
 * How execution records name themselves in lists and headings.
 * @stability unstable
 * @since 0.0.1
 */
import { type DisplayRecord, title } from "../../../lib/displayRecord.ts"
import { humanize } from "../../../lib/humanize.ts"

/**
 * A job or event name in words. A single machine identifier, such as `invoice.sent`, reads as "Invoice sent".
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function executionName(row: DisplayRecord) {
  const value = title(row)
  if (row.title || row.label || value === row.app || value === row.id) return value

  return value.includes(" ") ? value : humanize(value)
}
