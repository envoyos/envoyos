import type { ComponentProps, ReactNode } from "react"

import { Meter as MeterRoot, MeterIndicator, MeterLabel, MeterTrack, MeterValue } from "@ui-sdk/react/meter"

import { cn } from "./lib/cn.ts"
import type { WithClass } from "./lib/display-types.ts"

export type MeterProps = WithClass<Omit<ComponentProps<typeof MeterRoot>, "children">> & {
  readonly label?: ReactNode
  readonly showValue?: boolean
  /** Fractions of the range where the fill turns amber, then red. */
  readonly warnAt?: number
  readonly dangerAt?: number
}

/** A reading, not a task: reply budget used, posts left, capture age. Colour follows the thresholds. */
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
