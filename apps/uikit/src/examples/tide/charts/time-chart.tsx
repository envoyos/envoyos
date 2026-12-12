import { type RefObject, useCallback, useId, useMemo, useRef, useState } from "react"

import { areaY, defineChart, dot, lineY } from "@tanstack/charts"
import { crosshair } from "@tanstack/charts/crosshair"
import { decorative } from "@tanstack/charts/mark/decorative"
import { Chart, type ChartTooltipBodyRenderContext } from "@tanstack/charts/react/tooltip"
import { scaleLinear } from "@tanstack/charts/scales/linear"
import { tooltip } from "@tanstack/charts/tooltip"
import { odometer } from "torph/plugins/odometer"
import { TextMorph } from "torph/react"
import { useResizeObserver } from "usehooks-ts"

import { cn } from "@envoyos/ui/lib/cn"
import { compactNumber } from "@envoyos/ui/lib/data-chart"
import { SegmentedControl, SegmentedControlItem } from "@envoyos/ui/segmented-control"
import { Change } from "../figure.tsx"

/** One point of a series over time. */
export interface TimePoint {
  readonly value: number
  /** When it was, as people read it: "Tue 8 Dec" or "Tue 8 Dec, 14:00". */
  readonly label: string
  /** The time axis's shorter label: "8 Dec". */
  readonly tick?: string
  /** What happened then, ringed on the line and read out with the point: a post that went out that day. */
  readonly marker?: string
  /**
   * Where it sits on the time axis (any unit, such as hours since a post went out), for points that aren't evenly
   * spaced; evenly spaced by default.
   */
  readonly at?: number
}

/** One of the chart's ranges: the toggle's short name, what the headline says with nothing read, and its points. */
export interface TimeRange {
  /** The toggle: "7D", "30D", "All". */
  readonly id: string
  /** Under the headline while nothing is read: "Past 30 days". */
  readonly description: string
  readonly points: ReadonlyArray<TimePoint>
}

interface Row extends TimePoint {
  readonly index: number
  /** The point's place on the x axis: its `at`, or its index. */
  readonly x: number
}

const LINE = "var(--color-chart-1)"
const GRID = "color-mix(in srgb, var(--color-ink) 7%, transparent)"
const CROSSHAIR = "color-mix(in srgb, var(--color-ink) 26%, transparent)"
const ODOMETER = [odometer()]
const FULL = new Intl.NumberFormat("en")
const PERCENT = new Intl.NumberFormat("en", { maximumFractionDigits: 1, signDisplay: "exceptZero" })
const formatFull = (value: number) => FULL.format(value)

// A made-up rise for the frame to show while it loads or waits: drawn in a 400 by 100 box, stretched to the plot.
const GHOST = "M0 78 C30 74 48 62 78 66 S128 80 160 60 S214 30 246 42 S300 58 330 34 S376 18 400 14"

