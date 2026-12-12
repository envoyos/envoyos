// How focused an account's own posts are over time: the share on its pillars in a sliding run of posts, oldest to
// newest, so the niche meter can say whether it is getting more focused or less.
const RUN = 5

/**
 * The share on topic of each run of `RUN` posts, oldest run first, from the latest posts (newest first, as the niche
 * score lists them); fewer posts than a run give none.
 */
export const nicheTrend = (latest: ReadonlyArray<boolean>): ReadonlyArray<number> => {
  const oldestFirst = latest.toReversed()
  return oldestFirst.slice(RUN - 1).map((_, index) => {
    const run = oldestFirst.slice(index, index + RUN)
    return run.filter(Boolean).length / RUN
  })
}

/** Which way the niche moved over the trend, in words: "Up from 60%", "Down from 100%", "Steady"; `null` without one. */
export const trendWords = (trend: ReadonlyArray<number>): string | null => {
  const first = trend[0]
  const last = trend.at(-1)
  if (first === undefined || last === undefined || trend.length < 2) return null
  const from = Math.round(first * 100)
  if (Math.round(last * 100) === from) return "Steady over your last posts"
  return `${last > first ? "Up" : "Down"} from ${from}% a few posts ago`
}
