// Adapted from calendarcn (src/components/week-view-time-indicator.tsx), MIT License, Copyright (c) 2026 Victor Nogueira.
// https://github.com/vmnog/calendarcn
//
// The now-line: a time pill in the axis, a thick line across today's column and a hairline across the others. It
// moves each minute and shows only while today is on screen, inside the visible hours.

import { Fragment, useMemo } from "react"

import { cn } from "@envoyos/ui/lib/cn"
import { minutesOfDay, timeLabel } from "./layout.ts"
import type { GridDay } from "./week-view-grid.tsx"
import { AXIS_STYLE } from "./week-view-time-axis.tsx"

export function WeekViewTimeIndicator({
  days,
  now,
  hourHeight,
  dayStartHour,
  dayEndHour,
  hourCycle
}: {
  readonly days: ReadonlyArray<GridDay>
  readonly now: Date
  readonly hourHeight: number
  readonly dayStartHour: number
  readonly dayEndHour: number
  readonly hourCycle: 12 | 24
}) {
  const minutes = minutesOfDay(now)
  const position = useMemo(() => ({ top: ((minutes - dayStartHour * 60) / 60) * hourHeight }), [
    minutes,
    dayStartHour,
    hourHeight
  ])
  if (!days.some((day) => day.isToday) || minutes < dayStartHour * 60 || minutes >= dayEndHour * 60) return null

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 z-30 flex -translate-y-1/2 items-center"
      style={position}
    >
      <div className="flex shrink-0 justify-end pr-1" style={AXIS_STYLE}>
        <span className="rounded-[5px] bg-danger-solid px-1 py-0.5 text-[10px] leading-none font-semibold text-white tabular">
          {timeLabel(minutes, hourCycle)}
        </span>
      </div>
      <div className="flex min-w-0 flex-1 items-center">
        {days.map((day) => (
          <Fragment key={day.date.toISOString()}>
            {day.isToday
              ? <span className="-mr-px size-2 shrink-0 rounded-full bg-danger-solid ring-2 ring-bg" />
              : null}
            <span className={cn("flex-1 bg-danger-solid", day.isToday ? "h-0.5" : "h-px opacity-40")} />
          </Fragment>
        ))}
      </div>
    </div>
  )
}
