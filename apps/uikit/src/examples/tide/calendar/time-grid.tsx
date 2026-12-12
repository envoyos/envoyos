// Adapted from calendarcn (src/components/time-grid.tsx), MIT License, Copyright (c) 2026 Victor Nogueira.
// https://github.com/vmnog/calendarcn
//
// The grid behind the week, 3-day and day views: day headers, the time axis, the columns and the now-line, in one
// vertical scroller that opens at the current hour. calendarcn's buffered horizontal scroll, time zone columns and
// all-day row are gone; on a phone the day view swipes between days instead. An empty period says so over the grid.

import { motion, type PanInfo } from "motion/react"
import { type ComponentProps, type RefObject, useLayoutEffect, useMemo, useRef } from "react"

import { cn } from "@envoyos/ui/lib/cn"
import { CalendarDayHeaders, type DayCount } from "./calendar-day-headers.tsx"
import { CalendarLoadingBar } from "./calendar-loading-bar.tsx"
import { WeekViewGrid } from "./week-view-grid.tsx"
import { WeekViewTimeAxis } from "./week-view-time-axis.tsx"
import { WeekViewTimeIndicator } from "./week-view-time-indicator.tsx"

/** A swipe moves a day once it travels this far (px) or this fast (px/s) across. */
const SWIPE_DISTANCE = 64
const SWIPE_VELOCITY = 400

type GridProps = ComponentProps<typeof WeekViewGrid>

export function TimeGrid({
  scrollRef,
  now,
  fullDays,
  count,
  loading,
  emptyLabel,
  pinching,
  onSwipe,
  ...grid
}: GridProps & {
  readonly scrollRef: RefObject<HTMLDivElement | null>
  readonly now: Date
  readonly fullDays: ReadonlySet<string>
  readonly count: DayCount | null
  readonly loading: boolean
  /** Shown over the grid when set: the period holds no post. */
  readonly emptyLabel?: string | undefined
  /** True while two fingers pinch: their pan is no swipe. */
  readonly pinching: RefObject<boolean>
  /** Set on the phone's day view: a horizontal swipe moves a day (-1 back, 1 forward). */
  readonly onSwipe?: ((days: number) => void) | undefined
}) {
  const { dayEndHour, dayStartHour, days, hourCycle, hourHeight } = grid
  const opened = useRef(false)

  // Open at the hour before now, once the scroller has a height
  useLayoutEffect(() => {
    const scroller = scrollRef.current
    if (opened.current || !scroller || scroller.clientHeight === 0) return
    opened.current = true
    const hour = Math.max(dayStartHour, Math.min(now.getHours() - 1, dayEndHour - 1))
    scroller.scrollTop = (hour - dayStartHour) * hourHeight
  }, [scrollRef, now, dayStartHour, dayEndHour, hourHeight])

  // The hour label the now pill would sit on: within 14px of it, the pill says the time instead
  const minutes = now.getHours() * 60 + now.getMinutes()
  const nearest = Math.round(minutes / 60)
  const covered = days.some((day) => day.isToday) && Math.abs(minutes - nearest * 60) * (hourHeight / 60) < 14 ?
    nearest :
    null

  const height = useMemo(() => ({ height: (dayEndHour - dayStartHour) * hourHeight }), [
    dayEndHour,
    dayStartHour,
    hourHeight
  ])

  const onPanEnd = (_: unknown, info: PanInfo) => {
    if (!onSwipe || grid.dragLook?.drag.dragging || pinching.current) return
    if (Math.abs(info.offset.x) < Math.abs(info.offset.y)) return
    if (Math.abs(info.offset.x) < SWIPE_DISTANCE && Math.abs(info.velocity.x) < SWIPE_VELOCITY) return
    onSwipe(info.offset.x < 0 ? 1 : -1)
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col" aria-busy={loading || undefined}>
      <div className="relative shrink-0">
        <CalendarDayHeaders days={days} fullDays={fullDays} count={count} />
        {loading ? <CalendarLoadingBar /> : null}
      </div>
      <motion.div
        ref={scrollRef}
        {...(onSwipe ? { onPanEnd } : {})}
        className={cn(
          "relative min-h-0 flex-1 overflow-y-auto overscroll-contain [touch-action:pan-x_pan-y]",
          onSwipe && "touch-pan-y"
        )}
      >
        {emptyLabel === undefined || loading ?
          null :
          (
            <p className="pointer-events-none sticky top-4 z-30 mx-auto -mb-8 h-8 w-fit rounded-full border border-hairline bg-bg px-3.5 text-[13px] leading-[30px] text-fg-muted">
              {emptyLabel}
            </p>
          )}
        <div className="relative flex" style={height}>
          <WeekViewTimeAxis
            dayStartHour={dayStartHour}
            dayEndHour={dayEndHour}
            hourHeight={hourHeight}
            hourCycle={hourCycle}
            covered={covered}
          />
          <WeekViewGrid {...grid} />
          <WeekViewTimeIndicator
            days={days}
            now={now}
            hourHeight={hourHeight}
            dayStartHour={dayStartHour}
            dayEndHour={dayEndHour}
            hourCycle={hourCycle}
          />
        </div>
      </motion.div>
    </div>
  )
}
