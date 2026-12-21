/**
 * Log and trace records as the observability screens show them.
 * @stability unstable
 * @since 0.0.1
 */
import { records } from "@envoyos/protocol/Telemetry"
import { Schema } from "effect"

/**
 * One log entry or span, with the provider that returned it and a key that is unique within its list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Signal = typeof records.Type["rows"][number] & {
  readonly source: typeof records.Type["source"]
  readonly id: string
}

/**
 * The rows of one read. `truncated` is true when a provider capped any source, so screens say they show the newest
 * rows instead of a total.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Signals {
  readonly rows: ReadonlyArray<Signal>
  readonly truncated: boolean
}

/**
 * A record row with its source and key, for preview fixtures that hold rows rather than responses.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const SignalRow = Schema.Struct({
  ...records.fields.rows.value.fields,
  source: records.fields.source,
  id: Schema.String
})

/**
 * The rows of `rows` that a collection filter kept, in their original type. The collection returns the same row
 * objects it was given.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function visibleRows<A>(rows: ReadonlyArray<A>, visible: ReadonlyArray<unknown>): ReadonlyArray<A> {
  const shown = new Set(visible)

  return rows.filter((row) => shown.has(row))
}
