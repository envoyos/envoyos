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

  const { warnings, samples, first, last, width, buckets, durations, peak, errors } = summary
  const clock = (time: number) => new Date(time).toLocaleTimeString(undefined, { hourCycle: "h23", timeZone: "UTC" })
  const active = hover === undefined ? buckets.find((bucket) => bucket.start === range?.[0]) : buckets[hover]
  const chart = traces ? metricCharts(rows, [])[0] : metricCharts([], rows)[0]
  const stats = [
    [traces ? "Traces" : "Log entries", samples.length],
    ["Errors", errors],
    ...traces
      ? []
      : [
        ["Warnings", warnings],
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
    <div className="mx-3 mt-4 mb-3 grid gap-3 @min-[720px]:mx-[22px] @min-[860px]:grid-cols-2">
      <section
        aria-label="Signal distribution"
        className="@container min-w-0 rounded-lg border border-hairline bg-panel/50 tabular-nums"
      >
        <dl className="grid grid-cols-2 gap-3 px-4 pt-3 @min-[390px]:grid-cols-4">
          {stats.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-fg-muted">{label}</dt>
              <dd className="mt-1 text-base font-medium tracking-tight wrap-anywhere">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="flex h-14 items-center justify-between gap-2 px-4 text-xs text-fg-muted @min-[460px]:h-10">
          {active ?
            (
              <span className="flex flex-wrap gap-x-2 gap-y-0.5">
                <time>{clock(active.start)} UTC</time>
                <span>{active.count} {active.count === 1 ? "record" : "records"}</span>
                {!!active.errors && (
                  <span className="text-danger">{active.errors} {active.errors === 1 ? "error" : "errors"}</span>
                )}
                {!!active.warnings && (
                  <span className="text-warning-fg">
                    {active.warnings} {active.warnings === 1 ? "warning" : "warnings"}
                  </span>
                )}
              </span>
            ) :
            <span>Select a time range (UTC)</span>}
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
          {buckets.map(({ start, count, errors, warnings, slowest }, index) => {
            const selected = range?.[0] === start
            return (
              <button
                key={start}
                disabled={!count}
                aria-pressed={selected}
                aria-label={clock(start) + " UTC, " + count + " records, " + errors + " errors, " + warnings +
                  " warnings"}
                title={traces && slowest ? "Longest span " + display("durationMs", slowest) : clock(start)}
                tabIndex={index === buckets.findIndex((item) => item.count > 0) ? 0 : -1}
                onKeyDown={(event) => {
                  const keys = ["ArrowLeft", "ArrowRight", "Home", "End"]
                  if (!keys.includes(event.key)) return

                  event.preventDefault()
                  const buttons = event.currentTarget.parentElement!.querySelectorAll<HTMLButtonElement>(
                    "button:enabled"
                  )
                  const position = Array.from(buttons).indexOf(event.currentTarget)
                  const next = event.key === "Home" ? 0 : event.key === "End" ?
                    buttons.length - 1 :
                    position + (event.key === "ArrowLeft" ? -1 : 1)

                  buttons[next]?.focus()
                }}
                onFocus={() => setHover(index)}
                onBlur={() => setHover(undefined)}
                onMouseEnter={() => setHover(index)}
                onClick={() => select(selected ? undefined : [start, start + width])}
                className={"focus-ring rounded-t-sm flex flex-1 motion-safe:transition-opacity flex-col justify-end items-center enabled:hover:bg-hover enabled:active:bg-pressed aria-pressed:bg-selected " +
                  (range && !selected ? "opacity-40" : "")}
              >
                <span
                  className="w-full max-w-7 rounded-t-[2px] bg-danger/85"
                  style={{ height: errors / peak * 95 + "%" }}
                />
                <span
                  className="w-full max-w-7 bg-warning"
                  style={{ height: warnings / peak * 95 + "%" }}
                />
                <span
                  className="w-full max-w-7 rounded-t-[2px] bg-accent-solid/85"
                  style={{ height: (count - errors - warnings) / peak * 95 + "%" }}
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
