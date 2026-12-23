/**
 * A 270 degree radial gauge that fills with a spring and settles.
 * @stability unstable
 * @since 0.0.1
 */
import { animate, m, useMotionValue, useReducedMotion, useTransform } from "motion/react"
import { useEffect, useMemo } from "react"
import { TextMorph } from "torph/react"

import { CHART_COLORS, type ChartColor } from "./chart.tsx"
import { useFormat } from "./format-provider.tsx"
import { cn } from "./lib/cn.ts"
import { RING_CORNER, RING_GAP } from "./lib/data-chart.ts"
import { KitMotion } from "./lib/lazy-motion.tsx"
import { cssBezier, ease, INSTANT } from "./lib/motion.ts"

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
  const gap = (RING_GAP / ((inner + outer) / 2)) * (180 / Math.PI)
  // The spring overshoots; the fill stops at the track's end instead of running past it.
  const end = useTransform(
    progress,
    (current) => GAUGE_FROM + Math.min(Math.max(current, 0), 1) * (GAUGE_TO - GAUGE_FROM)
  )
  const fill = useTransform(end, (angle) => sectorPath(center, inner, outer, GAUGE_FROM, angle, RING_CORNER))
  const track = useTransform(end, (angle) =>
    sectorPath(
      center,
      inner,
      outer,
      angle > GAUGE_FROM ? Math.min(angle + gap, GAUGE_TO) : GAUGE_FROM,
      GAUGE_TO,
      RING_CORNER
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
      <meter
        className="sr-only"
        value={value}
        min={0}
        max={max || 1}
        aria-label={label}
        aria-valuetext={caption ? format(value) + " " + caption : format(value)}
      />
      <KitMotion>
        <svg width={size} height={size} aria-hidden="true">
          <m.path d={track} fill="var(--color-field-2)" />
          <m.path d={fill} fill={CHART_COLORS[color]} />
        </svg>
      </KitMotion>
      {/* The meter already speaks the figure and caption. */}
      <div aria-hidden="true" className="absolute inset-0 grid place-content-center pt-1 text-center" style={hole}>
        <span className="font-display text-[30px] leading-9 font-semibold tracking-[-0.03em] text-ink tabular">
          <TextMorph ease={SNAPPY}>{format(value)}</TextMorph>
        </span>
        {caption ? <span className="text-[13px] leading-4 text-fg-muted text-balance">{caption}</span> : null}
      </div>
    </div>
  )
}

const GAUGE_SPRING = { type: "spring", stiffness: 140, damping: 18, mass: 1 } as const
