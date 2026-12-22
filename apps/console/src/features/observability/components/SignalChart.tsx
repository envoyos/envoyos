/**
 * Distribution of the records returned by the telemetry provider.
 * @stability unstable
 * @since 0.0.1
 */
import { useFormat } from "@envoyos/ui/format-provider"
import { useState } from "react"

import { display } from "../../../lib/displayValue.ts"
import { distribution } from "../model/distribution.ts"
import type { Signals } from "../model/signal.ts"

type Range = readonly [number, number]

/**
 * Keep the chart scale fixed while inspecting a time bucket.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SignalChart({ signals: { rows, truncated }, traces, range, select }: {
  signals: Signals
  traces: boolean
  range: Range | undefined
  select: (range: Range | undefined) => void
}) {
  const format = useFormat()
  const [hover, setHover] = useState<number>()
  // The bar that takes Tab focus: the last one focused, so leaving and returning keeps the reader's place.
  const [stop, setStop] = useState<number>()
  const summary = distribution(rows)
  if (!summary) return null

  const clock = (time: number) => format.time(time, { seconds: true })
  const { warnings, samples, first, last, width, buckets, durations, peak, errors } = summary
  const tabStop = stop !== undefined && buckets[stop]?.count ? stop : buckets.findIndex((item) => item.count > 0)
  const active = hover === undefined ? buckets.find((bucket) => bucket.start === range?.[0]) : buckets[hover]
  const stats = [
    [
      truncated ? (traces ? "Newest traces" : "Newest log entries") : traces ? "Traces" : "Log entries",
      samples.length
    ],
    [traces ? "Failed" : "Errors", errors],
    ...traces
      ? []
      : [
        ["Warnings", warnings],
        ["Apps", new Set(samples.map((row) => row.app).filter(Boolean)).size]
      ],
    ...(traces && durations.length
      ? [
        ["Typical duration", display("durationMs", durations[Math.ceil(durations.length / 2) - 1], format)],
        [
          "Trace duration, 95th percentile",
          display("durationMs", durations[Math.ceil(durations.length * .95) - 1], format)
        ]
      ]
      : [])
  ]

  return (
    <div className="mx-3 mt-4 mb-2 @min-[720px]:mx-[22px]">
      <section
        aria-label="Signal distribution"
        className="@container min-w-0 rounded-xl border border-hairline bg-panel/40 tabular-nums"
      >
        <dl className="flex flex-wrap gap-x-6 gap-y-1 px-4 pt-3">
          {stats.map(([label, value]) => (
            <div key={label} className="flex items-baseline gap-1.5">
              <dt className="text-xs text-fg-muted">{label}</dt>
              <dd
                className={value && (label === "Errors" || label === "Failed")
                  ? "font-semibold text-danger-fg"
                  : value && label === "Warnings"
                  ? "font-semibold text-warning-fg"
                  : "font-semibold text-fg"}
              >
                {value}
              </dd>
            </div>
          ))}
        </dl>
        <div className="flex h-12 items-center justify-between gap-2 px-4 text-xs text-fg-muted @min-[460px]:h-9">
          {active ?
            (
              <span className="flex flex-wrap gap-x-2 gap-y-0.5">
                <time>{clock(active.start)}</time>
                <span>{active.count} {active.count === 1 ? "record" : "records"}</span>
                {!!active.errors && (
                  <span className="text-danger-fg">{active.errors} {active.errors === 1 ? "error" : "errors"}</span>
                )}
                {!!active.warnings && (
                  <span className="text-warning-fg">
                    {active.warnings} {active.warnings === 1 ? "warning" : "warnings"}
                  </span>
                )}
              </span>
            ) :
            <span>Select a bar to filter by time</span>}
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
          className="relative mx-4 flex h-16 items-stretch gap-px border-b border-hairline bg-[linear-gradient(to_bottom,var(--color-hairline)_1px,transparent_1px)] bg-size-[100%_33%]"
          onMouseLeave={() => setHover(undefined)}
        >
          {buckets.map(({ start, count, errors, warnings, slowest }, index) => {
            const selected = range?.[0] === start
            return (
              <button
                key={start}
                disabled={!count}
                aria-pressed={selected}
                aria-label={clock(start) + ", " + count + " records, " + errors + " errors, " + warnings +
                  " warnings"}
                title={traces && slowest ? "Longest span " + display("durationMs", slowest, format) : clock(start)}
                tabIndex={index === tabStop ? 0 : -1}
                onKeyDown={(event) => {
                  const keys = ["ArrowLeft", "ArrowRight", "Home", "End"]
                  if (!keys.includes(event.key)) return

                  event.preventDefault()
                  const buttons = Array.from(
                    event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>("button:enabled") ?? []
                  )
                  const position = buttons.indexOf(event.currentTarget)
                  const next = event.key === "Home" ? 0 : event.key === "End" ?
                    buttons.length - 1 :
                    position + (event.key === "ArrowLeft" ? -1 : 1)

                  buttons[next]?.focus()
                }}
                onFocus={() => {
                  setHover(index)
                  setStop(index)
                }}
                onBlur={() => setHover(undefined)}
                onMouseEnter={() => setHover(index)}
                onClick={() => select(selected ? undefined : [start, start + width])}
                className={"focus-ring rounded-t-sm flex flex-1 motion-safe:transition-opacity flex-col justify-end items-center enabled:hover:bg-hover enabled:active:bg-pressed aria-pressed:bg-selected " +
                  (range && !selected ? "opacity-40" : "")}
              >
                <span
                  className="w-full max-w-10 rounded-t-[2px] bg-danger/85"
                  style={{ height: errors / peak * 95 + "%" }}
                />
                <span
                  className="w-full max-w-10 bg-warning"
                  style={{ height: warnings / peak * 95 + "%" }}
                />
                <span
                  className="w-full max-w-10 rounded-t-[2px] bg-accent-solid/85"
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
    </div>
  )
}
