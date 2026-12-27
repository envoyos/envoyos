/**
 * Ledger amounts, usage totals and budget scopes for AI billing.
 * @stability unstable
 * @since 0.0.1
 */
import type { Budget } from "@envoyos/protocol/ai/Budgets"

import { humanize } from "../../../lib/humanize.ts"
import { providerLabel } from "../../../lib/providers.ts"

/**
 * Summarize the last 30 UTC days of daily totals without double counting individual requests. `spend` is in
 * microdollars.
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

    daily[index] = (daily[index] ?? 0) + Number(row.cost ?? 0)
    requests += Number(row.requests ?? 0)
  }

  const total = daily.reduce((sum, value) => sum + value, 0)

  return { daily, requests, spend: total }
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

/**
 * The label for each usage dimension.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const dimensionLabels = {
  app: "App",
  role: "Task",
  provider: "Provider",
  model: "Model",
  agent: "Agent"
} satisfies Record<typeof dimensions[number], string>

type Scope = { readonly [Key in typeof dimensions[number] | "period"]?: unknown }

/**
 * The server checks every matching limit independently.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function samePolicy(left: Scope, right: Scope) {
  return left.period === right.period && dimensions.every((key) => left[key] === right[key])
}

/**
 * The readable label for a usage dimension value: provider names and humanized roles, other values as stored.
 * @internal
 */
export function usageLabel(dimension: string, value: string) {
  if (dimension === "provider") return providerLabel("model", value)
  if (dimension === "role") return humanize(value)

  return value
}

/**
 * What a budget covers. The app names it, or the agent when it covers no app. `detail` names what narrows it further.
 * `names` holds the display names of apps and agents.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function budgetScope(policy: typeof Budget.Type, names: (id: string) => string) {
  const lead = policy.app ?? policy.agent
  const detail = [
    policy.app && policy.agent && names(policy.agent),
    policy.role && usageLabel("role", policy.role),
    policy.model ?? (policy.provider && usageLabel("provider", policy.provider))
  ].filter(Boolean).join(", ")

  return { name: lead ? names(lead) : "Everything", detail }
}
