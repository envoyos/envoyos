import { Chart, type ChartColor } from "@envoyos/ui/chart"
import { ViewMenu } from "@envoyos/ui/filter-menu"
import { type ReactNode, useState } from "react"
import type { Entry } from "../../../lib/records.ts"
import { usd } from "../model/spend.ts"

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
  { rows, children, dimension, names }: {
    rows: ReadonlyArray<Entry>
    dimension?: string
    names?: ReadonlyMap<string, string>
    children?: (summary: ReadonlyArray<Entry>, requests: ReadonlyArray<Entry>) => ReactNode
  }
) {
  const [period, setPeriod] = useState("30 days")
  const [metric, setMetric] = useState<typeof metrics[number][0]>("cost")
  const length = parseInt(period, 10)
  const start = (Math.floor(Date.now() / day) - length + 1) * day
  const summary = rows.filter((row) => typeof row.day === "number" && row.day >= start)
  const recent = rows.filter((row) => typeof row.started === "number" && row.started >= start)
  const totals = new Map<string, number>()
  const seriesName = (row: Entry) => {
    if (!dimension) return "Total"
    const name = String(row[dimension] ?? "Unassigned")
    return dimension === "app" ? names?.get(name) ?? name : name
  }

  for (const row of summary) {
    const name = seriesName(row)
    totals.set(name, (totals.get(name) ?? 0) + Number(row[metric] ?? 0))
  }
  const ranking = [...totals].sort((a, b) => b[1] - a[1])
  const colors: Array<ChartColor> = ["accent", "sky", "leaf", "sun", "ember"]
  const series = ranking.slice(0, 5).map(([name], index) => ({
    key: "series-" + index,
    label: index === 4 && ranking.length > 5 ? "Others" : name,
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
      <section aria-label="Daily usage" className="grid min-w-0 gap-3 rounded-lg border border-hairline p-4">
        <header className="flex flex-wrap items-center justify-between gap-2 text-xs text-fg-muted">
          <h2 className="font-medium">Daily usage · UTC</h2>
          <ViewMenu
            raised
            label="Date range"
            value={period}
            options={["7 days", "30 days", "90 days"]}
            change={setPeriod}
          />
        </header>
        <div className="grid grid-cols-2 @min-[480px]:grid-cols-3 @min-[840px]:grid-cols-6 gap-1">
          {metrics.map(([key, name]) => {
            const total = summary.reduce((sum, row) => sum + Number(row[key] ?? 0), 0)
            return (
              <button
                key={key}
                type="button"
                aria-pressed={metric === key}
                onClick={() => setMetric(key)}
                className="focus-ring grid min-w-0 gap-1 rounded-md p-2 text-left hover:bg-hover border border-transparent aria-pressed:border-accent-solid/25 aria-pressed:bg-accent-solid/10 aria-pressed:text-accent"
              >
                <span className="text-xs text-fg-muted">{name}</span>
                <strong className="truncate text-lg font-medium tracking-tight tabular-nums">
                  {key === "cost" ? usd(total) : total.toLocaleString()}
                </strong>
              </button>
            )
          })}
        </div>
        {series.length ?
          (
            <Chart
              type={series.length > 1 ? "line" : metric === "requests" ? "bar" : "area"}
              label={"Daily " + label}
              height={194}
              labels={Array.from({ length }, (_, i) => date.format(start + i * day))}
              series={series}
              {...(metric === "cost"
                ? { format: usd, axisFormat: (n: number) => "$" + Number((n / 1_000_000).toFixed(6)) }
                : {})}
            />
          ) :
          <p className="py-8 text-center text-fg-muted">No usage for this period.</p>}
        <dl className="grid grid-cols-2 gap-3 border-t border-hairline pt-3 text-xs @min-[780px]:grid-cols-5">
          {[
            ["Reserved", usd(held)],
            ["Spend per request", count ? usd(spent / count) : "—"],
            ["Month forecast", forecast ?? "Insufficient history"],
            ["Recent failures", recent.length ? (failures * 100 / recent.length).toFixed(1) + "%" : "—"],
            [
              "Recent P95 latency",
              durations.length ? durations[Math.ceil(.95 * durations.length) - 1]!.toLocaleString() + " ms" : "—"
            ]
          ].map(([name, value]) => (
            <div key={name}>
              <dt className="text-fg-muted">{name}</dt>
              <dd className="mt-1 tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="text-[11px] text-fg-subtle">
          Recent metrics use up to 500 requests. The forecast uses completed UTC days this month.
        </p>
      </section>
      {children?.(summary, recent)}
    </>
  )
}
