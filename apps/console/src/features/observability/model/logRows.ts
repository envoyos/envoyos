import type { records } from "@envoyos/protocol/Telemetry"
import { Hash } from "effect"

/** @internal */
export function logRows(items: ReadonlyArray<typeof records.Type.rows[number] & { source: string }>) {
  // A live refresh can prepend rows. Only identical records need a local occurrence number.
  const occurrences = new Map<string, number>()
  return items.map((item) => {
    const key = [item.at, item.trace, item.span, Hash.string(JSON.stringify(item)).toString(36)].join("-")
    const occurrence = occurrences.get(key) ?? 0
    occurrences.set(key, occurrence + 1)
    return { ...item, id: occurrence ? key + "-" + occurrence : key }
  })
}
