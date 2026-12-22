/**
 * Shared USD presentation and policy windows for AI billing.
 * @stability unstable
 * @since 0.0.1
 */
import type { budget } from "@envoyos/protocol/ai/Budgets"
import type { BudgetUsage } from "@envoyos/protocol/AIBudgets"

import { humanize } from "../../../lib/humanize.ts"
import { providerName } from "./providerName.ts"

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 6 })

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" })

/** @internal */
export function spendSummary(amount: number) {
  return amount > 0 && amount < 10000 ? "Under $0.01" : currency.format(amount / 1_000_000)
}

/**
 * Summarize the last 30 UTC days of daily totals without double counting individual requests.
 * @internal
 */
export function thirtyDayUsage(
  rows: ReadonlyArray<{ readonly day?: unknown; readonly cost?: unknown; readonly requests?: unknown }>
) {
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
 * Whether `text` is decimal dollars, with up to six decimals, within the protocol's limit.
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export function isMoney(text: string) {
  return /^(?:[0-9]+(?:\.[0-9]{1,6})?|\.[0-9]{1,6})$/.test(text.trim()) && microdollars(text) <= 1_000_000_000_000
}

/**
 * The scope and UTC period together identify one budget.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const dimensions = ["app", "role", "provider", "model", "agent"] as const

type Scope = { readonly [Key in typeof dimensions[number] | "period"]?: unknown }

/**
 * The server checks every matching limit independently.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function samePolicy(a: Scope, b: Scope) {
  return a.period === b.period && dimensions.every((key) => a[key] === b[key])
}

/**
 * Estimate a budget's balance from preview usage fixtures: daily totals and recent requests. Preview budgets change
 * in memory and have no ledger, so this stands in for the server's balance there and nowhere else.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function previewBalance(
  policy: typeof budget.Type,
  rows: ReadonlyArray<Readonly<Record<string, unknown>>>,
  now: number
): typeof BudgetUsage.Type {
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
    tokens += Number(item.input ?? 0) + Number(item.output ?? 0)
  }

  const used = settled + held
  const remaining = Math.max(0, policy.limit - used)

  return {
    limit: policy.limit,
    settled,
    held,
    unresolved,
    requested: 0,
    projected: used,
    remaining,
    exceeded: used > policy.limit,
    blocked: !policy.notifyOnly && remaining <= 0,
    warning: !!policy.notifyAt && used * 100 >= policy.limit * policy.notifyAt,
    start: start.getTime(),
    resetsAt: end.getTime(),
    requests,
    tokens
  }
}

/** @internal */
export function usageLabel(dimension: string, value: string) {
  if (dimension === "provider") return providerName(value)
  if (dimension === "role") return humanize(value)
  return value
}

/**
 * Distinguish a role from an agent or model with the same identifier. `app` is the app's display name, if known.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function budgetScope(policy: typeof budget.Type, app = policy.app) {
  return [
    app ?? "All applications",
    ...dimensions.slice(1).flatMap((key) => policy[key] ? [key + " " + usageLabel(key, String(policy[key]))] : [])
  ].join(", ")
}
