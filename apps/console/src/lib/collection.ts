import { Schema } from "effect"
import { type DisplayRecord, keyOf, state, title } from "./displayRecord.ts"
import { display } from "./displayValue.ts"
import { humanize } from "./humanize.ts"

export const ruleSet = Schema.Struct({
  any: Schema.Boolean,
  rules: Schema.Array(
    Schema.Struct({ field: Schema.String, exclude: Schema.Boolean, values: Schema.Array(Schema.String) })
  )
})
export type Conditions = typeof ruleSet.Type
export type Rule = Conditions["rules"][number]
export const empty: Conditions = { any: false, rules: [] }

const fields = [
  ["text", "Title & summary"],
  ["status", "Status"],
  ["app", "Application"],
  ["provider", "Provider"],
  ["risk", "Risk"],
  ["dependents", "Used by"],
  ["rejected", "Rejected"],
  ["rates", "Pricing"],
  ["rotatedAt", "Rotated"],
  ["held", "Reserved"],
  ["resetTime", "Next reset"],
  ["linkedProfiles", "Model profiles"],
  ["urgency", "Priority"],
  ["category", "Category"],
  ["kind", "Kind"],
  ["section", "Section"],
  ["role", "Role"],
  ["version", "Version"],
  ["region", "Region"],
  ["environment", "Environment"],
  ["service", "Service"],
  ["job", "Workflow"],
  ["operation", "Operation"],
  ["source", "Source"],
  ["host", "Host"],
  ["updated", "Updated"],
  ["created", "Created"],
  ["at", "Time"],
  ["occurred", "Occurred"],
  ["started", "Started"],
  ["finished", "Finished"],
  ["expires", "Expires"],
  ["detected", "Detected"],
  ["next", "Next run"],
  ["durationMs", "Duration"],
  ["progress", "Progress"],
  ["measurement", "Value"],
  ["concurrency", "Concurrency"],
  ["heartbeat", "Heartbeat"],
  ["collectedAt", "Last updated"],
  ["nextAt", "Next run"],
  ["trace", "Trace"],
  ["scope", "Scope"],
  ["group", "Group"],
  ["period", "Period"],
  ["audience", "Audience"],
  ["guestId", "Guest ID"],
  ["purpose", "Purpose"],
  ["access", "Access"],
  ["clientName", "Client"],
  ["preference", "Preference"],
  ["capacity", "Slots"],
  ["bytes", "Size"],
  ["requests", "Requests"],
  ["tokens", "Tokens"],
  ["limit", "Limit"],
  ["used", "Used"],
  ["remaining", "Remaining"],
  ["alert", "Alert"],
  ["perRun", "Per run"],
  ["perRequest", "Per request"],
  ["count", "Count"],
  ["revision", "Revision"],
  ["model", "Model"],
  ["context", "Context"],
  ["maxTokens", "Output"],
  ["apps", "Applications"],
  ["roles", "App roles"],
  ["modes", "Modes"],
  ["schedule", "Schedule"],
  ["checked", "Checked"],
  ["cooldown", "Next retry"],
  ["lastUse", "Last used"],
  ["target", "Target"],
  ["id", "ID"]
] as const

/** @stability unstable */
export function raw(row: DisplayRecord, field: string) {
  if (field === "schedule" && typeof row.rule === "object" && row.rule) {
    const rule = row.rule as { expression?: string; timezone?: string; everyMs?: number; kind?: string }
    return [
      rule.expression ?? (rule.everyMs ? "Every " + display("everyMs", rule.everyMs) : rule.kind),
      rule.everyMs ? undefined : rule.timezone ?? row.timezone
    ].filter(Boolean).join(" ")
  }
  if (field === "roles" && Array.isArray(row.roles)) {
    return row.roles.filter(Schema.is(Schema.Struct({ app: Schema.String, role: Schema.String }))).map((
      { app, role }
    ) => app + " / " + role).join(", ")
  }
  if ((field === "apps" || field === "modes") && Array.isArray(row[field])) return row[field].join(", ")
  if (field === "measurement" && (row.freshness || typeof row.value === "number" || row.values)) {
    if (row.freshness === "unavailable") return "—"
    if (row.values) {
      return Object.entries(row.values).map(([name, value]) => humanize(name) + " " + display(name, value)).join(", ")
    }
    return row.value == null ? "" : display("value", row.value)
  }
  if (field === "text") return [title(row), row.name, row.summary].join(" ").trim()
  if (field === "status") {
    return state(row) ||
      (typeof row.enabled === "boolean"
        ? row.enabled ? "Enabled" : "Disabled"
        : typeof row.ready === "boolean"
        ? row.ready ? "Ready" : "Unavailable"
        : "")
  }
  if (field === "name") return title(row)
  if (field === "cooldown") return typeof row.cooldown === "number" && row.cooldown > Date.now() ? row.cooldown : ""
  if (field === "id") return keyOf(row)
  const value = row[field]
  return typeof value === "string" || typeof value === "number" ? value : ""
}

