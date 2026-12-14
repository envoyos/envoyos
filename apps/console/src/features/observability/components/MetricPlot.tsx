import { useState } from "react"
import type { MetricChart } from "../model/metrics.ts"

const palette = ["#419af5", "#22bd94", "#ef9650", "#ad85ed", "#ec6888", "#46baca"]
const color = (label: string, index: number) =>
  /error|fail|fatal/i.test(label) ? "#f56661" : /warn/i.test(label) ? "#eda343" : palette[index % palette.length]
const clock = new Intl.DateTimeFormat(undefined, {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
  timeZone: "UTC"
})
const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 })

/** @stability unstable */
export function MetricPlot({ chart }: { chart: MetricChart }) {
  const { series, times, unit } = chart
  const [cursor, setCursor] = useState<number>()
  const [hidden, setHidden] = useState<Array<string>>([])
  const visible = series.filter((s) => !hidden.includes(s.name))
  const max = Math.max(1, ...visible.flatMap((s) => s.values.map((n) => n ?? 0)))
  const precision = 10 ** Math.floor(Math.log10(max / 4))
  const step = Math.max(unit === "ms" ? 0.01 : 1, Math.ceil(max / 4 / precision) * precision)
  const x = (index: number) => index * 100 / Math.max(1, times.length - 1)
  const y = (n: number) => 100 - n * 25 / step
  const index = cursor === undefined ? undefined : Math.min(times.length - 1, cursor)
  if (!times.length) return null
  return (
    <article className="min-w-0 rounded-lg border border-hairline bg-panel/50 px-4 py-3 text-xs tabular-nums">
      <header className="flex justify-between items-center gap-2">
        <h3 className="text-[13px] font-medium">{chart.name}</h3>
        <span className="text-fg-muted">{chart.count} samples</span>
      </header>
      <div
        className="relative mt-5 mb-8 ml-12 mr-2 h-36 outline-offset-4"
        role="slider"
        aria-label={chart.name}
        aria-valuemin={0}
        aria-valuemax={times.length - 1}
        aria-valuenow={index ?? times.length - 1}
        aria-valuetext={[
          clock.format(times[index ?? times.length - 1]) + " UTC",
          ...visible.map((item) => item.name + " " + (item.values[index ?? times.length - 1] ?? "unavailable"))
        ].join(", ")}
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault()
            setCursor(
              Math.max(
                0,
                Math.min(times.length - 1, (index ?? times.length - 1) + (event.key === "ArrowLeft" ? -1 : 1))
              )
            )
          }
        }}
        onFocus={() => setCursor(times.length - 1)}
        onBlur={() => setCursor(undefined)}
        onPointerLeave={() => setCursor(undefined)}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          setCursor(Math.max(0, Math.round((e.clientX - r.left) / r.width * (times.length - 1))))
        }}
      >
        {[0, 1, 2, 3, 4].map((n) => (
          <div key={n} className="absolute w-full border-t border-hairline" style={{ top: n * 25 + "%" }}>
            <span className="absolute right-full mr-2 -translate-y-1/2 text-[10px] whitespace-nowrap text-fg-muted">
              {number.format(step * (4 - n))}
              {unit === "ms" ? " ms" : ""}
            </span>
          </div>
        ))}
        <svg
          className="absolute size-full overflow-visible"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {series.map(({ name, values }, i) =>
            hidden.includes(name) ? null : (
              <g key={name} stroke={color(name, i)} fill="none">
                <path
                  vectorEffect="non-scaling-stroke"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                  d={values.map((n, j) => n == null ? "" : (values[j - 1] == null ? "M" : "L") + x(j) + " " + y(n))
                    .join(" ")}
                />
                {values.map((n, j) =>
                  n != null && (index === j || values[j - 1] == null && values[j + 1] == null)
                    ? (
                      <path
                        key={j}
                        vectorEffect="non-scaling-stroke"
                        strokeWidth={index === j ? 6 : 3}
                        strokeLinecap="round"
                        d={"M" + x(j) + " " + y(n) + "h0.01"}
                      />
                    )
                    : null
                )}
              </g>
            )
          )}
        </svg>
        <div className="absolute inset-x-0 top-full mt-2 flex justify-between text-[10px] text-fg-muted">
          {[...new Set([0, Math.floor(times.length / 2), times.length - 1])].map((j) => (
            <time key={j} title={new Date(times[j]).toISOString()}>{clock.format(times[j])}</time>
          ))}
        </div>
        {index !== undefined && (
          <div
            className="pointer-events-none absolute inset-y-0 border-l border-dashed border-icon"
            style={{ left: x(index) + "%" }}
          >
            <div
              className={"absolute top-1 z-10 min-w-32 rounded-md border border-hairline bg-panel p-2 shadow-lg " +
                (x(index) > 50 ? "right-2" : "left-2")}
            >
              <div className="text-fg-muted">{clock.format(times[index])}</div>
              {visible.map((s) => (
                <div key={s.name} className="mt-1 flex gap-3 justify-between">
                  <span className="max-w-28 truncate">{s.name}</span>
                  {s.values[index] == null ? "—" : number.format(s.values[index])}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      <footer className="flex flex-wrap gap-x-4 gap-y-1">
        {series.map(({ name }, i) => (
          <button
            key={name}
            className="flex items-center gap-1.5 text-fg-muted hover:text-fg aria-[pressed=false]:line-through"
            aria-pressed={!hidden.includes(name)}
            onClick={() => setHidden(hidden.includes(name) ? hidden.filter((k) => k !== name) : [...hidden, name])}
          >
            <span className="h-0.5 w-3" style={{ background: color(name, i) }} />
            {name}
          </button>
        ))}
      </footer>
    </article>
  )
}
