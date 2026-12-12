// The trends an account saw, laid on the window's time line: where each was first and last seen as shares of the
// window, and the axis's ticks in the user's time zone.
import type { TrendSeen } from "@envoyos/tide-domain/feeds/Feeds"
import type { LaneTick, TrendLane } from "@envoyos/tide-ui/tide/feed/trend-lanes"

const HOUR = 3_600_000

/**
 * The trends of the `days` before `now` as lanes, the earliest first: each clamped to the window, read out with its
 * times in `timeZone`.
 */
export const lanesOf = (
  trends: ReadonlyArray<TrendSeen>,
  now: number,
  days: number,
  timeZone: string
): ReadonlyArray<TrendLane> => {
  const span = days * 24 * HOUR
  const start = now - span
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    ...(days > 1 ? { weekday: "short" } : {}),
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  })
  const share = (at: number) => Math.min(1, Math.max(0, (at - start) / span))
  return trends
    .toSorted((a, b) => a.firstSeenAt.epochMilliseconds - b.firstSeenAt.epochMilliseconds)
    .map((trend) => ({
      key: trend.name,
      name: trend.name,
      context: trend.context,
      promoted: trend.promoted,
      from: share(trend.firstSeenAt.epochMilliseconds),
      to: share(trend.lastSeenAt.epochMilliseconds),
      when: `${time.format(trend.firstSeenAt.epochMilliseconds)} to ${time.format(trend.lastSeenAt.epochMilliseconds)}`,
      bestPosition: trend.bestPosition,
      times: trend.times
    }))
}

/** Four ticks across the window, at its start, thirds and now: times of day for a day, weekdays for longer. */
export const ticksOf = (now: number, days: number, timeZone: string): ReadonlyArray<LaneTick> => {
  const span = days * 24 * HOUR
  const format = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    ...(days > 1 ? { weekday: "short", day: "numeric" } : { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
  })
  return [0, 1 / 3, 2 / 3].map((at) => ({ at, label: format.format(now - span + at * span) }))
    .concat({ at: 1, label: "Now" })
}
