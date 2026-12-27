/**
 * A compact trend line for a small series of numbers.
 * @stability unstable
 * @since 0.0.1
 */
import { useId } from "react"

import type { ChartColor } from "./chart.tsx"
import { useFormat } from "./format-provider.tsx"
import { useUiLabels } from "./labels.tsx"
import { cn } from "./lib/cn.ts"

/**
 * Props for `Sparkline`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type SparklineProps = {
  readonly values: ReadonlyArray<number>
  /** The line's colour. Without it the line takes the text colour, `text-accent` unless `className` sets one. */
  readonly color?: ChartColor
  /** Names the trend for screen readers. Defaults to the sample count, minimum and maximum. */
  readonly label?: string
  readonly className?: string
}

/**
 * A small area line, 40px tall and as wide as its container. Fewer than two finite values draw an empty surface of
 * the same size, so a loading or empty trend doesn't shift the layout and callers need no guard.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Sparkline({ values, color, label, className }: SparklineProps) {
  const gradient = useId()
  const labels = useUiLabels()
  const { compact } = useFormat()
  const surface = cn("h-10 w-full text-accent", className)
  const style = color ? { color: `var(--color-${color})` } : undefined

  if (values.length < 2 || !values.every(Number.isFinite)) {
    return <svg aria-hidden="true" className={surface} viewBox="0 0 240 40" />
  }

  const min = Math.min(...values)
  const range = Math.max(...values) - min
  const path = values.map((value, index) =>
    (index ? "L" : "M") + index * 240 / (values.length - 1) + " " +
    (range ? 36 - 32 * (value - min) / range : min ? 20 : 36)
  ).join(" ")

  return (
    <svg
      role="img"
      aria-label={label ??
        labels.samples?.(values.length, min, min + range) ??
        "Last " + values.length + " samples, minimum " + compact(min) + ", maximum " + compact(min + range)}
      className={surface}
      style={style}
      viewBox="0 0 240 40"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".2" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={path + " L240 40 H0Z"} fill={"url(#" + gradient + ")"} />
      <path
        d={path}
        fill="none"
        stroke="currentColor"
        vectorEffect="non-scaling-stroke"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  )
}
