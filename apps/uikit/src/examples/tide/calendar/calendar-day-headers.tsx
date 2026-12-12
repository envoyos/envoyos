// Adapted from calendarcn (src/components/calendar-day-headers.tsx), MIT License, Copyright (c) 2026 Victor Nogueira.
// https://github.com/vmnog/calendarcn
//
// tide adds the posting limit: a day past it is tinted, and while a post is dragged its target day shows the
// account's originals that day against the limit.

import { format } from "date-fns"
import { useMemo } from "react"
import { TextMorph } from "torph/react"

import { cn } from "@envoyos/ui/lib/cn"
import type { GridDay } from "./week-view-grid.tsx"
import { AXIS_STYLE } from "./week-view-time-axis.tsx"

/** The originals count shown on the day a dragged post would land on. */
export interface DayCount {
  readonly day: string
  readonly originals: number
  readonly limit: number
}

export function CalendarDayHeaders({
  days,
  fullDays,
  count
}: {
  readonly days: ReadonlyArray<GridDay>
  /** Days (`YYYY-MM-DD`) where an account has more originals than the limit. */
  readonly fullDays: ReadonlySet<string>
  readonly count: DayCount | null
}) {
  const columns = useMemo(() => ({ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }), [days.length])
  return (
    // Reserves the grid scroller's scrollbar gutter, so each day stays over its column
    <div className="flex overflow-hidden border-b border-hairline [scrollbar-gutter:stable]">
      <div className="shrink-0" style={AXIS_STYLE} />
      <div className="grid min-w-0 flex-1" style={columns}>
        {days.map((day) => {
          const key = format(day.date, "yyyy-MM-dd")
          const counted = count?.day === key ? count : null
          const over = fullDays.has(key) || (counted !== null && counted.originals > counted.limit)
          return (
            <div
              key={key}
              className={cn(
                "relative flex h-16 flex-col items-center justify-center gap-0.5 transition-colors duration-200",
                over && "bg-warning-tint"
              )}
            >
              <span
                className={cn(
                  "text-[11px] leading-4 font-medium tracking-[0.06em] uppercase",
                  day.isToday ? "text-fg" : "text-fg-muted"
                )}
              >
                {format(day.date, "EEE")}
              </span>
              <span
                className={cn(
                  "inline-flex size-8 items-center justify-center rounded-full text-[20px] leading-none tabular",
                  day.isToday ? "bg-accent-solid font-semibold text-white" : "text-fg"
                )}
              >
                {format(day.date, "d")}
              </span>
              {counted ?
                (
                  <span
                    aria-label={`${counted.originals} originals of ${counted.limit}`}
                    className={cn(
                      "absolute top-0.5 right-0.5 rounded-full px-1.5 py-px text-[10px] leading-[14px] font-semibold tabular",
                      over ? "bg-warning-tint text-warning-fg" : "bg-field text-fg-muted"
                    )}
                  >
                    <TextMorph>{`${counted.originals}/${counted.limit}`}</TextMorph>
                  </span>
                ) :
                null}
            </div>
          )
        })}
      </div>
    </div>
  )
}
