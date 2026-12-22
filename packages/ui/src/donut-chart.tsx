/**
 * A donut chart with a linked legend, and a 270 degree radial gauge.
 * @stability unstable
 * @since 0.0.1
 */
import { type ReactNode, useCallback, useEffect, useMemo, useState } from "react"

import { defineChart } from "@tanstack/charts"
import { pie, polar, radialArc } from "@tanstack/charts/polar"
import { Chart } from "@tanstack/charts/react"

import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react"
import { TextMorph } from "torph/react"

import { CHART_COLORS, type ChartColor } from "./chart.tsx"
import { useFormat } from "./format-provider.tsx"
import { useUiLabels } from "./labels.tsx"
import { cn } from "./lib/cn.ts"
import { percentShares } from "./lib/data-chart.ts"
import { cssBezier, ease, INSTANT } from "./lib/motion.ts"

/**
 * One slice of a donut. `value` sets its share of the total. `color` defaults to the next chart color in order, so
 * an uncolored donut is never one solid ring. `icon` shows before the label in the legend.
 * @stability unstable
 * @category charts
 * @since 0.0.1
 */
export interface DonutSegment {
  readonly key: string
  readonly label: string
  readonly value: number
  readonly color?: ChartColor
  readonly icon?: ReactNode
}

const SNAPPY = cssBezier(ease.snappy)

function pointAt(center: number, radius: number, degrees: number): string {
  const radians = ((degrees - 90) * Math.PI) / 180
  const x = center + radius * Math.cos(radians)
  const y = center + radius * Math.sin(radians)
  return `${x.toFixed(2)},${y.toFixed(2)}`
}

/**
 * A ring sector with flat ends and slightly rounded corners, the same shape as the donut's slices.
 * Angles are degrees clockwise from 12 o'clock; the corners shrink on very short sweeps.
 */
function sectorPath(
  center: number,
  inner: number,
  outer: number,
  from: number,
  to: number,
  corner: number
): string {
  const sweep = to - from
  if (sweep <= 0) {
    return ""
  }
  const radius = Math.min(corner, (outer - inner) / 2, (sweep * Math.PI * inner) / 360)
  const outerInset = (radius / outer) * (180 / Math.PI)
  const innerInset = (radius / inner) * (180 / Math.PI)
  const largeOuter = sweep - 2 * outerInset > 180 ? 1 : 0
  const largeInner = sweep - 2 * innerInset > 180 ? 1 : 0
  return [
    `M${pointAt(center, outer - radius, from)}`,
    `Q${pointAt(center, outer, from)} ${pointAt(center, outer, from + outerInset)}`,
    `A${outer},${outer} 0 ${largeOuter} 1 ${pointAt(center, outer, to - outerInset)}`,
    `Q${pointAt(center, outer, to)} ${pointAt(center, outer - radius, to)}`,
    `L${pointAt(center, inner + radius, to)}`,
    `Q${pointAt(center, inner, to)} ${pointAt(center, inner, to - innerInset)}`,
    `A${inner},${inner} 0 ${largeInner} 0 ${pointAt(center, inner, from + innerInset)}`,
    `Q${pointAt(center, inner, from)} ${pointAt(center, inner + radius, from)}`,
    "Z"
  ].join("")
}

const DOT_CLASS: Record<ChartColor, string> = {
  accent: "bg-accent",
  sky: "bg-sky",
  leaf: "bg-leaf",
  sun: "bg-sun",
  ember: "bg-ember",
  ink: "bg-ink"
}

const COLOR_ORDER = Object.keys(CHART_COLORS) as ReadonlyArray<ChartColor>

/** A segment without its own colour takes the next chart colour, so an uncoloured donut is never one solid ring. */
const colorAt = (segment: DonutSegment, index: number): ChartColor =>
  segment.color ?? COLOR_ORDER[index % COLOR_ORDER.length] ?? "accent"

interface SliceInput {
  readonly key: string
  readonly label: string
  readonly value: number
  readonly color: string
}

/** Corner radius of every slice and gauge end: rounded enough to look finished, flat enough to read as a ring. */
const CORNER = 3
/**
 * Slices are padded rather than given a pie `gapAngle`, so the gap between two slices has parallel
 * edges and stays GAP_PX wide from the inner to the outer edge, at any ring size.
 */
const GAP_PX = 3
const PAD_RADIUS = 100
const padded = () => GAP_PX / PAD_RADIUS
const LIFT = 4
const RING_SCALES = { angle: null, radius: null } as const
const NO_CARTESIAN = { x: null, y: null } as const

function fadedPaint(color: string): string {
  return `color-mix(in srgb, ${color} 30%, var(--color-bg))`
}

/**
 * Props for `DonutChart`. `label` is required and names the chart for screen readers. `size` and `thickness` are
 * in pixels and default to 200 and 22. `format` formats values and defaults to compact numbers. `legend` defaults
 * to `true`.
 * @stability unstable
 * @category charts
 * @since 0.0.1
 */
