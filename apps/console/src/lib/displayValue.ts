/**
 * Field values as the generic property and list views print them.
 * @stability unstable
 * @since 0.0.1
 */
import { ongoingAccess } from "@envoyos/protocol/IdentityInvitations"

import { humanize } from "./humanize.ts"

const clock = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" })
const calendar = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" })
const fullDate = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" })

function readableTime(value: number) {
  const date = new Date(value)
  const now = new Date()
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  const day = date.toDateString() === now.toDateString() ?
    "Today" :
    date.toDateString() === yesterday.toDateString() ?
    "Yesterday" :
    (date.getFullYear() === now.getFullYear() ? calendar : fullDate).format(date)
  return day + " at " + clock.format(date)
}

/**
 * Display milliseconds in the operator's local time zone.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function display(key: string, value: unknown): string {
  if (value === null || value === undefined) return "—"
  if (typeof value === "boolean") return value ? "Yes" : "No"
  if (typeof value === "number") {
    if (key === "expires" && value === ongoingAccess) return "Ongoing"
    if (
      value > 1e11 && value <= 8.64e15 &&
      /at$|redeemUntil|created|updated|started|finished|deadline|heartbeat|expires|checked|verified|due|lastuse|revoked|occurred|detected|acknowledged|resolved|rejected|received|cooldown|^target$|^to$|^from$/i
        .test(key)
    ) return readableTime(value)
    if (key === "bytes") return value.toLocaleString() + " B"
    if (key === "everyMs" && value > 0) {
      for (
        const [scale, unit] of [[86400000, "day"], [3600000, "hour"], [60000, "minute"], [1000, "second"]] as const
      ) {
        if (value % scale === 0) return value === scale ? unit : (value / scale).toLocaleString() + " " + unit + "s"
      }
    }
    if (key.endsWith("Ms")) return value.toLocaleString() + " ms"
    return value.toLocaleString()
  }
  if (Array.isArray(value)) return value.map((item) => display(key, item)).join(", ") || "—"
  if (typeof value === "object") {
    return fields(value).map(([name, item]) => humanize(name) + " " + display(name, item)).join("  ")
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
