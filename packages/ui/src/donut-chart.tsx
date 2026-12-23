/**
 * A donut chart with a linked legend. It re-exports the radial gauge.
 * @stability unstable
 * @since 0.0.1
 */
import { defineChart } from "@tanstack/charts"
import { pie, polar, radialArc } from "@tanstack/charts/polar"
import { Chart } from "@tanstack/charts/react"
import { type ReactNode, useCallback, useMemo, useState } from "react"
import { TextMorph } from "torph/react"

import { CHART_COLORS, type ChartColor } from "./chart.tsx"
import { useFormat } from "./format-provider.tsx"
import { useUiLabels } from "./labels.tsx"
import { cn } from "./lib/cn.ts"
import { percentShares, RING_CORNER, RING_GAP } from "./lib/data-chart.ts"
import { cssBezier, ease } from "./lib/motion.ts"

export { RadialGauge, type RadialGaugeProps } from "./radial-gauge.tsx"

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

/**
 * Slices are padded rather than given a pie `gapAngle`, so the gap between two slices has parallel
 * edges and stays RING_GAP wide from the inner to the outer edge, at any ring size.
 */
const PAD_RADIUS = 100
const padded = () => RING_GAP / PAD_RADIUS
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
  /**
   * A legend beside the ring; hovering either side highlights both, and pressing a row keeps its highlight.
   * Without it, a visually hidden list gives screen readers each segment's label, value and share.
   */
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
              cornerRadius: RING_CORNER,
              padAngle: padded,
              padRadius: PAD_RADIUS,
              fill: (slice) => active !== null && slice.key !== active ? fadedPaint(slice.color) : slice.color
            }),
            radialArc(lifted, {
              id: "lifted",
              key: "key",
              innerRadius: ({ radius }) => radius - LIFT - thickness - 2,
              outerRadius: ({ radius }) => radius,
              cornerRadius: RING_CORNER,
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
        className="relative shrink-0 [&_.ts-chart-host]:rounded-full [&_.ts-chart-host]:outline-none [&_.ts-chart-host:focus-visible]:shadow-focus [&_.ts-chart-host:focus-visible]:outline-hidden"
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
        (
          // Without the legend nothing else speaks the data: the chart reads only its label.
          <ul aria-label={label} className="sr-only">
            {segments.map((segment, index) => (
              <li key={segment.key}>
                {`${segment.label}, ${format(segment.value)}, ${shares[index] ?? 0}%`}
              </li>
            ))}
          </ul>
        )}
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