export type DonutChartProps = {
  readonly segments: ReadonlyArray<DonutSegment>
  /** Describes the chart for screen readers. */
  readonly label: string
  /** Under the total in the centre. */
  readonly centerLabel?: string
  readonly size?: number
  readonly thickness?: number
  readonly format?: (value: number) => string
  /** A legend beside the ring; hovering either side highlights both, and pressing a row keeps its highlight. */
  readonly legend?: boolean
  readonly className?: string
}

/**
 * A TanStack Charts ring: the hovered or focused one lifts out and the rest fade,
 * and the centre switches to its value. Legend rows drive the same highlight.
 * @stability unstable
 * @category charts
 * @since 0.0.1
 */
export function DonutChart({
  segments,
  label,
  centerLabel,
  size = 200,
  thickness = 22,
  format: ownFormat,
  legend = true,
  className
}: DonutChartProps) {
  const labels = useUiLabels()
  const { compact } = useFormat()
  const format = ownFormat ?? compact
  const [hovered, setActive] = useState<string | null>(null)
  const [pinned, setPinned] = useState<string | null>(null)
  const clear = useCallback(() => setActive(null), [])
  const pin = useCallback((key: string) => setPinned((current) => (current === key ? null : key)), [])
  // A pressed legend row keeps its segment highlighted after the pointer or focus leaves.
  const active = hovered ?? pinned
  const total = segments.reduce((sum, segment) => sum + segment.value, 0)
  const current = segments.find((segment) => segment.key === active)
  const box = useMemo(() => ({ width: size, height: size }), [size])
  const shares = useMemo(() => percentShares(segments.map((segment) => segment.value)), [segments])

  const definition = useMemo(() => {
    const slices = pie(
      segments.map(
        (segment, index): SliceInput => ({
          key: segment.key,
          label: segment.label,
          value: segment.value,
          color: CHART_COLORS[colorAt(segment, index)]
        })
      ),
      { value: "value" }
    )
    const lifted = slices.filter((slice) => slice.key === active)
    const inner = ({ radius }: { readonly radius: number }) => radius - LIFT - thickness
    const outer = ({ radius }: { readonly radius: number }) => radius - LIFT
    return defineChart({
      marks: [
        polar({
          scales: RING_SCALES,
          marks: [
            radialArc(slices, {
              id: "slices",
              key: "key",
              innerRadius: inner,
              outerRadius: outer,
              cornerRadius: CORNER,
              padAngle: padded,
              padRadius: PAD_RADIUS,
              fill: (slice) => active !== null && slice.key !== active ? fadedPaint(slice.color) : slice.color
            }),
            radialArc(lifted, {
              id: "lifted",
              key: "key",
              innerRadius: ({ radius }) => radius - LIFT - thickness - 2,
              outerRadius: ({ radius }) => radius,
              cornerRadius: CORNER,
              padAngle: padded,
              padRadius: PAD_RADIUS,
              fill: (slice) => slice.color
            })
          ]
        })
      ],
      scales: NO_CARTESIAN,
      theme: { background: "transparent" },
      tooltip: false,
      focusRing: false,
      svgAnimation: false
    })
  }, [active, segments, thickness])

  const onFocusChange = useCallback((point: { readonly datum: unknown } | null) => {
    const datum = point?.datum
    setActive(
      typeof datum === "object" && datum !== null && "key" in datum ? String(datum.key) : null
    )
  }, [])

  return (
    <div className={cn("flex flex-wrap items-center justify-center gap-8", className)}>
      <div
        className="relative shrink-0 [&_.ts-chart-host]:rounded-full [&_.ts-chart-host]:outline-none [&_.ts-chart-host:focus-visible]:shadow-focus"
        style={box}
      >
        <Chart
          definition={definition}
          width={size}
          height={size}
          ariaLabel={label}
          onFocusChange={onFocusChange}
        />
        <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
          <span className="font-display text-[30px] leading-9 font-semibold tracking-[-0.03em] text-ink tabular">
            <TextMorph ease={SNAPPY}>{format(current?.value ?? total)}</TextMorph>
          </span>
          <span className="text-[13px] text-fg-muted">
            <TextMorph ease={SNAPPY}>{current?.label ?? centerLabel ?? labels.total ?? "Total"}</TextMorph>
          </span>
        </div>
      </div>

      {legend ?
        (
          <ul className="flex min-w-[200px] flex-1 flex-col">
            {segments.map((segment, index) => (
              <LegendRow
                key={segment.key}
                segment={segment}
                color={colorAt(segment, index)}
                percent={shares[index] ?? 0}
                active={active === segment.key}
                pinned={pinned === segment.key}
                muted={active !== null && active !== segment.key}
                format={format}
                onActive={setActive}
                onLeave={clear}
                onPin={pin}
              />
            ))}
          </ul>
        ) :
        null}
    </div>
  )
}

