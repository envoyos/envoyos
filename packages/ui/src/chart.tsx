import { type ReactNode, useCallback, useMemo } from "react"

import {
  areaY,
  barY,
  type ChartCurve,
  type ChartTheme,
  defineChart,
  dot,
  group,
  lineY,
  whenFocused
} from "@tanstack/charts"
import { crosshair } from "@tanstack/charts/crosshair"
import { Chart as ChartSurface, type ChartTooltipBodyRenderContext } from "@tanstack/charts/react/tooltip"
import { scaleBand } from "@tanstack/charts/scales/band"
import { scaleLinear } from "@tanstack/charts/scales/linear"
import { scalePoint } from "@tanstack/charts/scales/point"
import { tooltip } from "@tanstack/charts/tooltip"

import { TextMorph } from "torph/react"

import { Badge } from "./badge.tsx"
import { cn } from "./lib/cn.ts"
import { compactNumber, type Point, smoothPath } from "./lib/data-chart.ts"
import { cssBezier, ease } from "./lib/motion.ts"

export type ChartColor = "accent" | "sky" | "leaf" | "sun" | "ember" | "ink"

export const CHART_COLORS: Record<ChartColor, string> = {
  accent: "var(--color-accent)",
  sky: "var(--color-sky)",
  leaf: "var(--color-leaf)",
  sun: "var(--color-sun)",
  ember: "var(--color-ember)",
  ink: "var(--color-ink)"
}

const DOT_CLASS: Record<ChartColor, string> = {
  accent: "bg-accent",
  sky: "bg-sky",
  leaf: "bg-leaf",
  sun: "bg-sun",
  ember: "bg-ember",
  ink: "bg-ink"
}

export interface ChartSeries {
  readonly key: string
  readonly label: string
  readonly values: ReadonlyArray<number>
  readonly color?: ChartColor
}

interface Row {
  readonly id: string
  readonly label: string
  readonly key: string
  readonly series: string
  readonly value: number
  readonly color: string
}

const SNAPPY = cssBezier(ease.snappy)

/**
 * Lines are `ink` at low alpha rather than the opaque light hairline, so the grid sits on any
 * surface and flips with the theme (black on light, white on dark).
 */
const GRID_LINE = "color-mix(in srgb, var(--color-ink) 10%, transparent)"
const CROSSHAIR_LINE = "color-mix(in srgb, var(--color-ink) 22%, transparent)"
const HOVER_BAND = "color-mix(in srgb, var(--color-ink) 8%, transparent)"

const THEME: Partial<ChartTheme> = {
  foreground: "var(--color-fg)",
  muted: "var(--color-fg-subtle)",
  grid: GRID_LINE,
  background: "transparent",
  palette: [CHART_COLORS.accent, CHART_COLORS.sky, CHART_COLORS.leaf, CHART_COLORS.sun]
}

const GRID = { stroke: GRID_LINE, strokeOpacity: 1, strokeWidth: 1 } as const
const TICK_LABELS = { fontSize: 12, thin: { minGap: 18 } } as const

/** Monotone smoothing that never overshoots a data point, so a flat run stays flat. */
const SMOOTH: ChartCurve = {
  line: (points) => smoothPath(toPoints(points)),
  area: (top, bottom) => {
    const upper = smoothPath(toPoints(top))
    const lower = toPoints(bottom).toReversed()
    return `${upper}${lower.map((point) => `L${point.x},${point.y}`).join("")}Z`
  }
}

function toPoints(points: ReadonlyArray<readonly [number, number]>): Array<Point> {
  return points.map(([x, y]) => ({ x, y }))
}

function toRows(labels: ReadonlyArray<string>, series: ReadonlyArray<ChartSeries>): Array<Row> {
  return series.flatMap((entry) =>
    labels.map((label, index) => ({
      id: `${entry.key}:${label}`,
      label,
      key: entry.key,
      series: entry.label,
      value: entry.values[index] ?? 0,
      color: CHART_COLORS[entry.color ?? "accent"]
    }))
  )
}

const gradientId = (key: string) => `fill-${key.replaceAll(/[^a-zA-Z0-9-]/g, "")}`

const colorOf = (row: Row) => row.color
const fillOf = (row: Row) => `url(#${gradientId(row.key)})`

const SURFACE =
  "relative w-full [&_.ts-chart-host]:outline-none [&_.ts-chart-host:focus-visible]:rounded-md [&_.ts-chart-host:focus-visible]:shadow-focus"

export type ChartProps = {
  readonly type?: "area" | "line" | "bar"
  readonly labels: ReadonlyArray<string>
  readonly series: ReadonlyArray<ChartSeries>
  /** Describes the chart for screen readers. */
  readonly label: string
  /** Read after the label, for the takeaway a sighted reader gets at a glance. */
  readonly description?: string
  readonly height?: number
  readonly format?: (value: number) => string
  readonly axisFormat?: (value: number) => string
  readonly className?: string
}

