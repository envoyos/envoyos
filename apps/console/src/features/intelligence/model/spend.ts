/**
 * Shared USD presentation and policy windows for AI billing.
 * @stability unstable
 * @since 0.0.1
 */
import { budget } from "@envoyos/protocol/ai/Budgets"
import { Schema } from "effect"

import { type Entry, humanize } from "../../../lib/records.ts"
import { providerName } from "./providerName.ts"

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 6 })

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" })

/** @internal */
export function spendSummary(amount: number) {
  return amount > 0 && amount < 10000 ? "Under $0.01" : currency.format(amount / 1_000_000)
}

/** Summarize the last 30 UTC days without double counting individual requests. @internal */
export function thirtyDayUsage(rows: ReadonlyArray<Entry>) {
  const day = 86400000
  const start = Math.floor(Date.now() / day) - 29
  const daily = Array.from({ length: 30 }, () => 0)
  let requests = 0
  for (const row of rows) {
    if (typeof row.day !== "number") continue
    const index = Math.floor(row.day / day) - start
    if (index < 0 || index >= daily.length) continue
    daily[index] = daily[index]! + Number(row.cost ?? 0)
    requests += Number(row.requests ?? 0)
  }
  const total = daily.reduce((sum, value) => sum + value, 0)
  return { daily, requests, spend: spendSummary(total) }
}

/**
 * Render a ledger amount without rounding away fractional cents.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function usd(amount: number) {
  return dollars.format(amount / 1_000_000)
}

/**
 * Convert validated USD amounts one part at a time to avoid floating point error.
 * @stability unstable
 * @category conversions
 * @since 0.0.1
 */
export function microdollars(amount: string) {
  const [whole, part = ""] = amount.trim().split(".")

  return Number(whole) * 1_000_000 + Number(part.padEnd(6, "0"))
}

/**
 * Accept decimal dollars up to the protocol limit.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const money = Schema.String.check(
  Schema.makeFilter((value) =>
    /^(?:[0-9]+(?:\.[0-9]{1,6})?|\.[0-9]{1,6})$/.test(value.trim()) &&
    Schema.is(budget.fields.limit)(microdollars(value))
  )
)

/**
 * The scope and UTC period together identify one budget.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const dimensions = ["app", "role", "provider", "model", "agent"] as const

/**
 * The server checks every matching limit independently.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function samePolicy(a: Entry, b: Entry) {
  return a.period === b.period && dimensions.every((key) => a[key] === b[key])
}

const currentUsage = Schema.Struct({
  settled: Schema.Number,
  held: Schema.Number,
  unresolved: Schema.Number,
  requests: Schema.Number,
  tokens: Schema.Number,
  remaining: Schema.Number,
  resetsAt: Schema.Number,
  warning: Schema.Boolean
})

/**
 * Include unsettled reservations in available funds.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function budgetUsage(policy: Entry, rows: ReadonlyArray<Entry>, now: Date) {
  if (Schema.is(currentUsage)(policy.usage)) {
    const { settled, held } = policy.usage
    return { ...policy.usage, used: settled + held }
  }

  // Preview policies change in memory. Never substitute an estimate for a live ledger.
  if (!rows.length) return undefined

  const start = new Date(now)
  start.setUTCHours(0, 0, 0, 0)
  if (policy.period === "month") start.setUTCDate(1)
  if (policy.period === "week") start.setUTCDate(start.getUTCDate() - (start.getUTCDay() + 6) % 7)
  const end = new Date(start)
  if (policy.period === "month") end.setUTCMonth(start.getUTCMonth() + 1)
  else end.setUTCDate(start.getUTCDate() + (policy.period === "day" ? 1 : 7))

  let settled = 0, held = 0, unresolved = 0, requests = 0, tokens = 0
  for (const item of rows) {
    if (dimensions.some((key) => policy[key] && policy[key] !== item[key])) continue
    if (
      typeof item.started === "number" && item.started >= start.getTime() && item.cost === null &&
      item.state !== "running"
    ) unresolved++
    if (typeof item.day !== "number" || item.day < start.getTime()) continue
    settled += Number(item.cost ?? 0)
    held += Number(item.outstanding ?? 0)
    requests += Number(item.requests ?? 0)
    tokens += Number(item.tokens ?? 0)
  }

  const used = settled + held
  const warning = !!policy.notifyAt && used * 100 >= Number(policy.limit) * Number(policy.notifyAt)
  return {
    settled,
    held,
    requests,
    tokens,
    warning,
    unresolved,
    resetsAt: end.getTime(),
    used,
    remaining: Math.max(0, Number(policy.limit) - used)
  }
}

/** @internal */
export function usageLabel(dimension: string, value: string) {
  if (dimension === "provider") return providerName(value)
  if (dimension === "role") return humanize(value)
  return value
}

/**
 * Distinguish a role from an agent or model with the same identifier.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function budgetScope(row: Entry) {
  return [
    row.app ?? "All applications",
    ...dimensions.slice(1).flatMap((key) => row[key] ? [key + " " + usageLabel(key, String(row[key]))] : [])
  ].join(", ")
}
