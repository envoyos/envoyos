/**
 * The record a panel picker has chosen, falling back to the first one when the choice leaves the list.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

/**
 * The picked record of `records` and the setter a `RecordPicker` calls. A record that leaves the list, such as a
 * revoked share or a settled approval, falls back to the first one left.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function usePicked<R>(records: ReadonlyArray<R>, id: (record: R) => string) {
  const [chosen, pick] = useState<string | undefined>()
  const picked = records.find((record) => id(record) === chosen) ?? records[0]

  return [picked, pick] as const
}
