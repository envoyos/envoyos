/**
 * Render sampled operations in execution order for the local operator.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type * as Telemetry from "@envoyos/protocol/Telemetry"

/**
 * Keep disconnected spans visible when retention or sampling removes their parent.
 *
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export const traceTree = ({ rows }: typeof Telemetry.Records.Type) => {
  const ordered = [...rows].sort((left, right) => left.at - right.at)

  if (!ordered.length) return "No spans in this window."

  type Span = typeof ordered[number]

  const children = new Map<string, Array<Span>>()
  const ids = new Set(ordered.map((row) => row.span))

  for (const row of ordered) {
    if (!row.parent) continue

    const siblings = children.get(row.parent) ?? []

    siblings.push(row)
    children.set(row.parent, siblings)
  }

  const seen = new Set<Span>()
  const lines: Array<string> = []

  const visit = (row: Span, depth: number) => {
    if (seen.has(row)) return

    seen.add(row)

    const offset = ("+" + (row.at - ordered[0].at) + "ms").padStart(9)
    const duration = row.durationMs === null ? "" : " " + row.durationMs.toFixed(2) + "ms"
    const db = row.database
    const summary = db
      ? ` | SQL ×${db.count} total ${db.totalMs.toFixed(2)}ms max ${db.maxMs.toFixed(2)}ms failed ${db.failed}`
      : ""

    lines.push(`${offset}  ${"  ".repeat(depth)}${row.operation}${duration} [${row.outcome}]${summary}`)

    if (row.span) {
      for (const child of children.get(row.span) ?? []) visit(child, depth + 1)
    }
  }

  for (const row of ordered) {
    if (!row.parent || !ids.has(row.parent)) visit(row, 0)
  }

  for (const row of ordered) visit(row, 0)

  return lines.join("\n")
}
