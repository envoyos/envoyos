// Reading a best times grid at a moment: how good an hour is, and the best few hours of the days ahead.
import { bestSlotsOn, type BestTimesGrid } from "@envoyos/tide-domain/results/BestTimes"
import type { QuietHours } from "@envoyos/tide-domain/settings/Settings"

const DAY = 86_400_000
const WEEKDAYS: Readonly<Record<string, number>> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }

const formats = new Map<string, Intl.DateTimeFormat>()

// The grid's day, weekday and hour at `at`, in its time zone. Formatters are kept per zone: the time list asks 96 times.
const partsOf = (at: number, timeZone: string) => {
  let format = formats.get(timeZone)
  if (format === undefined) {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      weekday: "short",
      hour: "2-digit",
      hourCycle: "h23"
    })
    formats.set(timeZone, format)
  }
  const parts = Object.fromEntries(format.formatToParts(at).map((part) => [part.type, part.value]))
  return {
    day: `${parts["year"]}-${parts["month"]}-${parts["day"]}`,
    weekday: WEEKDAYS[parts["weekday"] ?? ""] ?? 0,
    hour: Number(parts["hour"])
  }
}

/** How good the hour holding `at` is to post, 0 to 1, from the grid (in its own time zone). */
export const activityAt = (grid: BestTimesGrid, at: number): number => {
  const { weekday, hour } = partsOf(at, grid.timeZone)
  return grid.cells[weekday * 24 + hour]?.activity ?? 0
}

/** The best three hours left today and the best three tomorrow, outside quiet hours, in time order. */
export const nextBestSlots = (
  grid: BestTimesGrid,
  now: number,
  quietHours: QuietHours | null
): ReadonlyArray<{ readonly at: number; readonly activity: number }> =>
  [now, now + DAY].flatMap((at) =>
    bestSlotsOn(grid, partsOf(at, grid.timeZone).day, { from: now, quietHours, count: 3, gapHours: 2 })
  )
