/**
 * Daily usage added up for the usage page: by group, by day and for the month so far.
 * @stability unstable
 * @since 0.0.1
 */
import type { CostRow } from "@envoyos/protocol/AIBudgets"

import { dimensions } from "./spend.ts"

const day = 86_400_000

/**
 * One day's totals with input and output tokens summed.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type CostLine = typeof CostRow.Type & { readonly tokens: number }

/**
 * What a chart or a list can add up.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const metrics = {
  cost: "Spend",
  requests: "Requests",
  tokens: "Tokens",
  input: "Tokens sent",
  output: "Tokens received",
  cached: "Tokens from cache"
} as const

/**
 * A total the usage page can show.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Metric = keyof typeof metrics

/**
 * What usage can be split by.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Dimension = typeof dimensions[number]

/**
 * The values usage is narrowed to. A missing one matches everything.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type UsageFilter = { readonly [Key in Dimension]?: string | null | undefined }

/**
 * Whether a row matches every active filter.
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const matchesUsage = (filters: UsageFilter) => (row: { readonly [Key in Dimension]: string | null }) =>
  dimensions.every((key) => !filters[key] || row[key] === filters[key])

const counted = ["tokens", "input", "output", "cached", "requests", "cost", "outstanding"] as const

/**
 * The totals of one group. An empty `id` holds the usage without a value, such as requests no agent made.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type UsageShare = { readonly id: string } & Readonly<Record<typeof counted[number], number>>

/**
 * Add up every count for each value of `dimension`, the largest `metric` first.
 * @stability unstable
 * @category combinators
 * @since 0.0.1
 */
export function groupUsage(
  rows: ReadonlyArray<CostLine>,
  dimension: Dimension,
  metric: Metric
): ReadonlyArray<UsageShare> {
  const totals = new Map<string, Record<typeof counted[number], number>>()

  for (const row of rows) {
    const id = row[dimension] ?? ""
    const item = totals.get(id) ?? { tokens: 0, input: 0, output: 0, cached: 0, requests: 0, cost: 0, outstanding: 0 }
    for (const field of counted) item[field] += row[field]
    totals.set(id, item)
  }

  return [...totals].map(([id, counts]) => ({ id, ...counts })).sort((left, right) => right[metric] - left[metric])
}

/**
 * The daily values of `metric` from `start`, in one line, or in one line for each value of `dimension`. The smallest
 * values past the fifth share a line, whose `id` is `undefined`.
 * @stability unstable
 * @category combinators
 * @since 0.0.1
 */
export function dailyUsage(
  rows: ReadonlyArray<CostLine>,
  { metric, dimension, start, days }: {
    metric: Metric
    dimension: Dimension | undefined
    start: number
    days: number
  }
): ReadonlyArray<{ readonly id: string | undefined; readonly values: ReadonlyArray<number> }> {
  const ranking = dimension ? groupUsage(rows, dimension, metric).map(({ id }) => id) : [""]
  const lines = ranking.slice(0, 5).map((id, index) => ({
    id: index === 4 && ranking.length > 5 ? undefined : id,
    values: Array.from({ length: days }, () => 0)
  }))
  const places = new Map(ranking.map((id, index) => [id, Math.min(index, 4)]))

  for (const row of rows) {
    const values = lines[places.get(dimension ? row[dimension] ?? "" : "") ?? 0]?.values
    const index = (row.day - start) / day
    if (values && index >= 0 && index < days) values[index] = (values[index] ?? 0) + row[metric]
  }

  return lines
}

/**
 * The first millisecond of the UTC month that `now` is in.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function monthStart(now: number) {
  const date = new Date(now)

  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1)
}

/**
 * What the month cost so far, and what it will cost at the pace of its finished days. There is no forecast before a
 * week of them.
 * @stability unstable
 * @category combinators
 * @since 0.0.1
 */
export function monthSpend(rows: ReadonlyArray<CostLine>, now: number) {
  const start = monthStart(now)
  const date = new Date(now)
  const finished = date.getUTCDate() - 1
  const length = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate()
  const month = rows.filter((row) => row.day >= start)
  const complete = month.filter((row) => row.day < start + finished * day)
  const total = (lines: ReadonlyArray<CostLine>) => lines.reduce((sum, row) => sum + row.cost, 0)
  const known = new Set(complete.map((row) => row.day)).size >= 7

  return { spent: total(month), forecast: known ? total(complete) * length / finished : undefined }
}
