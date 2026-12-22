/**
 * A meter for a reading within a known range, such as storage used.
 * @stability unstable
 * @since 0.0.1
 */
import type { ComponentProps, ReactNode } from "react"

import { Meter as MeterRoot, MeterIndicator, MeterLabel, MeterTrack, MeterValue } from "@ui-sdk/react/meter"

import { type ClassNameProp, cn } from "./lib/cn.ts"

/**
 * Props for `Meter`. `value` is required and `min` and `max` default to 0 and 100. `warnAt` and `dangerAt` are
 * fractions of the range, and they default to 0.75 and 0.9. `showValue` defaults to `true`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type MeterProps = ClassNameProp<Omit<ComponentProps<typeof MeterRoot>, "children">> & {
  readonly label?: ReactNode
  readonly showValue?: boolean
  /** Fractions of the range where the fill turns amber, then red. */
  readonly warnAt?: number
  readonly dangerAt?: number
}

/**
 * A reading, not a task: storage used, quota left, backup age. Colour follows the thresholds.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Meter({
  label,
  showValue = true,
  warnAt = 0.75,
  dangerAt = 0.9,
  className,
  ...props
}: MeterProps) {
  const min = props.min ?? 0
  const max = props.max ?? 100
  const ratio = max === min ? 0 : (props.value - min) / (max - min)
  const fill = ratio >= dangerAt ? "bg-danger" : ratio >= warnAt ? "bg-warning" : "bg-ink"
  return (
    <MeterRoot {...props} className={cn("flex w-full flex-col gap-2", className)}>
      {label || showValue ?
        (
          <div className="flex items-baseline justify-between gap-3 text-sm">
            {label ? <MeterLabel className="font-medium text-fg">{label}</MeterLabel> : <span />}
            {showValue ? <MeterValue className="shrink-0 text-fg-muted tabular" /> : null}
          </div>
        ) :
        null}
      <MeterTrack className="relative h-2 w-full overflow-hidden rounded-full bg-field-2">
        <MeterIndicator
          className={cn(
            "absolute inset-y-0 start-0 rounded-full transition-[width,background-color] duration-200 ease-snappy",
            fill
          )}
        />
      </MeterTrack>
    </MeterRoot>
  )
}
