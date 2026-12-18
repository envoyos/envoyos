import { Button } from "@envoyos/ui/button"
import { Chart, type ChartColor } from "@envoyos/ui/chart"
import { ViewMenu } from "@envoyos/ui/filter-menu"
import { ChevronRightIcon } from "@envoyos/ui/icons"
import { type ReactNode, useState } from "react"
import type { Entry } from "../../../lib/records.ts"
import { spendSummary, usageLabel, usd } from "../model/spend.ts"
import { ChargeReview } from "./ChargeReview.tsx"

const metrics = [
  ["cost", "Spend"],
  ["requests", "Requests"],
  ["tokens", "Tokens"],
  ["input", "Input"],
  ["output", "Output"],
  ["cached", "Cached"]
] as const
const day = 86400000
const date = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" })

/**
 * Aggregate settled costs separately from reservations, including zero-usage UTC days.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function UsageChart(
  { rows, children, dimension, names, filters }: {
    filters: ReactNode
    rows: ReadonlyArray<Entry>
    dimension: string
    names: ReadonlyMap<string, string>
    children: (selection: {
      summary: ReadonlyArray<Entry>
      requests: ReadonlyArray<Entry>
      metric: typeof metrics[number][0]
      label: string
      details: boolean
    }) => ReactNode
  }
) {
  const [period, setPeriod] = useState("30 days")
  const [metric, setMetric] = useState<typeof metrics[number][0]>("cost")
  const [details, setDetails] = useState(false)
  const length = parseInt(period, 10)
  const start = (Math.floor(Date.now() / day) - length + 1) * day
  const summary = rows.filter((row) => typeof row.day === "number" && row.day >= start)
  const recent = rows.filter((row) => typeof row.started === "number" && row.started >= start)
  const totals = new Map<string, number>()
  const seriesName = (row: Entry) => {
    if (!details) return "Total"
    return String(row[dimension] ?? "Unassigned")
  }

  for (const row of summary) {
    const name = seriesName(row)
    totals.set(name, (totals.get(name) ?? 0) + Number(row[metric] ?? 0))
  }
  const ranking = [...totals].sort((a, b) => b[1] - a[1])
  const colors: Array<ChartColor> = ["accent", "sky", "leaf", "sun", "ember"]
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
    color: colors[index]!
  }))
  const indexes = new Map(ranking.map(([name], index) => [name, Math.min(index, 4)]))
  for (const row of summary) {
    const values = series[indexes.get(seriesName(row))!]!.values
    const index = (Number(row.day) - start) / day
    if (index >= 0 && index < length) values[index] = (values[index] ?? 0) + Number(row[metric] ?? 0)
  }

  const spent = summary.reduce((sum, row) => sum + Number(row.cost ?? 0), 0)
  const count = summary.reduce((sum, row) => sum + Number(row.requests ?? 0), 0)
  const held = summary.reduce((sum, row) => sum + Number(row.outstanding ?? 0), 0)
  const today = new Date()
  const elapsed = today.getUTCDate() - 1
  const days = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 0)).getUTCDate()
  const monthStart = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)
  const complete = rows.filter((row) =>
    typeof row.day === "number" && row.day >= monthStart && row.day < monthStart + elapsed * day
  )
  const forecast = elapsed >= 7 && new Set(complete.map((row) => row.day)).size >= 7 ?
    usd(complete.reduce((sum, row) => sum + Number(row.cost ?? 0), 0) * days / elapsed) :
    undefined
  const durations = recent.flatMap((row) =>
    typeof row.finished === "number" && row.state !== "reconciled" ?
      [row.finished - Number(row.started)] :
      []
  ).sort((a, b) => a - b)
  const failures = recent.filter((row) => row.state === "failed").length
  const label = metrics.find(([key]) => key === metric)![1]
  return (
    <>
      <section aria-label="Daily usage" className="grid min-w-0 gap-4">
        <header className="flex flex-wrap items-center gap-2 text-xs">
          <h2 className="mr-auto text-[15px] font-semibold" title="Days start at midnight UTC">Daily usage</h2>
          {filters}
          <ViewMenu
            raised
            label="Date range"
            value={period}
            options={["7 days", "30 days", "90 days"]}
            change={setPeriod}
          />
        </header>
        {!summary.length && !recent.length ?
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
                    : summary.reduce((sum, row) => sum + Number(row[key] ?? 0), 0)
                  const value = key === "cost" ? usd(total) : total.toLocaleString()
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
                        {key === "cost" && !details ? spendSummary(total) : value}
                      </strong>
                    </button>
                  )
                })}
              </div>
              <div className="min-w-0 p-3 @min-[520px]:p-4">
                {series.length ?
                  (
                    <Chart
                      type={series.length > 1 ? "line" : metric === "requests" ? "bar" : "area"}
                      label={"Daily " + label + " (UTC)"}
                      height={194}
                      labels={Array.from({ length }, (_, i) => date.format(start + i * day))}
                      series={series}
                      {...(metric === "cost"
                        ? { format: usd, axisFormat: (n: number) => "$" + Number((n / 1_000_000).toFixed(6)) }
                        : {})}
                    />
                  ) :
                  (
                    <p className="grid min-h-[194px] place-items-center text-center text-fg-muted">
                      No daily totals yet. Check recent requests below.
                    </p>
                  )}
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
                      <dd>{usd(held)}</dd>
                      <dt>Per request</dt>
                      <dd>{count ? usd(spent / count) : "—"}</dd>
                      <dt title="Based on completed UTC days this month">Monthly forecast</dt>
                      <dd>{forecast ?? "Not enough data"}</dd>
                    </dl>
                  </section>
                  <section className="grid content-start gap-3 p-4">
                    <h3 className="font-medium text-[13px]">Performance</h3>
                    <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-2 text-fg-muted [&_dd]:text-right [&_dd]:tabular-nums [&_dd]:text-fg">
                      <dt>Recent requests</dt>
                      <dd>{recent.length.toLocaleString()}</dd>
                      <dt>Failure rate</dt>
                      <dd>{recent.length ? (failures * 100 / recent.length).toFixed(1) + "%" : "—"}</dd>
                      <dt>P95 latency</dt>
                      <dd>
                        {durations.length
                          ? durations[Math.ceil(.95 * durations.length) - 1]!.toLocaleString() + " ms"
                          : "—"}
                      </dd>
                    </dl>
                  </section>
                </div>
              )}
            </div>
          )}
      </section>
      <ChargeReview requests={recent} />
      {(summary.length > 0 || recent.length > 0) && children({ summary, requests: recent, metric, label, details })}
    </>
  )
}
