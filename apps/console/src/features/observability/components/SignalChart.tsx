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
import { MetricReading, ReadingRow } from "./MetricCounters.tsx"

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
  const time = (share: number) => display("durationMs", durations[Math.ceil(durations.length * share) - 1], format)

  return (
    <div className="mx-3 mt-4 mb-2 @min-[720px]:mx-[22px]">
      <section
        aria-label="Signal distribution"
        className="@container min-w-0 rounded-xl border border-hairline bg-panel/40 tabular-nums"
      >
        <ReadingRow bare>
          <MetricReading
            name={truncated ? (traces ? "Newest traces" : "Newest entries") : traces ? "Traces" : "Entries"}
            value={format.number(samples.length)}
          />
          <MetricReading
            name={traces ? "Failed" : "Errors"}
            tone={errors ? "danger" : "plain"}
            value={format.number(errors)}
          />
          {!traces && (
            <MetricReading name="Warnings" tone={warnings ? "warning" : "plain"} value={format.number(warnings)} />
          )}
          {traces && durations.length > 0 && (
            <>
              <MetricReading name="Typical" value={time(.5)} />
              <MetricReading name="Slowest 5%" value={time(.95)} />
            </>
          )}
        </ReadingRow>
        <div
          className="relative mx-4 mt-1 flex h-16 items-stretch gap-px border-b border-hairline bg-[linear-gradient(to_bottom,var(--color-hairline)_1px,transparent_1px)] bg-size-[100%_33%]"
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
                  className="w-full max-w-10 rounded-t-[2px] bg-danger-solid"
                  style={{ height: errors / peak * 95 + "%" }}
                />
                <span
                  className="w-full max-w-10 bg-warning-solid"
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
        <div className="flex min-h-10 items-center justify-between gap-3 px-4 py-1.5 text-[11px] text-fg-muted">
          <time>{clock(first)}</time>
          <div className="flex min-w-0 flex-wrap items-center justify-center gap-x-2">
            {active ?
              (
                <>
                  <time className="text-fg">{clock(active.start)}</time>
                  <span>{active.count} {active.count === 1 ? "record" : "records"}</span>
                  {!!active.errors && (
                    <span className="text-danger-fg">{active.errors} {active.errors === 1 ? "error" : "errors"}</span>
                  )}
                  {!!active.warnings && (
                    <span className="text-warning-fg">
                      {active.warnings} {active.warnings === 1 ? "warning" : "warnings"}
                    </span>
                  )}
                </>
              ) :
              <span>Select a bar to filter by time</span>}
            {range && (
              <button
                className="focus-ring min-h-6 shrink-0 rounded-md px-1.5 text-fg hover:bg-hover active:bg-pressed"
                onClick={() => select(undefined)}
              >
                Clear range
              </button>
            )}
          </div>
          <time>{clock(last)}</time>
        </div>
      </section>
    </div>
  )
}
