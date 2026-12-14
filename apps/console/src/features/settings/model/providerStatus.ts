/**
 * Infrastructure checks distinguish disabled providers from broken configurations.
 * @stability unstable
 * @since 0.0.1
 */
import type { Entry } from "../../../lib/records.ts"

/** @internal */
export function providerNeedsAttention(row: Entry) {
  return row.status === "Invalid" || row.status === "Unavailable" || row.status === "Incomplete"
}
