/**
 * Daily AI usage for a date range: totals, a chart and the costs and performance details.
 * @stability unstable
 * @since 0.0.1
 */
import type { CostRow } from "@envoyos/protocol/AIBudgets"
import { Button, buttonVariants } from "@envoyos/ui/button"
import { Chart, type ChartColor } from "@envoyos/ui/chart"
import { Empty } from "@envoyos/ui/empty"
import { ViewMenu } from "@envoyos/ui/filter-menu"
import { makeFormat } from "@envoyos/ui/format"
import { useFormat } from "@envoyos/ui/format-provider"
import { ChartLineIcon, ChevronRightIcon } from "@envoyos/ui/icons"
import { type ReactNode, useMemo, useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { rangeStart, type UsageRange, usageRanges } from "../atoms/usage.ts"
import { type dimensions, usageLabel } from "../model/spend.ts"

/**
 * One day's totals with input and output tokens summed.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type CostLine = typeof CostRow.Type & { readonly tokens: number }

const metrics = [
  ["cost", "Spend"],
  ["requests", "Requests"],
  ["tokens", "Tokens"],
  ["input", "Input"],
  ["output", "Output"],
  ["cached", "Cached"]
] as const

/**
 * A total the chart and breakdown can show.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Metric = typeof metrics[number][0]

const day = 86400000
const rangeLabel = (days: number) => days + " days"

/**
 * Aggregate settled costs separately from reservations, including zero-usage UTC days. `performance` renders the
 * server's request summary for the same range.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function UsageChart(
  { rows, days, changeDays, children, dimension, names, filters, filtered, performance }: {
    filters: ReactNode
    /** A filter is active, so no rows does not mean no usage. */
    filtered: boolean
    rows: ReadonlyArray<CostLine>
    days: UsageRange
    changeDays: (days: UsageRange) => void
    dimension: typeof dimensions[number]
    names: ReadonlyMap<string, string>
    performance: ReactNode
    children: (selection: { metric: Metric; label: string; details: boolean }) => ReactNode
  }
) {
  const format = useFormat()
  // Usage rows are UTC days, so their labels must not shift into the viewer's zone.
  const utc = useMemo(() => makeFormat({ ...format.settings, timeZone: "UTC" }), [format.settings])
  const { href } = useScreen()
  const [metric, setMetric] = useState<Metric>("cost")
  const [details, setDetails] = useState(false)

  const length = days
  const start = rangeStart(days)
  const summary = rows.filter((row) => row.day >= start)
  const totals = new Map<string, number>()
  const seriesName = (row: CostLine) => details ? row[dimension] ?? "Unassigned" : "Total"

  for (const row of summary) {
    const name = seriesName(row)
    totals.set(name, (totals.get(name) ?? 0) + row[metric])
  }

  const ranking = [...totals].sort((left, right) => right[1] - left[1])
  const colors: ReadonlyArray<ChartColor> = ["accent", "sky", "leaf", "sun", "ember"]
  const series = ranking.slice(0, 5).map(([name], index) => ({
    key: "series-" + index,
    label: index === 4 && ranking.length > 5 ?
      "Others" :
      !details
      ? "Total"
      : dimension === "app"
      ? names.get(name) ?? name
      : usageLabel(dimension, name),
    values: Array.from({ length }, () => 0),
    color: colors[index] ?? "accent"
  }))
  const indexes = new Map(ranking.map(([name], index) => [name, Math.min(index, 4)]))

  for (const row of summary) {
    const values = series[indexes.get(seriesName(row)) ?? 0]?.values
    const index = (row.day - start) / day
    if (values && index >= 0 && index < length) values[index] = (values[index] ?? 0) + row[metric]
  }

  const spent = summary.reduce((sum, row) => sum + row.cost, 0)
  const count = summary.reduce((sum, row) => sum + row.requests, 0)
  const held = summary.reduce((sum, row) => sum + row.outstanding, 0)

  const today = new Date()
  const elapsed = today.getUTCDate() - 1
  const monthDays = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 0)).getUTCDate()
  const monthStart = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)
  const complete = rows.filter((row) => row.day >= monthStart && row.day < monthStart + elapsed * day)
  // A range that starts after the first of the month would leave days out of the forecast.
  const forecast = start <= monthStart && elapsed >= 7 && new Set(complete.map((row) => row.day)).size >= 7 ?
    format.money(complete.reduce((sum, row) => sum + row.cost, 0) * monthDays / elapsed) :
    undefined

  const label = metrics.find(([key]) => key === metric)?.[1] ?? metric
  const exactMoney = (amount: number) => format.money(amount, { exact: true })

  return (
    <>
      <section aria-label="Daily usage" className="grid min-w-0 gap-4">
        <header className="flex flex-wrap items-center gap-2 text-xs">
          <h2 className="mr-auto text-[15px] font-semibold" title="Days start at midnight UTC">Daily usage</h2>
          {filters}
          <ViewMenu
            raised
            label="Date range"
            value={String(days)}
            options={usageRanges.map((range) => ({ value: String(range), label: rangeLabel(range) }))}
            onValueChange={(value) => changeDays(usageRanges.find((range) => String(range) === value) ?? 30)}
          />
        </header>
        {!rows.length && !filtered ?
          (
            <Empty
              className="min-h-52 justify-center rounded-xl border border-hairline"
              icon={<ChartLineIcon />}
              title="No AI usage yet"
              description="Usage appears after an app or agent calls a model."
              actions={
                <a className={buttonVariants({ variant: "primary", size: "sm" })} href={href("providers")}>
                  Add a provider
                </a>
              }
            />
          ) :
          !summary.length ?
          (
            <p className="grid min-h-52 place-items-center rounded-xl border border-hairline p-4 text-center text-fg-muted">
              No usage in this period. Try a longer date range or clear a filter.
            </p>
          ) :
          (
            <div className="overflow-hidden rounded-xl border border-hairline">
              <div
                className={"grid grid-cols-3 divide-x divide-hairline border-b border-hairline" +
                  (details ? " @min-[760px]:grid-cols-6" : "")}
              >
                {metrics.slice(0, details ? 6 : 3).map(([key, name]) => {
                  const total = key === "cost"
                    ? spent
                    : key === "requests"
                    ? count
                    : summary.reduce((sum, row) => sum + row[key], 0)
                  const value = key === "cost" ? format.money(total, { exact: true }) : format.number(total)

                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={metric === key}
                      onClick={() => setMetric(key)}
                      className="focus-ring grid min-w-0 gap-1 border-b-2 border-b-transparent px-2.5 py-3 text-left hover:bg-hover aria-pressed:border-b-accent-solid aria-pressed:bg-accent-solid/5 @min-[520px]:px-4"
                    >
                      <span className="text-xs text-fg-muted">{name}</span>
                      <strong
                        className="truncate text-[15px] font-medium tracking-tight tabular-nums @min-[520px]:text-xl"
                        title={value}
                      >
                        {key === "cost" && !details ? format.money(total) : value}
                      </strong>
                    </button>
                  )
                })}
              </div>
              <div className="min-w-0 p-3 @min-[520px]:p-4">
                <Chart
                  type={series.length > 1 ? "line" : metric === "requests" ? "bar" : "area"}
                  label={"Daily " + label + " (UTC)"}
                  height={194}
                  labels={Array.from({ length }, (_, offset) => utc.date(start + offset * day))}
                  series={series}
                  {...(metric === "cost"
                    ? { format: exactMoney, axisFormat: exactMoney }
                    : {})}
                />
              </div>
              <div className="border-t border-hairline px-2 py-2 text-xs @min-[520px]:px-3">
                <Button
                  size="sm"
                  variant="ghost"
                  aria-expanded={details}
                  className="-ml-1 text-fg-muted"
                  onClick={() => {
                    if (details && !["cost", "requests", "tokens"].includes(metric)) setMetric("tokens")

                    setDetails(!details)
                  }}
                >
                  <ChevronRightIcon className={details ? "rotate-90" : ""} />Details
                </Button>
              </div>
              {details && (
                <div className="grid divide-y divide-hairline border-t border-hairline bg-panel/40 text-xs @min-[640px]:grid-cols-2 @min-[640px]:divide-x @min-[640px]:divide-y-0">
                  <section className="grid gap-3 p-4">
                    <h3 className="font-medium text-[13px]">Costs</h3>
                    <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-2 text-fg-muted [&_dd]:text-right [&_dd]:tabular-nums [&_dd]:text-fg">
                      <dt>Reserved</dt>
                      <dd>{format.money(held, { exact: true })}</dd>
                      <dt>Per request</dt>
                      <dd>{count ? format.money(spent / count, { exact: true }) : "—"}</dd>
                      <dt title="Based on completed UTC days this month">Monthly forecast</dt>
                      <dd>{forecast ?? "Not enough data"}</dd>
                    </dl>
                  </section>
                  <section className="grid content-start gap-3 p-4">
                    <h3 className="font-medium text-[13px]">Performance</h3>
                    {performance}
                  </section>
                </div>
              )}
            </div>
          )}
      </section>
      {summary.length > 0 && children({ metric, label, details })}
    </>
  )
}
