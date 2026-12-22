/**
 * Field values as the generic property and list views print them.
 * @stability unstable
 * @since 0.0.1
 */
import { ongoingAccess } from "@envoyos/protocol/IdentityInvitations"
import type { Format } from "@envoyos/ui/format"

import { humanize } from "./humanize.ts"

const timeKey =
  /at$|redeemUntil|created|updated|started|finished|deadline|heartbeat|expires|checked|verified|due|lastuse|revoked|occurred|detected|acknowledged|resolved|rejected|received|cooldown|^target$|^to$|^from$/i
const intervals = [[86400000, "day"], [3600000, "hour"], [60000, "minute"], [1000, "second"]] as const

/**
 * A field value as the generic property and list views print it, on the owner's clock and units.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function display(key: string, value: unknown, format: Format): string {
  if (value === null || value === undefined) return "—"
  if (typeof value === "boolean") return value ? "Yes" : "No"
  if (typeof value === "number") {
    if (key === "expires" && value === ongoingAccess) return "Ongoing"
    if (value > 1e11 && value <= 8.64e15 && timeKey.test(key)) return format.when(value, Date.now())
    if (key === "bytes") return format.bytes(value)
    // "Every hour" reads better than "Every 1 hr".
    if (key === "everyMs") return intervals.find(([scale]) => value === scale)?.[1] ?? format.duration(value)
    if (key.endsWith("Ms")) return format.duration(value)

    return format.number(value)
  }
  if (Array.isArray(value)) return value.map((item) => display(key, item, format)).join(", ") || "—"
  if (typeof value === "object") {
    return fields(value).map(([name, item]) => humanize(name) + " " + display(name, item, format)).join("  ")
  }
  if (
    ["kind", "risk", "urgency", "severity", "category", "audience", "trigger", "outcome", "decision", "freshness"]
      .includes(key)
  ) {
    return humanize(String(value))
  }

  return String(value)
}

/**
 * Keep raw payloads and authority proofs out of property views.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export const fields = (row: object) =>
  Object.entries(row).filter(([key, value]) =>
    value != null &&
    !/password|secret|proof|digest|authorization|cookie|token$|credential|prompt|^input$|^output$|^payload$|^body$|^definition$|^url$|^headers$|^originatingSpan$/i
      .test(key)
  )
