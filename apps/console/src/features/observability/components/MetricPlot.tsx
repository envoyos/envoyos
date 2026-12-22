/**
 * Keyboard and pointer inspection of bounded telemetry buckets.
 * @stability unstable
 * @since 0.0.1
 */
import { useFormat } from "@envoyos/ui/format-provider"
import { useState } from "react"

import { humanize } from "../../../lib/humanize.ts"
import type { MetricChart } from "../model/metrics.ts"
import { outcome } from "../model/outcome.ts"

const palette = ["#419af5", "#22bd94", "#ef9650", "#ad85ed", "#ec6888", "#46baca"]

const colors = { failed: "#f56661", warning: "#eda343" }

const color = (label: string, index: number) => {
  const result = outcome(label)

  return result === "ok" ? palette[index % palette.length] : colors[result]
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
 * Keep gaps in missing samples and rescale the plot to the active legend.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function MetricPlot({ chart, aligned, inspect }: {
  chart: MetricChart
  aligned?: number | undefined
  inspect?: (cursor: number | undefined) => void
}) {
  const { series, times, unit } = chart
  const format = useFormat()
  const [local, setLocal] = useState<number>()
  const cursor = inspect ? aligned : local
  const setCursor = inspect ?? setLocal
  const [hidden, setHidden] = useState<Array<string>>([])
  const visible = series.filter((item) => !hidden.includes(item.name))
  const max = Math.max(1, ...visible.flatMap((item) => item.values.map((value) => value ?? 0)))
  const precision = 10 ** Math.floor(Math.log10(max / 4))
  const step = Math.max(unit === "ms" ? 0.01 : 1, Math.ceil(max / 4 / precision) * precision)
  const xOf = (index: number) => times.length === 1 ? 50 : index * 100 / (times.length - 1)
  const yOf = (value: number) => 100 - value * 25 / step
  const index = cursor === undefined ? undefined : Math.min(times.length - 1, cursor)
  const selected = index ?? times.length - 1
  const clock = (at: number) => format.time(at, { seconds: true })
  const amount = (value: number) =>
    unit === "ms" ? format.duration(value) : format.number(value, { maximumFractionDigits: 2 })
  const valueLabel = (value: number | null | undefined) => value == null ? "—" : amount(value)
  const legendWidth = Math.max(1, ...series.flatMap((item) => item.values.map((value) => valueLabel(value).length)))
  const label = (name: string) =>
    chart.name.endsWith("severity") || chart.name.endsWith("outcome")
      ? name.toLowerCase() === "warn" ? "Warning" : humanize(name)
      : name

  if (!times.length) return null

  return (
    <article className="@container min-w-0 rounded-xl border border-hairline bg-panel/40 px-4 py-3 text-xs tabular-nums">
      <header className="flex flex-wrap justify-between items-center gap-2">
        <h3 className="min-w-0 wrap-anywhere text-[13px] font-medium">{chart.name}</h3>
        <span className="text-fg-muted">
          {chart.truncated ? "Newest " : ""}
          {chart.count} {chart.count === 1 ? "sample" : "samples"}
        </span>
      </header>
      <div
        className="relative mt-6 mb-8 ml-14 mr-2 h-36 outline-offset-4 cursor-crosshair"
        role="slider"
        aria-label={chart.name}
        aria-valuemin={0}
        aria-valuemax={times.length - 1}
        aria-valuenow={selected}
        aria-valuetext={[
          clock(times[selected]),
          ...visible.map((item) =>
            item.name + " " +
            (item.values[selected] == null
              ? "unavailable"
              : unit === "ms"
              ? format.duration(item.values[selected])
              : format.number(item.values[selected], { maximumFractionDigits: 2 }) + " " + unit)
          )
        ].join(", ")}
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === "Home" || event.key === "End") {
            event.preventDefault()
            setCursor(event.key === "Home" ? 0 : times.length - 1)
            return
          }

          if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) {
            event.preventDefault()
            setCursor(
              Math.max(
                0,
                Math.min(times.length - 1, selected + (event.key === "ArrowLeft" || event.key === "ArrowDown" ? -1 : 1))
              )
            )
          }
        }}
        onFocus={() => setCursor(times.length - 1)}
        onBlur={() => setCursor(undefined)}
        onPointerLeave={(event) => {
          if (!event.currentTarget.matches(":focus-visible")) setCursor(undefined)
        }}
        onPointerMove={(event) => {
          const bounds = event.currentTarget.getBoundingClientRect()
          setCursor(Math.max(0, Math.round((event.clientX - bounds.left) / bounds.width * (times.length - 1))))
        }}
      >
        {[0, 1, 2, 3, 4].map((line) => (
          <div key={line} className="absolute w-full border-t border-hairline" style={{ top: line * 25 + "%" }}>
            <span className="absolute right-full mr-2 -translate-y-1/2 text-[11px] whitespace-nowrap text-fg-muted">
              {amount(step * (4 - line))}
            </span>
          </div>
        ))}
        <svg
          className="absolute size-full overflow-visible"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {series.map(({ name, values }, order) =>
            hidden.includes(name) ? null : (
              <g key={name} stroke={color(name, order)} fill="none">
                <path
                  vectorEffect="non-scaling-stroke"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                  // P99 often equals P95 in sparse buckets, so a dashed line keeps the P95 line visible beneath it.
                  strokeDasharray={name === "P99" ? "4 3" : undefined}
                  d={values.map((value, point) =>
                    value == null ? "" : (values[point - 1] == null ? "M" : "L") + xOf(point) + " " + yOf(value)
                  )
                    .join(" ")}
                />
                {values.map((value, point) =>
                  value != null && (index === point || values[point - 1] == null && values[point + 1] == null)
                    ? (
                      <path
                        key={point}
                        vectorEffect="non-scaling-stroke"
                        strokeWidth={index === point ? 6 : 3}
                        strokeLinecap="round"
                        d={"M" + xOf(point) + " " + yOf(value) + "h0.01"}
                      />
                    )
                    : null
                )}
              </g>
            )
          )}
        </svg>
        <div className="absolute inset-x-0 top-full mt-2 flex justify-between text-[11px] text-fg-muted [&_time:only-child]:mx-auto">
          {[...new Set([0, Math.floor(times.length / 2), times.length - 1])].map((point) => (
            <time
              key={point}
              dateTime={new Date(times[point]).toISOString()}
              title={format.dateTime(times[point], { seconds: true })}
            >
              {clock(times[point])}
            </time>
          ))}
        </div>
        {index !== undefined && (
          <div
            className="pointer-events-none absolute inset-y-0 border-l border-dashed border-icon"
            style={{ left: xOf(index) + "%" }}
          />
        )}
      </div>
      <footer className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-hairline pt-2 text-[11px]">
        <time
          className="font-mono text-fg-muted"
          dateTime={new Date(times[selected]).toISOString()}
          title={format.dateTime(times[selected], { seconds: true })}
        >
          {clock(times[selected])}
        </time>
        {series.map(({ name, values }, order) => (
          // The value sits beside the toggle, so the button's name is the series it shows or hides.
          <span key={name} className="flex max-w-full items-center gap-1.5">
            <button
              className="flex min-h-6 max-w-full items-center gap-1.5 text-fg-muted hover:text-fg focus-ring rounded-sm motion-safe:transition-colors aria-[pressed=false]:line-through"
              title={name}
              aria-disabled={!hidden.includes(name) && visible.length === 1}
              aria-pressed={!hidden.includes(name)}
              onClick={() => {
                if (hidden.includes(name)) setHidden(hidden.filter((item) => item !== name))
                else if (visible.length > 1) setHidden([...hidden, name])
              }}
            >
              {name === "P99"
                ? <span className="w-3 border-t-2 border-dashed" style={{ borderColor: color(name, order) }} />
                : <span className="h-0.5 w-3" style={{ background: color(name, order) }} />}
              <span className="truncate max-w-40">{label(name)}</span>
            </button>
            <span className="shrink-0 text-left font-mono text-fg" style={{ minWidth: legendWidth + "ch" }}>
              {valueLabel(values[selected])}
            </span>
          </span>
        ))}
      </footer>
    </article>
  )
}
