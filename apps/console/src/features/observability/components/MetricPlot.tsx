/**
 * Keyboard and pointer inspection of bounded telemetry buckets.
 * @stability unstable
 * @since 0.0.1
 */
import { AppIdentities, appName } from "@envoyos/react-host/AppLabel"
import { useFormat } from "@envoyos/ui/format-provider"
import { use, useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { humanize } from "../../../lib/humanize.ts"
import type { MetricChart } from "../model/metrics.ts"
import { operationName } from "../model/operationName.ts"
import { windowLabel } from "../model/window.ts"
import { chartPeak, MetricMarks, seriesColor } from "./MetricMarks.tsx"

// Series carry the raw outcome, app slug or operation they count, so each chart reads its own kind of name.
function useSeriesName(chart: string) {
  const apps = use(AppIdentities)

  return (name: string) => {
    if (chart.endsWith("by application")) return apps.get(name)?.name ?? appName(name)
    if (chart.endsWith("by operation")) return operationName(name)

    return name.toLowerCase() === "warn" ? "Warning" : chart.includes(" by ") ? humanize(name) : name
  }
}

/**
 * Compare buckets from the same signal without mixing independent log and trace clocks.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function MetricGrid({ charts }: { charts: ReadonlyArray<MetricChart> }) {
  const [cursor, setCursor] = useState<{ signal: string; index: number }>()

  return (
    <div className="grid gap-3 empty:hidden @min-[780px]:grid-cols-2 @min-[780px]:[&>article:only-child]:col-span-2">
      {charts.map((chart) => {
        const signal = chart.unit === "logs" ? "logs" : "traces"

        return (
          <MetricPlot
            key={chart.name}
            chart={chart}
            aligned={cursor?.signal === signal ? cursor.index : undefined}
            inspect={(index) =>
              setCursor((current) =>
                index === undefined
                  ? undefined
                  : current?.signal === signal && current.index === index
                  ? current
                  : { signal, index }
              )}
          />
        )
      })}
    </div>
  )
}

/**
 * One chart card. Without a cursor its legend shows each series over the whole window; the pointer or the arrow keys
 * show one bucket. A chart whose window holds no records says so in the same space.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function MetricPlot({ chart, aligned, inspect }: {
  chart: MetricChart
  aligned?: number | undefined
  inspect?: (cursor: number | undefined) => void
}) {
  const { count, name: title, series, times, truncated, unit, width } = chart
  const format = useFormat()
  const { view } = useScreen()
  const seriesName = useSeriesName(title)
  const [local, setLocal] = useState<number>()
  const [hidden, setHidden] = useState<ReadonlyArray<string>>([])
  const heading = (
    <header className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="min-w-0 wrap-anywhere text-[13px] font-medium">{title}</h3>
      {count > 0 && (
        <span className="text-fg-muted">
          {truncated ? "Newest " : ""}
          {format.number(count)} {count === 1 ? "sample" : "samples"}
        </span>
      )}
    </header>
  )

  if (!count) {
    return (
      <article className="grid min-w-0 content-start gap-3 rounded-xl border border-hairline bg-panel/40 px-4 py-3 text-xs">
        {heading}
        <p className="grid h-24 place-items-center text-fg-muted">No data for {windowLabel(view.since)}</p>
      </article>
    )
  }

  const cursor = inspect ? aligned : local
  const setCursor = inspect ?? setLocal
  const visible = series.filter((item) => !hidden.includes(item.name))
  const max = Math.max(1, chartPeak(chart, hidden))
  const precision = 10 ** Math.floor(Math.log10(max / 4))
  const step = Math.max(unit === "ms" ? 0.01 : 1, Math.ceil(max / 4 / precision) * precision)
  const last = times.length - 1
  const index = cursor === undefined ? undefined : Math.min(last, cursor)
  const selected = index ?? last
  const clock = (at: number) => format.time(at, { seconds: width < 60_000 })
  const amount = (value: number | null | undefined) =>
    value == null
      ? "—"
      : unit === "ms"
      ? format.duration(value)
      : format.number(value, { maximumFractionDigits: 2 })
  const legendWidth = Math.max(
    ...series.flatMap((item) => [item.total, ...item.values].map((value) => amount(value).length))
  )

  return (
    <article className="@container min-w-0 rounded-xl border border-hairline bg-panel/40 px-4 py-3 text-xs tabular-nums">
      {heading}
      <div
        className="focus-ring relative mt-5 mb-8 ml-13 h-36 rounded-sm outline-offset-4 cursor-crosshair"
        role="slider"
        aria-label={title}
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={selected}
        aria-valuetext={[
          clock(times[selected]!),
          ...visible.map((item) => {
            const value = item.values[selected]
            const text = value == null ? "unavailable" : amount(value) + (unit === "ms" ? "" : " " + unit)

            return seriesName(item.name) + " " + text
          })
        ].join(", ")}
        tabIndex={0}
        onKeyDown={(event) => {
          const moves: Record<string, number> = {
            Home: 0,
            End: last,
            ArrowLeft: selected - 1,
            ArrowDown: selected - 1,
            ArrowRight: selected + 1,
            ArrowUp: selected + 1
          }
          const next = moves[event.key]
          if (next === undefined) return

          event.preventDefault()
          setCursor(Math.max(0, Math.min(last, next)))
        }}
        onFocus={() => setCursor(last)}
        onBlur={() => setCursor(undefined)}
        onPointerLeave={(event) => {
          if (!event.currentTarget.matches(":focus-visible")) setCursor(undefined)
        }}
        onPointerMove={(event) => {
          const bounds = event.currentTarget.getBoundingClientRect()
          const position = Math.floor((event.clientX - bounds.left) / bounds.width * times.length)
          setCursor(Math.max(0, Math.min(last, position)))
        }}
      >
        {[0, 1, 2, 3, 4].map((line) => (
          <div key={line} className="absolute w-full border-t border-hairline" style={{ top: line * 25 + "%" }}>
            <span className="absolute right-full mr-2 -translate-y-1/2 text-[11px] whitespace-nowrap text-fg-muted">
              {amount(step * (4 - line))}
            </span>
          </div>
        ))}
        {index !== undefined && (
          <div
            className="pointer-events-none absolute inset-y-0 bg-hover"
            style={{ left: index * 100 / times.length + "%", width: 100 / times.length + "%" }}
          />
        )}
        <svg
          className="absolute size-full overflow-visible"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <MetricMarks chart={chart} hidden={hidden} top={step * 4} active={index} />
        </svg>
        <div className="absolute inset-x-0 top-full mt-2 flex justify-between text-[11px] text-fg-muted">
          {[times[0]!, times[Math.floor(times.length / 2)]!, times[last]! + width].map((at) => (
            <time key={at} dateTime={new Date(at).toISOString()} title={format.dateTime(at, { seconds: true })}>
              {clock(at)}
            </time>
          ))}
        </div>
      </div>
      <footer className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-hairline pt-2 text-[11px]">
        {index === undefined
          ? <span className="text-fg-muted">{unit === "ms" ? "Overall" : "Total"}</span>
          : (
            <time
              className="text-fg-muted"
              dateTime={new Date(times[index]!).toISOString()}
              title={format.dateTime(times[index]!, { seconds: true })}
            >
              {clock(times[index]!)}
            </time>
          )}
        {series.map(({ name, total, values }, order) => {
          const off = hidden.includes(name)

          return (
            // The value sits beside the toggle, so the button's name is the series it shows or hides.
            <span key={name} className="flex max-w-full items-center gap-1.5">
              <button
                className="focus-ring flex min-h-6 max-w-full items-center gap-1.5 rounded-sm text-fg-muted hover:text-fg motion-safe:transition-colors aria-[pressed=false]:line-through"
                aria-disabled={!off && visible.length === 1}
                aria-pressed={!off}
                onClick={() => {
                  if (off) setHidden(hidden.filter((item) => item !== name))
                  else if (visible.length > 1) setHidden([...hidden, name])
                }}
              >
                <span
                  className={unit === "ms" ? "h-0.5 w-3" : "size-2 rounded-[2px]"}
                  style={{ background: seriesColor(name, order) }}
                />
                <span className="max-w-40 truncate">{seriesName(name)}</span>
              </button>
              <span className="shrink-0 font-medium text-fg" style={{ minWidth: legendWidth + "ch" }}>
                {amount(index === undefined ? total : values[index])}
              </span>
            </span>
          )
        })}
      </footer>
    </article>
  )
}