export const activityFields = [
  ["resource", "Resource"],
  ["resourceId", "Resource ID"],
  ["correlation", "Correlation ID"],
  ["causation", "Causation ID"]
] as const

/** @stability unstable */
export function columns(rows: ReadonlyArray<DisplayRecord>, activity = false, usage = false) {
  const available = activity
    ? [...fields, ...activityFields]
    : usage
    ? [
      ...fields,
      ...([
        ["cost", "Cost"],
        ["outstanding", "Reserved"],
        ["input", "Input"],
        ["output", "Output"],
        ["cached", "Cached"],
        ["agent", "Agent"]
      ] as const)
    ]
    : fields
  return available.flatMap(([field, label]) => {
    const values = rows.map((row) => raw(row, field)).filter((v) => v !== "")
    if (!values.length) return []
    const date = values.some((value) => typeof value === "number" && value > 1e11 && value < 8.64e15)
    const options = field === "text" ? [] : [...new Set(values.map(String))]
    return [{
      field,
      label,
      date,
      options,
      groupable: !date &&
        !["text", "id", "durationMs", "progress", "measurement", "trace", "resourceId", "correlation", "causation"]
          .includes(field) &&
        options.length <= 30
    }]
  })
}
export type Column = ReturnType<typeof columns>[number]
export const periods = [
  "Today",
  "Yesterday",
  "Past 3 days",
  "Past week",
  "Past month",
  "Past 3 months",
  "Past 6 months",
  "Past year"
]
/** @stability unstable */
export function within(value: number, period: string, now: Date) {
  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  const end = new Date(start)
  end.setDate(end.getDate() + 1)
  if (period === "Yesterday") {
    end.setDate(end.getDate() - 1)
    start.setDate(start.getDate() - 1)
  } else if (period === "Past 3 days") start.setDate(start.getDate() - 2)
  else if (period === "Past week") start.setDate(start.getDate() - 6)
  else if (period.includes("month") || period === "Past year") {
    const day = start.getDate()
    start.setMonth(start.getMonth() - (period === "Past year" ? 12 : parseInt(period.split(" ")[1]!, 10) || 1), 1)
    const last = new Date(start.getFullYear(), start.getMonth() + 1, 0)
    start.setDate(Math.min(day, last.getDate()))
  } else if (period !== "Today") {
    const [from, to] = period.split("/")
    return (!from || value >= new Date(from + "T00:00:00").getTime()) &&
      (!to || value <= new Date(to + "T23:59:59.999").getTime())
  }
  return value >= start.getTime() && value < end.getTime()
}

/** @stability unstable */
export function matchesRules(row: DisplayRecord, conditions: Conditions, dates: ReadonlySet<string>, now: Date) {
  const match = (rule: Rule) => {
    const value = raw(row, rule.field)
    if (rule.field === "text") {
      return rule.exclude !== rule.values.some((item) => String(value).toLowerCase().includes(item.toLowerCase()))
    }
    return rule.exclude !==
      rule.values.some((item) =>
        dates.has(rule.field) ? typeof value === "number" && within(value, item, now) : String(value) === item
      )
  }
  return !conditions.rules.length || (conditions.any ? conditions.rules.some(match) : conditions.rules.every(match))
}

/** @stability unstable */
export function orderRows(rows: Array<DisplayRecord>, field: string, descending: boolean) {
  if (!field) return rows
  return rows.sort((left, right) => {
    const a = raw(left, field), b = raw(right, field)
    if (a === "" || b === "") return Number(a === "") - Number(b === "")
    return (descending ? -1 : 1) *
      (typeof a === "number" && typeof b === "number"
        ? a - b
        : String(a).localeCompare(String(b), undefined, { numeric: true }))
  })
}

/** @stability unstable */
export function caption(row: DisplayRecord, field: string) {
  const value = raw(row, field)
  if (field === "bytes" && typeof value === "number") return bytes(value)
  return value === "" ? "—" : field === "progress" ? value + "%" : display(field, value)
}

/** @stability unstable */
export function bytes(value: number) {
  const unit = value >= 1e9 ? 3 : value >= 1e6 ? 2 : value >= 1000 ? 1 : 0

  return (value / 1000 ** unit).toLocaleString(undefined, { maximumFractionDigits: 2 }) + " " +
    ["B", "KB", "MB", "GB"][unit]
}
