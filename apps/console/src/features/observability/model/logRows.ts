/**
 * Stable keys for log entries.
 * @stability unstable
 * @since 0.0.1
 */
import type { records } from "@envoyos/protocol/Telemetry"
import { Hash } from "effect"

import type { Signal } from "./signal.ts"

/**
 * Key each entry by its time, trace, span and content. A live refresh can prepend rows, so only identical records
 * need a local occurrence number.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function logRows(
  items: ReadonlyArray<typeof records.Type["rows"][number] & Pick<Signal, "source">>
): ReadonlyArray<Signal> {
  const occurrences = new Map<string, number>()

  return items.map((item) => {
    const key = [item.at, item.trace, item.span, Hash.string(JSON.stringify(item)).toString(36)].join("-")
    const occurrence = occurrences.get(key) ?? 0

    occurrences.set(key, occurrence + 1)

    return { ...item, id: occurrence ? key + "-" + occurrence : key }
  })
}