/**
 * Area, line and bar charts on TanStack Charts, on a hairline grid. A tooltip in the page theme follows focus.
 */
export function Chart({
  type = "area",
  labels,
  series,
  label,
  description,
  height = 240,
  format = compactNumber,
  axisFormat = compactNumber,
  className
}: ChartProps) {
  const definition = useMemo(() => {
    const rows = toRows(labels, series)
    const perSeries = series.map((entry) => rows.filter((row) => row.key === entry.key))
    const y = {
      scale: scaleLinear,
      nice: true,
      grid: GRID,
      axis: {
        line: false,
        ticks: { count: 4, size: 0, padding: 10, format: axisFormat },
        tickLabels: TICK_LABELS
      }
    }
    const xAxis = { line: false, ticks: { size: 0, padding: 10 }, tickLabels: TICK_LABELS }
    // Beside the focused point rather than above it, so the tooltip never covers the bar or dot it describes.
    const tooltipOptions = { use: tooltip, placement: ["right", "left"] as const, offset: 16 }

    if (type === "bar") {
      return defineChart({
        marks: [
          crosshair({
            x: { band: { fill: HOVER_BAND, fillOpacity: 1, radius: 8, inset: -4 } },
            y: false
          }),
          barY(rows, {
            x: "label",
            y: "value",
            z: "key",
            key: "id",
            fill: colorOf,
            radius: { end: 6 },
            maxThickness: 36,
            ...(series.length > 1 ? { layout: group() } : {})
          })
        ],
        scales: { x: { scale: () => scaleBand<string>().padding(0.34), axis: xAxis }, y },
        theme: THEME,
        focus: "group-x",
        svgAnimation: false,
        tooltip: tooltipOptions
      })
    }

    return defineChart({
      marks: [
        ...(type === "area"
          ? [
            areaY(rows, {
              x: "label",
              y1: 0,
              y2: "value",
              z: "key",
              key: "id",
              fill: fillOf,
              fillOpacity: 1,
              curve: SMOOTH
            })
          ]
          : []),
        crosshair({ x: { stroke: CROSSHAIR_LINE, strokeWidth: 1 }, y: false }),
        lineY(rows, {
          x: "label",
          y: "value",
          z: "key",
          key: "id",
          stroke: colorOf,
          strokeWidth: 2.25,
          curve: SMOOTH
        }),
        ...perSeries.map((entryRows, index) =>
          whenFocused(
            dot(entryRows, {
              id: `focus-${series[index]?.key ?? index}`,
              x: "label",
              y: "value",
              key: "id",
              r: 5,
              fill: "var(--color-bg)",
              stroke: entryRows[0]?.color ?? CHART_COLORS.accent,
              strokeWidth: 2.5
            }),
            { match: "x" }
          )
        )
      ],
      scales: { x: { scale: () => scalePoint<string>().padding(0.02), axis: xAxis }, y },
      gradients: series.map((entry) => {
        const color = CHART_COLORS[entry.color ?? "accent"]
        return {
          id: gradientId(entry.key),
          x1: 0,
          y1: 0,
          x2: 0,
          y2: 1,
          stops: [
            { offset: 0, color, opacity: 0.22 },
            { offset: 1, color, opacity: 0 }
          ]
        }
      }),
      theme: THEME,
      focus: "group-x",
      maxFocusDistance: Number.POSITIVE_INFINITY,
      svgAnimation: false,
      tooltip: tooltipOptions
    })
  }, [axisFormat, labels, series, type])

  const renderTooltipBody = useCallback(
    ({ points }: ChartTooltipBodyRenderContext<unknown>) => <TooltipBody points={points} format={format} />,
    [format]
  )

  return (
    <div className={cn(SURFACE, className)}>
      {series.length > 1 ?
        (
          <ul
            className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-fg-muted"
            aria-hidden="true"
          >
            {series.map((entry) => (
              <li key={entry.key} className="flex items-center gap-1.5">
                <span className={cn("size-2 rounded-full", DOT_CLASS[entry.color ?? "accent"])} />
                {entry.label}
              </li>
            ))}
          </ul>
        ) :
        null}
      <ChartSurface
        definition={definition}
        height={height}
        ariaLabel={label}
        {...(description ? { ariaDescription: description } : {})}
        renderTooltipBody={renderTooltipBody}
      />
    </div>
  )
}

function isRow(value: unknown): value is Row {
  return typeof value === "object" && value !== null && "series" in value && "value" in value
}

