// Adapted from calendarcn (src/lib/event-utils.ts: getPeriodStart, getVisibleDays, getWeekViewStepDays), MIT License,
// Copyright (c) 2026 Victor Nogueira. https://github.com/vmnog/calendarcn

import { addDays, format, isSameMonth, isSameYear, startOfDay, startOfWeek } from "date-fns"

import type { CalendarView } from "./model.ts"

/** Days each view shows, and moves by. */
export const DAYS_OF: Record<CalendarView, number> = { week: 7, "3day": 3, day: 1, agenda: 14 }

/** The first day the view shows for `date`: the week's first day (Monday unless `weekStartsOn` says), else the day itself. */
export const periodStart = (date: Date, view: CalendarView, weekStartsOn: 0 | 1 = 1): Date =>
  view === "week" ? startOfWeek(date, { weekStartsOn }) : startOfDay(date)

/** The days the view shows from `start`. */
export const periodDays = (start: Date, view: CalendarView): ReadonlyArray<Date> =>
  Array.from({ length: DAYS_OF[view] }, (_, index) => addDays(start, index))

/**
 * The header's title: "Dec 10" for a day (its column says the weekday), "Dec 7 – 13, 2026" for a range, naming the
 * month or year again when it changes.
 */
export const rangeLabel = (days: ReadonlyArray<Date>): string => {
  const first = days[0]
  const last = days[days.length - 1]
  if (!first || !last) return ""
  if (days.length === 1) return format(first, "MMM d")
  if (!isSameYear(first, last)) return `${format(first, "MMM d, yyyy")} – ${format(last, "MMM d, yyyy")}`
  if (!isSameMonth(first, last)) return `${format(first, "MMM d")} – ${format(last, "MMM d, yyyy")}`
  return `${format(first, "MMM d")} – ${format(last, "d, yyyy")}`
}
