/**
 * Shared USD presentation and policy windows for AI billing.
 * @stability unstable
 * @since 0.0.1
 */
import { budget } from "@envoyos/protocol/AI"
import { Schema } from "effect"

import type { Entry } from "../../../lib/records.ts"

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 6 })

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

/**
 * Include unsettled reservations in available funds.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function budgetUsage(policy: Entry, rows: ReadonlyArray<Entry>, now: Date) {
  const start = new Date(now)
  start.setUTCHours(0, 0, 0, 0)
  if (policy.period === "month") start.setUTCDate(1)
  if (policy.period === "week") start.setUTCDate(start.getUTCDate() - (start.getUTCDay() + 6) % 7)

  const used = rows.reduce((sum, item) => {
    if (
      typeof item.day !== "number" || item.day < start.getTime() ||
      dimensions.some((key) => policy[key] && policy[key] !== item[key])
    ) return sum

    return sum + Number(item.cost ?? 0) + Number(item.outstanding ?? 0)
  }, 0)

  return { used, remaining: Math.max(0, Number(policy.limit) - used) }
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
    ...dimensions.slice(1).flatMap((key) => row[key] ? [key + " " + String(row[key])] : [])
  ].join(" · ")
}