function TooltipBody({
  points,
  format
}: {
  readonly points: ReadonlyArray<{ readonly datum: unknown }>
  readonly format: (value: number) => string
}) {
  const rows = points.map((point) => point.datum).filter(isRow)
  const first = rows[0]
  if (!first) {
    return null
  }
  return (
    <div className="flex min-w-[140px] flex-col gap-0.5 rounded-[10px] bg-popover px-3 py-2 text-[13px] leading-[18px] text-fg shadow-popover">
      <p className="mb-0.5 font-medium text-fg-subtle">{first.label}</p>
      {rows.map((row) => (
        <p key={row.id} className="flex items-center gap-2">
          <ColorDot color={row.color} />
          <span className="text-fg-muted">{row.series}</span>
          <span className="ml-auto pl-3 font-semibold tabular">
            <TextMorph ease={SNAPPY} duration={200}>
              {format(row.value)}
            </TextMorph>
          </span>
        </p>
      ))}
    </div>
  )
}

const DOT_BY_VALUE = new Map(
  (Object.keys(CHART_COLORS) as Array<ChartColor>).map((key) => [CHART_COLORS[key], key] as const)
)

function ColorDot({ color }: { readonly color: string }) {
  const key = DOT_BY_VALUE.get(color) ?? "accent"
  return (
    <span
      className={cn("size-2 shrink-0 rounded-full", DOT_CLASS[key])}
    />
  )
}

export type Trend = "up" | "down" | "flat"

export type ChartCardProps = {
  readonly title: string
  readonly value: string
  readonly delta?: string
  readonly trend?: Trend
  /** Range picker or other controls, top right. */
  readonly actions?: ReactNode
  readonly children: ReactNode
  readonly className?: string
}

/** Title, a big figure that morphs when the range changes, a delta badge and the chart. */
export function ChartCard({
  title,
  value,
  delta,
  trend = "up",
  actions,
  children,
  className
}: ChartCardProps) {
  return (
    <section
      aria-label={title}
      className={cn(
        "flex w-full flex-col gap-4 rounded-lg bg-panel p-4 shadow-card sm:p-5",
        className
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h3 className="text-[15px] font-medium text-fg-muted">{title}</h3>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className="font-display text-[34px] leading-10 font-semibold tracking-[-0.03em] text-ink tabular">
              <TextMorph ease={SNAPPY}>{value}</TextMorph>
            </span>
            {delta ?
              (
                <Badge
                  tone={trend === "down" ? "danger" : trend === "flat" ? "neutral" : "live"}
                  size="sm"
                >
                  <TextMorph ease={SNAPPY}>{delta}</TextMorph>
                </Badge>
              ) :
              null}
          </div>
        </div>
        {actions}
      </div>
      {children}
    </section>
  )
}

export type SparklineProps = {
  readonly values: ReadonlyArray<number>
  readonly color?: ChartColor
  readonly height?: number
  readonly label: string
  readonly className?: string
}

interface SparkRow {
  readonly index: number
  readonly value: number
}

const NO_AXIS = { axis: false } as const

/** A small area line with the latest point marked and pulsing. */
export function Sparkline({
  values,
  color = "accent",
  height = 44,
  label,
  className
}: SparklineProps) {
  const definition = useMemo(() => {
    const stroke = CHART_COLORS[color]
    const rows: Array<SparkRow> = values.map((value, index) => ({ index, value }))
    const last = rows.slice(-1)
    const fill = `spark-${color}`
    // The area fills down to the lowest value, not zero, so a small move on a large number still shows its shape.
    const floor = Math.min(...values)
    return defineChart({
      marks: [
        areaY(rows, {
          x: "index",
          y1: floor,
          y2: "value",
          fill: `url(#${fill})`,
          fillOpacity: 1,
          curve: SMOOTH
        }),
        lineY(rows, { x: "index", y: "value", stroke, strokeWidth: 2, curve: SMOOTH }),
        dot(last, { x: "index", y: "value", r: 7, fill: stroke, fillOpacity: 0.2 }),
        dot(last, {
          x: "index",
          y: "value",
          r: 3.5,
          fill: stroke,
          stroke: "var(--color-bg)",
          strokeWidth: 1.5
        })
      ],
      scales: {
        x: { scale: scaleLinear, ...NO_AXIS },
        y: { scale: scaleLinear, ...NO_AXIS }
      },
      gradients: [
        {
          id: fill,
          x1: 0,
          y1: 0,
          x2: 0,
          y2: 1,
          stops: [
            { offset: 0, color: stroke, opacity: 0.2 },
            { offset: 1, color: stroke, opacity: 0 }
          ]
        }
      ],
      margin: 4,
      theme: THEME,
      pointer: false,
      keyboard: false,
      tooltip: false,
      svgAnimation: false
    })
  }, [color, values])

  return (
    <div className={cn("w-full overflow-visible", className)}>
      <ChartSurface definition={definition} height={height} ariaLabel={label} />
    </div>
  )
}
