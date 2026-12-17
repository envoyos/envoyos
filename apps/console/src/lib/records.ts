/**
 * Compact display records for operator projections.
 * @stability unstable
 * @since 0.0.1
 */
import type { Page } from "../features/shell/model/pages.ts"

/**
 * Fields may contain nested typed API results.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Entry = Readonly<Record<string, unknown>>

/**
 * Scope window and cursor to the current route.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface View {
  readonly page: Page
  readonly since: "5m" | "15m" | "1h" | "6h" | "24h"
  readonly id: string
  readonly before: string
  readonly journalGeneration?: number
  readonly trace?: string
  readonly level?: "error" | "warning" | "info"
  readonly app?: string
  readonly mode: "all" | "slow" | "failures" | "slow,failures"
}

/** @internal */
export const pageSizes: Partial<Record<Page, number>> = {
  activity: 100,
  events: 100,
  audit: 50,
  inbox: 50,
  devices: 50,
  guests: 50,
  credentials: 50,
  shares: 50,
  sessions: 50
}

/**
 * Stable IDs for navigation, including trace spans and named definitions.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function keyOf(row: Entry) {
  return String(row.id ?? row.span ?? row.name ?? row.key ?? row.app ?? row.trace ?? title(row))
}

/**
 * Use the briefest label supplied by each domain.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function title(row: Entry) {
  return String(
    row.title ?? row.label ?? row.job ?? row.name ?? row.rule ?? row.operation ?? row.action ?? row.service ??
      row.provider ?? row.resource ?? row.app ?? row.id ?? "—"
  )
}

/**
 * Read boolean flags before falling back to a domain status.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function state(row: Entry) {
  if (row.revoked || row.suspended) return "Revoked"
  if (row.guest === null && typeof row.redeemUntil === "number" && row.redeemUntil <= Date.now()) return "Expired"
  if (row.resolved) return "Resolved"
  if (row.acknowledged) return "Acknowledged"
  if (row.draining) return "Draining"
  if (row.deleted) return "Deleted"
  if (row.paused === true) return "Paused"
  if (row.nextAt === null && row.rule) return "Finished"
  if (typeof row.expires === "number" && row.expires < Date.now()) return "Expired"
  if (row.confirmed === false) return row.guest ? "Awaiting approval" : "Pending"
  if (row.state === "disconnected") return "Disconnected"
  if (row.state === "reauthorize") return "Reconnect"
  if (row.online === false) return "Offline"
  return String(
    row.status ?? row.health ?? row.state ?? row.outcome ?? row.decision ?? row.severity ?? row.freshness ??
      (row.online || row.confirmed || row.paused === false ? "Active" : "")
  )
}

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
    if (key === "expires" && value === 253402300799999) return "Ongoing"
    if (
      value > 1e11 && value <= 8.64e15 &&
      /at$|redeemUntil|created|updated|started|finished|deadline|heartbeat|expires|checked|verified|due|lastuse|revoked|occurred|detected|acknowledged|resolved|^target$|^to$|^from$/i
        .test(key)
    ) return readableTime(value)
    if (key === "bytes") return value.toLocaleString() + " B"
    if (key.endsWith("Ms")) return value.toLocaleString() + " ms"
    return value.toLocaleString()
  }
  if (Array.isArray(value)) return value.map((item) => display(key, item)).join(", ") || "—"
  if (typeof value === "object") {
    return fields(value).map(([name, item]) => name + " " + display(name, item)).join("  ")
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
