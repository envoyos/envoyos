/**
 * Timing measurements for a bounded, possibly incomplete trace.
 * @stability unstable
 * @since 0.0.1
 */
import type { Entry } from "../../../lib/records.ts"

/**
 * Clip direct children to their parent and count concurrent time once.
 * An unmeasured child makes the observed self time indeterminate.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function spanTiming(span: Entry, children: ReadonlyArray<Entry>) {
  if (typeof span.durationMs !== "number" || typeof span.at !== "number") return null

  const duration = Math.max(0, span.durationMs)
  let cursor = 0
  let covered = 0

  for (const child of children.toSorted((a, b) => Number(a.at) - Number(b.at))) {
    if (typeof child.durationMs !== "number" || typeof child.at !== "number") return null

    const offset = child.at - span.at
    const end = Math.min(duration, offset + child.durationMs)
    covered += Math.max(0, end - Math.max(cursor, offset))
    cursor = Math.max(cursor, end)
  }

  return { duration, covered, self: Math.max(0, duration - covered) }
}
