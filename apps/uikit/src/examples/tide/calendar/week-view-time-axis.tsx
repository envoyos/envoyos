// Adapted from calendarcn (src/components/week-view-time-axis.tsx), MIT License, Copyright (c) 2026 Victor Nogueira.
// https://github.com/vmnog/calendarcn

import { useMemo } from "react"

import { hourLabel } from "./layout.ts"

/** Width of the time axis, in pixels. */
export const TIME_AXIS_WIDTH = 56

/** A box as wide as the time axis, for what lines up with it. */
export const AXIS_STYLE = { width: TIME_AXIS_WIDTH } as const

/** Hour labels beside the grid, on the same rows; the one the now pill sits on (`covered`) steps aside. */
export function WeekViewTimeAxis({
  dayStartHour,
  dayEndHour,
  hourHeight,
  hourCycle,
  covered
}: {
  readonly dayStartHour: number
  readonly dayEndHour: number
  readonly hourHeight: number
  readonly hourCycle: 12 | 24
  readonly covered: number | null
}) {
  const hours = Array.from({ length: dayEndHour - dayStartHour }, (_, index) => dayStartHour + index)
  const rows = useMemo(() => ({ ...AXIS_STYLE, gridTemplateRows: `repeat(${hours.length}, ${hourHeight}px)` }), [
    hours.length,
    hourHeight
  ])
  return (
    // Visual only: every block's label reads its own time
    <div
      aria-hidden="true"
      className="relative grid shrink-0"
      style={rows}
    >
      {hours.map((hour, index) => (
        <div key={hour} className="relative pr-3 text-right text-[11px] text-fg-muted tabular">
          {/* The first label would sit on the grid's top edge */}
          {index > 0 && hour !== covered ?
            (
              <span className="absolute top-0 right-3 -translate-y-1/2 leading-none whitespace-nowrap">
                {hourLabel(hour, hourCycle)}
              </span>
            ) :
            null}
        </div>
      ))}
    </div>
  )
}
