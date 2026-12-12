// Follower growth as the chart's ranges: the account's followers day by day, with the posts that brought the most
// follows marked on the day they went out.
import type { Growth } from "@envoyos/tide-domain/results/Results"
import { unescapeText } from "@envoyos/tide-domain/x/XPost"
import type { TimePoint, TimeRange } from "@envoyos/tide-ui/tide/charts/time-chart"

const DAY = 86_400_000
const COUNT = new Intl.NumberFormat("en")

const dayFormat = (timeZone: string, weekday: boolean) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone,
    day: "numeric",
    month: "short",
    ...(weekday ? { weekday: "short" } : {})
  })

/** The post's opening words (X's text, unescaped): up to `max` characters, cut at a word, with an ellipsis when cut. */
export const openingOf = (text: string, max = 64): string => {
  const flat = unescapeText(text).replaceAll(/\s+/g, " ").trim()
  if (flat.length <= max) return flat
  const cut = flat.slice(0, max)
  const space = cut.lastIndexOf(" ")
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[,.;:!?]$/, "")}…`
}

const RANGES = [
  { id: "7D", days: 7, description: "Past 7 days" },
  { id: "30D", days: 30, description: "Past 30 days" },
  { id: "90D", days: 90, description: "Past 90 days" }
] as const

/**
 * The followers series as the chart's ranges, in `timeZone`: 7, 30 and 90 days, each offered only when it holds
 * two days or more and less than the range after it (the last one offered always). A marker post is ringed on the
 * last day at or before it went out, read as its opening words and the follows it brought.
 */
export const growthRanges = (growth: Growth, timeZone: string): ReadonlyArray<TimeRange> => {
  const long = dayFormat(timeZone, true)
  const short = dayFormat(timeZone, false)
  const days = growth.followers.map((point) => point.day.epochMilliseconds)

  const markers = new Map<number, string>()
  for (const { card, follows } of growth.markers) {
    const posted = card.post.createdAt.epochMilliseconds
    const index = days.findLastIndex((day) => day <= posted)
    if (index === -1 || markers.has(index)) continue
    markers.set(index, `${openingOf(card.post.text, 48)} (+${COUNT.format(follows)} follows)`)
  }

  const points: ReadonlyArray<TimePoint & { readonly at: number }> = growth.followers.map((point, index) => {
    const at = new Date(point.day.epochMilliseconds)
    const marker = markers.get(index)
    return {
      at: point.day.epochMilliseconds,
      value: point.followers,
      label: long.format(at),
      tick: short.format(at),
      ...(marker === undefined ? {} : { marker })
    }
  })
  const last = points.at(-1)?.at ?? 0
  const ranges = RANGES.map((range) => ({
    id: range.id,
    description: range.description,
    points: points
      .filter((point) => point.at > last - range.days * DAY)
      .map(({ at: _, ...point }) => point)
  }))
  return ranges.filter((range, index) => {
    const next = ranges[index + 1]
    return next === undefined || (range.points.length >= 2 && range.points.length < next.points.length)
  })
}
