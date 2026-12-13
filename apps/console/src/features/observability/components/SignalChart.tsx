/**
 * Distribution of the records returned by the telemetry provider.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"
import { display, type Entry } from "../../../lib/records.ts"

import { distribution } from "../model/distribution.ts"
import { metricCharts } from "../model/metrics.ts"
import { MetricPlot } from "./MetricPlot.tsx"

type Range = readonly [number, number]

/**
 * Keep the chart scale fixed while inspecting a time bucket.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SignalChart({ rows, traces, range, select }: {
  rows: ReadonlyArray<Entry>
  traces: boolean
  range: Range | undefined
  select: (range: Range | undefined) => void
}) {
  const [hover, setHover] = useState<number>()
  const summary = distribution(rows)
  if (!summary) return null

  const { samples, first, last, width, buckets, durations, peak, errors } = summary
  const clock = (time: number) => new Date(time).toLocaleTimeString()
  const active = hover === undefined ? buckets.find((bucket) => bucket.start === range?.[0]) : buckets[hover]
  const chart = traces ? metricCharts(rows, [])[0] : metricCharts([], rows)[0]
  const stats = [
    [traces ? "Traces" : "Log entries", samples.length],
    ["Errors", errors],
    ...traces
      ? []
      : [
        ["Warnings", samples.filter((row) => row.outcome === "warning").length],
        ["Applications", new Set(samples.map((row) => row.app).filter(Boolean)).size]
      ],
    ...(traces && durations.length
      ? [
        ["Median", display("durationMs", durations[Math.ceil(durations.length / 2) - 1])],
        ["P95", display("durationMs", durations[Math.ceil(durations.length * .95) - 1])]
      ]
      : [])
  ]

  return (
    <div className="mx-3 mt-4 mb-2 grid gap-3 @min-[720px]:mx-[22px] @min-[860px]:grid-cols-2">
      <section
        aria-label="Signal distribution"
        className="min-w-0 rounded-lg border border-hairline bg-panel/50 tabular-nums"
      >
        <dl className="flex flex-wrap gap-x-5 gap-y-3 px-4 pt-3">
          {stats.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-fg-muted">{label}</dt>
              <dd className="mt-1 font-mono text-lg font-medium tracking-tight">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="flex items-center justify-between gap-2 px-4 py-2 text-xs text-fg-muted">
          <span>
            {active
              ? clock(active.start) + "  " + active.count + " records  " + active.errors + " errors"
              : "Returned records over time"}
          </span>
          {range && (
            <button
              className="focus-ring rounded-md px-1.5 py-1 shrink-0 text-fg hover:bg-hover active:bg-pressed"
              onClick={() => select(undefined)}
            >
              Clear range
            </button>
          )}
        </div>
        <div
          className="relative mx-4 flex h-28 items-stretch gap-px border-b border-hairline bg-[linear-gradient(to_bottom,var(--color-hairline)_1px,transparent_1px)] bg-size-[100%_33%]"
          onMouseLeave={() => setHover(undefined)}
        >
          {buckets.map(({ start, count, errors, slowest }, index) => {
            const selected = range?.[0] === start
            return (
              <button
                key={start}
                disabled={!count}
                aria-pressed={selected}
                aria-label={clock(start) + ", " + count + " records, " + errors + " errors"}
                title={traces && slowest ? "Longest span " + display("durationMs", slowest) : clock(start)}
                onFocus={() => setHover(index)}
                onBlur={() => setHover(undefined)}
                onMouseEnter={() => setHover(index)}
                onClick={() => select(selected ? undefined : [start, start + width])}
                className={"focus-ring rounded-t-sm flex flex-1 flex-col justify-end items-center enabled:hover:bg-hover enabled:active:bg-pressed aria-pressed:bg-selected " +
                  (range && !selected ? "opacity-40" : "")}
              >
                <span
                  className="w-full max-w-7 rounded-t-[2px] bg-danger/85"
                  style={{ height: errors / peak * 95 + "%" }}
                />
                <span
                  className="w-full max-w-7 rounded-t-[2px] bg-accent-solid/85"
                  style={{ height: (count - errors) / peak * 95 + "%" }}
                />
              </button>
            )
          })}
        </div>
        <div className="flex justify-between px-4 py-2 text-[11px] text-fg-muted">
          <time>{clock(first)}</time>
          <time>{clock(last)}</time>
        </div>
      </section>
      {chart && <MetricPlot chart={chart} />}
    </div>
  )
}
