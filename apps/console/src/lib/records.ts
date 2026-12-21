/**
 * Compact display records for operator projections.
 * @stability unstable
 * @since 0.0.1
 */
import { ongoingAccess } from "@envoyos/protocol/IdentityInvitations"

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
  readonly area?: "domains" | "delivery"
  readonly inbox?: "unread" | "count"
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

const abbreviations = new Map(
  [
    "AI",
    "API",
    "AWS",
    "CSV",
    "Gmail",
    "GitHub",
    "Google",
    "HTML",
    "OIDC",
    "PostgreSQL",
    "S3",
    "SDK",
    "SSH",
    "TCP",
    "UI",
    "WebAuthn",
    "CPU",
    "DNS",
    "HTTP",
    "HTTPS",
    "ID",
    "IP",
    "JSON",
    "MCP",
    "OAuth",
    "RAM",
    "SQL",
    "TLS",
    "URL",
    "UTC",
    "UUID"
  ]
    .map((word) => [word.toLowerCase(), word] as const)
)

const operationNames = new Map([
  ["entry.create", "Create entry"],
  ["journal.entry.created", "Entry created"],
  ["storage.object.created", "File added"],
  ["google.gmail.messages.list", "List Gmail messages"],
  ["google.gmail.messages.send", "Send a Gmail message"],
  ["google.gmail.drafts.create", "Create a Gmail draft"],
  ["github.issues.list", "List GitHub issues"],
  ["github.issues.create", "Create a GitHub issue"],
  ["posthog.projects.list", "List PostHog projects"],
  ["cloudflare.analytics", "Read Cloudflare analytics"],
  ["vercel.projects.list", "List Vercel projects"],
  ["resend.emails.send", "Send an email with Resend"]
])

/**
 * Turn internal keys into labels. Keep identifiers intact for copying.
 * @internal
 */
export function humanize(value: string) {
  const operation = operationNames.get(value)
  if (operation) return operation
  if (/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value) || /^[\da-f]{16,}$/i.test(value)) return value
  if (/[/@:]|\d\.\d/.test(value)) return value

  const text = value.replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1 $2")
    .replace(/[._-]+/g, " ").trim()

  return text.split(/\s+/).map((word, index) => {
    const lower = word.toLowerCase()
    const abbreviation = abbreviations.get(lower)
    if (abbreviation) return abbreviation
    if (!index) return word.charAt(0).toUpperCase() + (word === word.toUpperCase() ? lower : word).slice(1)
    return lower
  }).join(" ")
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
  const label = [
    row.title,
    row.label,
    row.job,
    row.name,
    row.rule,
    row.operation,
    row.action,
    row.service,
    row.provider,
    row.resource,
    row.app,
    row.id
  ].find((value) => typeof value === "string" && value.trim() || typeof value === "number")
  return String(label ?? "—")
}

/**
 * Keep the same DOM node when a newer record arrives above it.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function keyedRows(rows: ReadonlyArray<Entry>) {
  const seen = new Map<string, number>()
  return rows.map((row) => {
    const id = keyOf(row)
    const occurrence = seen.get(id) ?? 0
    seen.set(id, occurrence + 1)
    return { row, key: occurrence + "/" + id }
  })
}

const auditNames = new Map([
  ["share.create", "Share created"],
  ["share.revoke", "Share revoked"],
  ["device.approve", "Device approved"],
  ["device.revoke", "Device revoked"]
])

/**
 * Keep machine identifiers available to search, links and actions.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function recordName(page: Page, row: Entry) {
  const value = title(row)
  if (page === "integrations" && operationNames.has(value)) return humanize(value)
  if (page === "integrations" && typeof row.description === "string" && row.description) return row.description
  if (page === "mcp" && row.section === "Tools") return humanize(value)
  if (row.title || row.label || value === row.app || value === row.id) return value
  if (page === "audit") return auditNames.get(value) ?? humanize(value)
  if (
    page === "executions" || page === "events" ||
    page === "workflows" || page === "runs" || page === "queues" || page === "schedules"
  ) {
    return value.includes(" ") ? value : humanize(value)
  }
  return value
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
  if (row.state === "active" && row.health === "degraded") return "Degraded"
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
    if (key === "expires" && value === ongoingAccess) return "Ongoing"
    if (
      value > 1e11 && value <= 8.64e15 &&
      /at$|redeemUntil|created|updated|started|finished|deadline|heartbeat|expires|checked|verified|due|lastuse|revoked|occurred|detected|acknowledged|resolved|cooldown|^target$|^to$|^from$/i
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
