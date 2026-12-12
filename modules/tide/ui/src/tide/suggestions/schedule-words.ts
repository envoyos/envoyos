// How scheduling names a time: by its day ("Today", "Tomorrow", "Mon 14") and a 12-hour clock ("9:30 PM").
import { differenceInCalendarDays, format } from "date-fns"

/** The day of `wall` as seen from `today` (both wall clocks): "Today", "Tomorrow", else "Mon 14". */
export const dayWords = (wall: Date, today: Date): string => {
  const days = differenceInCalendarDays(wall, today)
  return days === 0 ? "Today" : days === 1 ? "Tomorrow" : format(wall, "EEE d")
}

/** `wall` with its day, as seen from `today`: "Today, 9:30 PM", "Mon 14, 9:30 AM". */
export const whenWords = (wall: Date, today: Date): string => `${dayWords(wall, today)}, ${format(wall, "h:mm a")}`

/** The same inside a sentence: "today at 9:30 PM", "on Mon 14 at 9:30 AM". */
export const whenPhrase = (wall: Date, today: Date): string => {
  const day = dayWords(wall, today)
  const named = day === "Today" || day === "Tomorrow" ? day.toLowerCase() : `on ${day}`
  return `${named} at ${format(wall, "h:mm a")}`
}
