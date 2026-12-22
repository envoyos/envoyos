/**
 * How execution records name themselves in lists and headings.
 * @stability unstable
 * @since 0.0.1
 */
import type { Format } from "@envoyos/ui/format"

import { type DisplayRecord, title } from "../../../lib/displayRecord.ts"
import { display } from "../../../lib/displayValue.ts"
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

/**
 * A schedule's recurrence, such as `0 9 * * 1 Europe/Berlin` or "Every 5 minutes". Empty when the row has none.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function scheduleRule(row: DisplayRecord, format: Format) {
  if (typeof row.rule !== "object" || !row.rule) return typeof row.schedule === "string" ? row.schedule : ""

  const rule = row.rule as { expression?: string; timezone?: string; everyMs?: number; kind?: string }

  return [
    rule.expression ?? (rule.everyMs ? "Every " + display("everyMs", rule.everyMs, format) : rule.kind),
    rule.everyMs ? undefined : rule.timezone ?? row.timezone
  ].filter(Boolean).join(" ")
}
