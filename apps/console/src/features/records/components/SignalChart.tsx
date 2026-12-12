/**
 * Distribution of the records returned by the telemetry provider.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"
import { display, type Entry, state } from "../model/records.ts"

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
  const samples = rows.filter((row) => typeof row.at === "number")
  if (!samples.length) return null

  const times = samples.map((row) => Number(row.at))
  const first = Math.min(...times)
  const last = Math.max(...times)
  const width = Math.max(1, Math.ceil((last - first + 1) / 36))
  const buckets = Array.from({ length: Math.ceil((last - first + 1) / width) }, (_, index) => ({
    start: first + width * index,
    count: 0,
    errors: 0,
    slowest: 0
  }))
  const durations: Array<number> = []
  for (const row of samples) {
    const bucket = buckets[Math.floor((Number(row.at) - first) / width)]!
    bucket.count++
    if (/error|fail|fatal|^2$/i.test(state(row))) bucket.errors++
    if (typeof row.durationMs === "number") {
      durations.push(row.durationMs)
      bucket.slowest = Math.max(bucket.slowest, row.durationMs)
    }
  }

  durations.sort((a, b) => a - b)
  const peak = Math.max(...buckets.map((bucket) => bucket.count))
  const errors = buckets.reduce((sum, bucket) => sum + bucket.errors, 0)
  const clock = (time: number) => new Date(time).toLocaleTimeString()
  const active = hover === undefined ? buckets.find((bucket) => bucket.start === range?.[0]) : buckets[hover]
  const stats = [
    [traces ? "Matching spans" : "Log entries", samples.length],
    ["Errors", errors],
    ...(traces && durations.length
      ? [
        ["Median", display("durationMs", durations[Math.ceil(durations.length / 2) - 1])],
        ["P95", display("durationMs", durations[Math.ceil(durations.length * .95) - 1])]
      ]
      : [])
  ]

  return (
    <section
      aria-label="Signal distribution"
      className="mx-3 my-4 rounded-lg border border-hairline bg-panel/30 tabular-nums @min-[720px]:mx-5"
    >
      <dl className="flex flex-wrap gap-x-8 gap-y-3 px-4 pt-3">
        {stats.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-fg-muted">{label}</dt>
            <dd className="mt-1 text-lg font-medium tracking-tight">{value}</dd>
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
          <button className="shrink-0 text-fg hover:underline" onClick={() => select(undefined)}>Clear range</button>
        )}
      </div>
      <div
        className="relative mx-4 flex h-24 items-stretch gap-px border-b border-hairline bg-[linear-gradient(to_bottom,var(--color-hairline)_1px,transparent_1px)] bg-size-[100%_33%]"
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
              className={"flex flex-1 flex-col justify-end items-center enabled:hover:bg-hover aria-pressed:bg-selected " +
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
  )
}
