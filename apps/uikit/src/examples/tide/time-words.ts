import {
  addDays,
  differenceInDays,
  differenceInHours,
  differenceInMinutes,
  differenceInSeconds,
  format,
  intervalToDuration,
  isSameYear
} from "date-fns"

/** A post's age the way X's byline writes it: "now", "42s", "5m", "3h", then "Dec 4", with the year once it differs. */
export const postAge = (at: Date, now: Date): string => {
  const seconds = differenceInSeconds(now, at)
  if (seconds < 5) {
    return "now"
  }
  if (seconds < 60) {
    return `${seconds}s`
  }
  const minutes = differenceInMinutes(now, at)
  if (minutes < 60) {
    return `${minutes}m`
  }
  const hours = differenceInHours(now, at)
  if (hours < 24) {
    return `${hours}h`
  }
  return format(at, isSameYear(at, now) ? "MMM d" : "MMM d, yyyy")
}

/** What is left until `end`, in its two largest units: "2d 4h", "3h 12m", "12m", "45s"; `null` once it has passed. */
export const timeLeft = (now: Date, end: Date): string | null => {
  if (end.getTime() <= now.getTime()) {
    return null
  }
  const days = differenceInDays(end, now)
  const { hours = 0, minutes = 0, seconds = 0 } = intervalToDuration({ start: addDays(now, days), end })
  if (days > 0) {
    return hours > 0 ? `${days}d ${hours}h` : `${days}d`
  }
  if (hours > 0) {
    return `${hours}h ${minutes}m`
  }
  return minutes > 0 ? `${minutes}m` : `${seconds}s`
}

const twoDigits = (value: number) => String(value).padStart(2, "0")

/** A media time as a player shows it: "0:05", "12:40", "1:02:03". */
export const clock = (totalSeconds: number): string => {
  const whole = Number.isFinite(totalSeconds) ? Math.max(0, Math.floor(totalSeconds)) : 0
  const { hours = 0, minutes = 0, seconds = 0 } = intervalToDuration({ start: 0, end: whole * 1000 })
  return hours > 0 ? `${hours}:${twoDigits(minutes)}:${twoDigits(seconds)}` : `${minutes}:${twoDigits(seconds)}`
}
