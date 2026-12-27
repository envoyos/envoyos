/**
 * What a trace's steps say together: when it began, how long it took and what is out of place.
 * @stability unstable
 * @since 0.0.1
 */
import { outcome } from "./outcome.ts"
import type { Signal } from "./signal.ts"

/**
 * How long a step ran. An unknown duration counts as no time, so its bar still has a place.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function elapsed(row: Signal) {
  return row.durationMs === null ? 0 : Math.max(0, row.durationMs)
}

/**
 * Whether the step reads the database, by its measurements or by its name.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function readsDatabase(row: Signal) {
  return !!row.database || row.operation.startsWith("PostgreSQL ")
}

/**
 * The timing of a whole trace. `rows` must hold at least one step.
 *
 * `later` holds the steps that began after the HTTP request that opened the trace had already answered, and
 * `response` is the moment it answered. `missing` counts steps whose parent was never recorded. `skewed` is true when
 * a step begins before its own parent, which happens when two servers' clocks disagree.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function traceTiming(rows: ReadonlyArray<Signal>) {
  const parents = new Map(rows.filter((row) => row.span).map((row) => [row.span, row]))
  const start = Math.min(...rows.map((row) => Number(row.at)))
  const total = Math.max(...rows.map((row) => Number(row.at) - start + elapsed(row)))

  const root = rows.find((row) => !row.parent) ?? rows.find((row) => !parents.has(row.parent)) ?? rows[0]
  const request = rows.find((row) =>
    !row.parent && /^(GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD) /.test(row.operation) && row.durationMs !== null
  )
  const response = request ? Number(request.at) - start + elapsed(request) : total

  return {
    root,
    start,
    total,
    timed: rows.some((row) => row.durationMs !== null),
    response,
    later: rows.filter((row) => Number(row.at) - start > response),
    failed: rows.filter((row) => outcome(row.outcome) === "failed").length,
    missing: rows.filter((row) => row.parent && !parents.has(row.parent)).length,
    skewed: rows.some((row) => row.parent && Number(parents.get(row.parent)?.at) > Number(row.at))
  }
}