const definitionOf = (rows: ReadonlyArray<Row>, format: (value: number) => string, narrow: boolean) => {
  const values = rows.map((row) => row.value)
  const lowest = Math.min(...values)
  const highest = Math.max(...values)
  const pad = (highest - lowest) * 0.14 || Math.max(1, highest * 0.05)
  const low = lowest < 0 ? lowest - pad : Math.max(0, lowest - pad)
  const high = highest + pad
  const last = rows.slice(-1)
  const markers = rows.filter((row) => row.marker !== undefined)
  const first = rows[0]!.x
  const span = rows.at(-1)!.x - first
  const nearest = (share: number) =>
    rows.reduce((best, row) =>
      Math.abs(row.x - first - share * span) < Math.abs(best.x - first - share * span) ? row : best
    )
  const ticks = [...new Set((narrow ? [0, 0.5, 1] : [0, 1 / 3, 2 / 3, 1]).map((share) => nearest(share).x))]
  const tickOf = new Map(rows.map((row) => [row.x, row.tick ?? row.label]))

  return defineChart({
    marks: [
      decorative(
        areaY(rows, { id: "area", x: "x", y1: low, y2: "value", fill: "url(#time-fill)", fillOpacity: 1 })
      ),
      lineY(rows, { id: "value", x: "x", y: "value", stroke: LINE, strokeWidth: 2, key: "index" }),
      decorative(
        dot(markers, {
          id: "markers",
          x: "x",
          y: "value",
          r: 4.5,
          fill: "var(--color-bg)",
          stroke: LINE,
          strokeWidth: 2
        })
      ),
      decorative(dot(last, { id: "end-halo", x: "x", y: "value", r: 10, fill: LINE, fillOpacity: 0.16 })),
      decorative(
        dot(last, { id: "end", x: "x", y: "value", r: 4.5, fill: LINE, stroke: "var(--color-bg)", strokeWidth: 2 })
      ),
      crosshair({
        x: { stroke: CROSSHAIR },
        y: false,
        marker: { radius: 5, stroke: "var(--color-bg)", strokeWidth: 2 }
      })
    ],
    scales: {
      x: {
        scale: scaleLinear().domain([first, span === 0 ? first + 1 : first + span]),
        axis: {
          line: false,
          ticks: {
            values: ticks,
            size: 0,
            padding: 10,
            format: (x) => tickOf.get(x) ?? ""
          },
          tickLabels: {
            fontSize: 12,
            anchor: ({ index }) => (index === 0 ? "start" : index === ticks.length - 1 ? "end" : "middle")
          }
        }
      },
      y: {
        scale: scaleLinear().domain([low, high]),
        axis: {
          line: false,
          ticks: { count: 3, size: 0, padding: 8, format: compactNumber },
          tickLabels: { fontSize: 12 }
        },
        grid: { stroke: GRID, strokeOpacity: 1, strokeWidth: 1 }
      }
    },
    theme: { foreground: "var(--color-fg)", muted: "var(--color-fg-subtle)", background: "transparent" },
    margin: { top: 14, right: 14, left: 48 },
    gradients: [{
      id: "time-fill",
      x1: 0,
      y1: 0,
      x2: 0,
      y2: 1,
      stops: [
        { offset: 0, color: LINE, opacity: 0.16 },
        { offset: 0.7, color: LINE, opacity: 0.03 },
        { offset: 1, color: LINE, opacity: 0 }
      ]
    }],
    focus: "nearest-x",
    maxFocusDistance: Number.POSITIVE_INFINITY,
    tooltip: {
      use: tooltip,
      offset: 14,
      sticky: false,
      // What screen readers hear as the focus moves; the bubble is `Bubble`.
      format: (point) =>
        `${format(point.datum.value)}, ${point.datum.label}${
          point.datum.marker === undefined ? "" : `, ${point.datum.marker}`
        }`
    },
    svgAnimation: false
  })
}

function Bubble({ point, format }: { readonly point: Row | undefined; readonly format: (value: number) => string }) {
  if (point === undefined) return null
  return (
    <div className="grid max-w-[240px] gap-0.5 rounded-[10px] bg-popover px-3 py-2 text-[13px] leading-[18px] text-fg shadow-popover">
      <b className="font-semibold tabular">{format(point.value)}</b>
      <span className="text-fg-muted">{point.label}</span>
      {point.marker === undefined ? null : <span className="line-clamp-2 text-fg text-pretty">{point.marker}</span>}
    </div>
  )
}

/** The chart's frame with a blurred line in it: while it loads (pulsing), or with what will fill it on top. */
export function ChartFrame({
  height,
  loading = false,
  title,
  line
}: {
  readonly height: number
  readonly loading?: boolean
  readonly title?: string
  readonly line?: string | undefined
}) {
  const fill = useId()
  const style = useMemo(() => ({ height }), [height])
  return (
    <div className="relative grid" style={style} aria-busy={loading || undefined}>
      <svg
        aria-hidden="true"
        viewBox="0 0 400 100"
        preserveAspectRatio="none"
        className={cn(
          "absolute inset-0 size-full blur-[5px]",
          loading ? "animate-pulse opacity-40" : "opacity-60"
        )}
      >
        <defs>
          <linearGradient id={fill} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--color-fg-faint)" stopOpacity="0.5" />
            <stop offset="1" stopColor="var(--color-fg-faint)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[25, 50, 75].map((y) => (
          <line
            key={y}
            x1="0"
            x2="400"
            y1={y}
            y2={y}
            stroke="var(--color-fg-faint)"
            strokeOpacity="0.3"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        <path d={`${GHOST} L400 100 L0 100 Z`} fill={`url(#${fill})`} />
        <path
          d={GHOST}
          fill="none"
          stroke="var(--color-fg-faint)"
          strokeWidth="2.5"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {title === undefined ?
        null :
        (
          <div className="relative grid place-content-center justify-items-center gap-1 px-6 text-center">
            <b className="text-[14px] leading-5 font-semibold text-fg text-balance">{title}</b>
            {line === undefined ?
              null :
              <span className="max-w-[320px] text-[13px] leading-[18px] text-fg-muted text-pretty">{line}</span>}
          </div>
        )}
    </div>
  )
}

export interface TimeChartProps {
  /** What is plotted, above the headline: "Followers". Names the chart for screen readers too. */
  readonly title: string
  readonly ranges: ReadonlyArray<TimeRange>
  readonly defaultRange?: string
  readonly format?: (value: number) => string
  readonly loading?: boolean
  /** Shown in the frame when a range has fewer than two points. */
  readonly empty?: { readonly title: string; readonly line?: string }
  /** The plot's height in pixels. */
  readonly height?: number
  readonly className?: string
}