function LegendRow({
  segment,
  color,
  percent,
  active,
  pinned,
  muted,
  format,
  onActive,
  onLeave,
  onPin
}: {
  readonly segment: DonutSegment
  readonly color: ChartColor
  /** A whole percentage; the legend's rows add up to 100. */
  readonly percent: number
  readonly active: boolean
  readonly pinned: boolean
  readonly muted: boolean
  readonly format: (value: number) => string
  readonly onActive: (key: string) => void
  readonly onLeave: () => void
  readonly onPin: (key: string) => void
}) {
  const enter = useCallback(() => onActive(segment.key), [onActive, segment.key])
  const press = useCallback(() => onPin(segment.key), [onPin, segment.key])
  return (
    <li className="[&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]">
      <button
        type="button"
        onPointerEnter={enter}
        onPointerLeave={onLeave}
        onFocus={enter}
        onBlur={onLeave}
        onClick={press}
        aria-pressed={pinned}
        className={cn(
          "flex h-12 w-full items-center gap-3 rounded-md px-2 text-left transition-[opacity,background-color] duration-150 focus-ring",
          active && "bg-hover",
          muted && "opacity-45"
        )}
      >
        <span
          className={cn("size-2.5 shrink-0 rounded-full", DOT_CLASS[color])}
        />
        {segment.icon ? <span className="grid size-6 place-items-center">{segment.icon}</span> : null}
        <span className="min-w-0 truncate font-medium text-fg">{segment.label}</span>
        <span className="ml-auto text-[13px] text-fg-subtle tabular">
          {percent}%
        </span>
        <span className="min-w-[4.5rem] text-right font-medium text-fg tabular">{format(segment.value)}</span>
      </button>
    </li>
  )
}

/**
 * Props for `RadialGauge`. `value` is clamped between 0 and `max`, which defaults to 100. `label` is required and
 * names the gauge for screen readers. `size` and `thickness` are in pixels and default to 168 and 14.
 * @stability unstable
 * @category charts
 * @since 0.0.1
 */
export type RadialGaugeProps = {
  readonly value: number
  readonly max?: number
  readonly label: string
  /** Under the figure, like "of 1,000". */
  readonly caption?: string
  readonly color?: ChartColor
  readonly size?: number
  readonly thickness?: number
  readonly format?: (value: number) => string
  readonly className?: string
}

const GAUGE_FROM = -135
const GAUGE_TO = 135

/**
 * A 270° ring that fills with an overshoot and settles.
 * @stability unstable
 * @category charts
 * @since 0.0.1
 */
export function RadialGauge({
  value,
  max = 100,
  label,
  caption,
  color = "accent",
  size = 168,
  thickness = 14,
  format: ownFormat,
  className
}: RadialGaugeProps) {
  const reduced = useReducedMotion()
  const { compact } = useFormat()
  const format = ownFormat ?? compact
  const center = size / 2
  const outer = size / 2 - 2
  const inner = outer - thickness
  const share = Math.min(Math.max(value / (max || 1), 0), 1)
  const progress = useMotionValue(0)
  // The same parallel gap as between donut slices, measured at the middle of the ring.
  const gap = (GAP_PX / ((inner + outer) / 2)) * (180 / Math.PI)
  // The spring overshoots; the fill stops at the track's end instead of running past it.
  const end = useTransform(
    progress,
    (current) => GAUGE_FROM + Math.min(Math.max(current, 0), 1) * (GAUGE_TO - GAUGE_FROM)
  )
  const fill = useTransform(end, (angle) => sectorPath(center, inner, outer, GAUGE_FROM, angle, CORNER))
  const track = useTransform(end, (angle) =>
    sectorPath(
      center,
      inner,
      outer,
      angle > GAUGE_FROM ? Math.min(angle + gap, GAUGE_TO) : GAUGE_FROM,
      GAUGE_TO,
      CORNER
    ))
  useEffect(() => {
    const controls = animate(progress, share, reduced ? INSTANT : GAUGE_SPRING)
    return () => controls.stop()
  }, [progress, reduced, share])
  const box = useMemo(() => ({ width: size, height: size }), [size])
  // Keeps the figure and caption inside the ring's hole at any size.
  const hole = useMemo(() => ({ paddingInline: thickness + 10 }), [thickness])
  return (
    <div className={cn("relative shrink-0", className)} style={box}>
      <meter className="sr-only" value={value} min={0} max={max} aria-label={label} />
      <svg width={size} height={size} aria-hidden="true">
        <motion.path d={track} fill="var(--color-field-2)" />
        <motion.path d={fill} fill={CHART_COLORS[color]} />
      </svg>
      <div className="absolute inset-0 grid place-content-center pt-1 text-center" style={hole}>
        <span className="font-display text-[30px] leading-9 font-semibold tracking-[-0.03em] text-ink tabular">
          <TextMorph ease={SNAPPY}>{format(value)}</TextMorph>
        </span>
        {caption ? <span className="text-[13px] leading-4 text-fg-muted text-balance">{caption}</span> : null}
      </div>
    </div>
  )
}

const GAUGE_SPRING = { type: "spring", stiffness: 140, damping: 18, mass: 1 } as const
