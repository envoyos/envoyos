/**
 * The marks of a metric chart: stacked bars for counts and lines for durations.
 * @stability unstable
 * @since 0.0.1
 */
import type { MetricChart } from "../model/metrics.ts"
import { outcome } from "../model/outcome.ts"

const palette = ["#419af5", "#22bd94", "#ef9650", "#ad85ed", "#ec6888", "#46baca"]

const results = { failed: "#f56661", warning: "#eda343" }

/**
 * A series' colour. A failed or warning outcome keeps its own colour in every chart.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export const seriesColor = (name: string, index: number) => {
  const result = outcome(name)

  return result === "ok" ? palette[index % palette.length]! : results[result]
}

/**
 * The top of a chart's scale: the tallest stack of bars, or the longest duration.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const chartPeak = ({ series, times, unit }: MetricChart, hidden: ReadonlyArray<string>) => {
  const shown = series.filter((item) => !hidden.includes(item.name))

  return Math.max(
    ...times.map((_, index) =>
      shown.reduce((peak, { values }) => {
        const value = values[index] ?? 0
        return unit === "ms" ? Math.max(peak, value) : peak + value
      }, 0)
    )
  )
}

/**
 * Draw every visible series in a box 100 wide and 100 high, where `top` is the value at its upper edge. A duration is
 * a point in each bucket that measured one, and the line only joins them. `active` marks the inspected bucket.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function MetricMarks({ chart: { series, times, unit }, hidden, top, active }: {
  chart: MetricChart
  hidden: ReadonlyArray<string>
  top: number
  active: number | undefined
}) {
  const step = 100 / times.length
  const height = (value: number) => value / top * 100

  if (unit !== "ms") {
    const base = times.map(() => 0)

    return series.map(({ name, values }, order) => {
      if (hidden.includes(name)) return null

      return (
        <g key={name} fill={seriesColor(name, order)}>
          {values.map((value, index) => {
            if (!value) return null
            base[index]! += height(value)

            return (
              <rect
                key={index}
                x={(index + .1) * step}
                width={.8 * step}
                y={100 - base[index]!}
                height={height(value)}
                opacity={active === undefined || active === index ? 1 : .45}
              />
            )
          })}
        </g>
      )
    })
  }

  // The first series is drawn last, so the typical duration stays on top of the slow ones.
  return series.map((item, order) => ({ ...item, order })).toReversed().map(({ name, values, order }) => {
    if (hidden.includes(name)) return null

    const points = values.flatMap((value, index) =>
      value === null ? [] : [{ index, at: (index + .5) * step + " " + (100 - height(value)) }]
    )

    return (
      <g key={name} stroke={seriesColor(name, order)} fill="none" vectorEffect="non-scaling-stroke">
        <path
          vectorEffect="non-scaling-stroke"
          strokeWidth="1.6"
          strokeLinejoin="round"
          // The slowest 1% often equals the slowest 5% in a quiet bucket, so a dashed line keeps the other visible.
          strokeDasharray={order === 2 ? "4 3" : undefined}
          d={points.map(({ at }, index) => (index ? "L" : "M") + at).join(" ")}
        />
        {points.map(({ at, index }) => (
          <path
            key={index}
            vectorEffect="non-scaling-stroke"
            strokeWidth={active === index ? 8 : 5}
            strokeLinecap="round"
            d={"M" + at + "h0.01"}
          />
        ))}
      </g>
    )
  })
}
