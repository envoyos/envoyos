// Account health in words and points: which flag leads an account's banner on Home, and the days Growth's Health tab
// charts and lists.
import type { HealthDay, HealthFlag } from "@envoyos/tide-domain/health/Health"
import type { TimePoint } from "@envoyos/tide-ui/tide/charts/time-chart"
import { format, parseISO } from "date-fns"

// Most telling first. A stale capture never leads: Home already nudges to capture, and it says the numbers are old,
// not that the account is unwell.
const ORDER: ReadonlyArray<HealthFlag["code"]> = [
  "reachDrop",
  "unfollowSpike",
  "noPosts",
  "postingBurst",
  "replyRatioLow"
]

/** The flag an account's banner leads with, and how many others it has; `null` when none is worth a banner. */
export const bannerOf = (
  flags: ReadonlyArray<HealthFlag>
): { readonly lead: HealthFlag; readonly others: number } | null => {
  const shown = flags.filter((flag) => ORDER.includes(flag.code))
    .toSorted((a, b) => ORDER.indexOf(a.code) - ORDER.indexOf(b.code))
  return shown[0] === undefined ? null : { lead: shown[0], others: shown.length - 1 }
}

const label = (day: string) => format(parseISO(day), "EEE d MMM")
const tick = (day: string) => format(parseISO(day), "d MMM")

/** A day's line on a chart, oldest first, ringed on the days a flag was raised. */
const pointsOf = (
  days: ReadonlyArray<HealthDay>,
  value: (day: HealthDay) => number | null
): ReadonlyArray<TimePoint> =>
  days.toReversed().flatMap((day) => {
    const shown = value(day)
    return shown === null ? [] : [{
      value: shown,
      label: label(day.day),
      tick: tick(day.day),
      ...(day.flags.length === 0 ? {} : { marker: `${day.flags.length} ${day.flags.length === 1 ? "flag" : "flags"}` })
    }]
  })

/** Reach, the median of the last 7 days' posts, day by day. */
export const reachPoints = (days: ReadonlyArray<HealthDay>) => pointsOf(days, (day) => day.reachMedian7d)

/** Followers gained (or lost) over the 7 days to each day. */
export const followerPoints = (days: ReadonlyArray<HealthDay>) => pointsOf(days, (day) => day.followersDelta7d)

/** A day as the list names it: "Fri 11 Dec". */
export const dayWords = label