/**
 * A count over time, Aave Pro's way: the title, the latest value large (its digits roll), the change since the range
 * began with an arrow and a sign, and the range's name; ranges as a quiet toggle on the right. One accent line on
 * hairline gridlines, an end dot with a soft glow, and rings on the points something happened (a post). Hover, or
 * focus the chart and use ← →, to read any point: the headline follows it, and a bubble names the moment.
 */
export function TimeChart({
  title,
  ranges,
  defaultRange,
  format = formatFull,
  loading = false,
  empty,
  height = 220,
  className
}: TimeChartProps) {
  const [rangeId, setRangeId] = useState(defaultRange ?? ranges.at(-1)?.id ?? "")
  const [focused, setFocused] = useState<number | null>(null)

  const range = ranges.find((entry) => entry.id === rangeId) ?? ranges[0]
  const rows = useMemo(
    () => (range?.points ?? []).map((point, index): Row => ({ ...point, index, x: point.at ?? index })),
    [range]
  )
  const ref = useRef<HTMLDivElement>(null)
  const narrow = (useResizeObserver({ ref: ref as RefObject<HTMLDivElement> }).width ?? 0) < 360
  const definition = useMemo(
    () => (rows.length < 2 ? undefined : definitionOf(rows, format, narrow)),
    [format, rows, narrow]
  )

  const change = useCallback((value: string | null) => {
    if (value === null) return
    setRangeId(value)
    setFocused(null)
  }, [])
  const focus = useCallback(
    (point: { readonly datum: unknown } | null) => setFocused(point === null ? null : (point.datum as Row).index),
    []
  )
  const renderBubble = useCallback(
    ({ points }: ChartTooltipBodyRenderContext<unknown>) => (
      <Bubble point={points[0]?.datum as Row | undefined} format={format} />
    ),
    [format]
  )

  const current = focused === null ? rows.at(-1) : rows[focused]
  const first = rows[0]
  const delta = current === undefined || first === undefined ? null : current.value - first.value
  const percent = delta === null || first === undefined || first.value === 0 ? null : (delta / first.value) * 100

  return (
    <div ref={ref} className={cn("flex min-w-0 flex-col gap-4", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid min-w-0 gap-1">
          <span className="text-[13px] leading-[18px] text-fg-muted">{title}</span>
          {loading ?
            (
              <>
                <span className="my-1 h-8 w-40 animate-pulse rounded-full bg-fg-faint/30" />
                <span className="my-0.5 h-3.5 w-44 animate-pulse rounded-full bg-fg-faint/30" />
              </>
            ) :
            (
              <>
                <span className="text-[32px] leading-[38px] font-semibold tracking-[-0.04em] text-fg">
                  <TextMorph plugins={ODOMETER} className="tabular whitespace-nowrap">
                    {current === undefined ? "–" : format(current.value)}
                  </TextMorph>
                </span>
                <span className="flex min-h-[18px] flex-wrap items-center gap-x-1.5 text-[13px] leading-[18px] text-fg-muted">
                  {delta === null || rows.length < 2 ? null : (
                    <>
                      <Change value={delta} className="text-[13px]" />
                      {percent === null ?
                        null :
                        <span className="font-medium tabular">({PERCENT.format(percent)}%)</span>}
                    </>
                  )}
                  <span>{focused === null ? range?.description : current?.label}</span>
                </span>
              </>
            )}
        </div>
        {ranges.length < 2 ?
          null :
          (
            <SegmentedControl size="sm" value={rangeId} onValueChange={change} aria-label={`${title} range`}>
              {ranges.map((entry) => (
                <SegmentedControlItem key={entry.id} value={entry.id} className="px-2.5 text-[12px]">
                  {entry.id}
                </SegmentedControlItem>
              ))}
            </SegmentedControl>
          )}
      </div>

      {loading ?
        <ChartFrame height={height} loading /> :
        definition === undefined ?
        <ChartFrame height={height} title={empty?.title ?? "Not enough to draw yet"} line={empty?.line} /> :
        (
          <Chart
            // A fresh chart per range, so focus doesn't carry over and the line draws in again.
            key={rangeId}
            definition={definition}
            ariaLabel={title}
            height={height}
            onFocusChange={focus}
            renderTooltipBody={renderBubble}
            className="cursor-crosshair touch-pan-y text-fg-subtle [&_.ts-chart-host]:outline-none [&_.ts-chart-host:focus-visible]:rounded-md [&_.ts-chart-host:focus-visible]:shadow-focus"
          />
        )}
    </div>
  )
}
