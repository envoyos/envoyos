/**
 * Daily AI usage as a chart.
 * @stability unstable
 * @since 0.0.1
 */
import { Chart, type ChartColor } from "@envoyos/ui/chart"
import { ViewMenu } from "@envoyos/ui/filter-menu"
import { makeFormat } from "@envoyos/ui/format"
import { useFormat } from "@envoyos/ui/format-provider"
import { useMemo } from "react"

import { rangeStart, type UsageRange, usageRanges } from "../atoms/usage.ts"
import { dimensionLabels, dimensions } from "../model/spend.ts"
import { type CostLine, dailyUsage, type Dimension, type Metric, metrics } from "../model/usage.ts"

const day = 86_400_000

const colors: ReadonlyArray<ChartColor> = ["accent", "sky", "leaf", "sun", "ember"]

const metricOptions = Object.entries(metrics).map(([value, label]) => ({ value, label }))

const splitOptions = [
  { value: "", label: "Total" },
  ...dimensions.map((key) => ({ value: key, label: "By " + dimensionLabels[key].toLowerCase() }))
]

const rangeOptions = usageRanges.map((range) => ({ value: String(range), label: "Last " + range + " days" }))

/**
 * What the chart shows, chosen in its header.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface UsageView {
  readonly metric: Metric
  readonly split: Dimension | undefined
  readonly days: UsageRange
}

/**
 * Daily totals of one metric, including days without usage. `nameOf` names a value of a dimension.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function UsageChart({ rows, view, change, nameOf }: {
  /** Rows inside the range. */
  rows: ReadonlyArray<CostLine>
  view: UsageView
  change: (view: UsageView) => void
  nameOf: (dimension: Dimension, id: string) => string
}) {
  const format = useFormat()
  // Usage rows are UTC days, so their labels must not shift into the viewer's zone.
  const utc = useMemo(() => makeFormat({ ...format.settings, timeZone: "UTC" }), [format.settings])

  const { metric, split, days } = view
  const start = rangeStart(days)
  const total = rows.reduce((sum, row) => sum + row[metric], 0)
  const series = dailyUsage(rows, { metric, dimension: split, start, days }).map(({ id, values }, index) => ({
    key: "series-" + index,
    label: id === undefined ? "Others" : split ? nameOf(split, id) : metrics[metric],
    values,
    color: colors[index] ?? "accent"
  }))

  return (
    <section
      aria-label="Daily usage"
      className="panel-surface min-w-0 rounded-xl bg-panel shadow-card"
    >
      <header className="flex flex-wrap items-center gap-2 px-4 pt-3 text-xs">
        <ViewMenu
          raised
          label="Show"
          value={metric}
          options={metricOptions}
          onValueChange={(value) => {
            const next = metricOptions.find((option) => option.value === value)
            if (next) change({ ...view, metric: next.value as Metric })
          }}
        />
        <ViewMenu
          raised
          label="Split"
          value={split ?? ""}
          options={splitOptions}
          onValueChange={(value) => change({ ...view, split: dimensions.find((key) => key === value) })}
        />
        <span className="ml-auto flex items-center gap-2">
          <strong className="text-[13px] font-medium text-fg tabular-nums">
            {metric === "cost" ? format.money(total) : format.number(total)}
          </strong>
          <ViewMenu
            raised
            label="Date range"
            value={String(days)}
            options={rangeOptions}
            onValueChange={(value) =>
              change({ ...view, days: usageRanges.find((range) => String(range) === value) ?? 30 })}
          />
        </span>
      </header>
      <div className="min-w-0 p-4">
        {total > 0
          ? (
            <Chart
              type={series.length > 1 ? "line" : metric === "requests" ? "bar" : "area"}
              label={"Daily " + metrics[metric].toLowerCase()}
              height={200}
              labels={Array.from({ length: days }, (_, offset) => utc.date(start + offset * day))}
              series={series}
              {...(metric === "cost"
                ? {
                  format: (amount: number) => format.money(amount, { exact: true }),
                  axisFormat: (amount: number) => format.money(amount)
                }
                : {})}
            />
          )
          : (
            <p className="grid h-[200px] place-items-center text-[13px] text-fg-muted">
              Nothing used in the last {days} days.
            </p>
          )}
      </div>
    </section>
  )
}
