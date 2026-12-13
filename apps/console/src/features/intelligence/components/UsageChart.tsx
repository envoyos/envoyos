import { Chart } from "@envoyos/ui/chart"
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
  { rows, children }: {
    rows: ReadonlyArray<Entry>
    children?: (summary: ReadonlyArray<Entry>, requests: ReadonlyArray<Entry>) => ReactNode
  }
) {
  const [period, setPeriod] = useState("30 days")
  const [metric, setMetric] = useState<typeof metrics[number][0]>("cost")
  const length = parseInt(period, 10)
  const start = (Math.floor(Date.now() / day) - length + 1) * day
  const summary = rows.filter((row) => typeof row.day === "number" && row.day >= start)
  const recent = rows.filter((row) => typeof row.started === "number" && row.started >= start)
  const values = Array.from({ length }, () => 0)
  for (const row of summary) {
    const index = (Number(row.day) - start) / day
    if (index >= 0 && index < length) values[index] = (values[index] ?? 0) + Number(row[metric] ?? 0)
  }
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
        <Chart
          type={metric === "requests" ? "bar" : "area"}
          label={"Daily " + label}
          height={178}
          labels={values.map((_, i) => date.format(start + i * day))}
          series={[{ key: metric, label, values }]}
          {...(metric === "cost"
            ? { format: usd, axisFormat: (n: number) => "$" + Number((n / 1_000_000).toFixed(6)) }
            : {})}
        />
      </section>
      {children?.(summary, recent)}
    </>
  )
}
