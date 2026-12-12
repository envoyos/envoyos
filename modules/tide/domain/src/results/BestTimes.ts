/**
 * When to post: the hours of the week the account's own posts did best and its audience is most active, spread apart.
 *
 * @since 0.0.1
 */
import * as DateTime from "effect/DateTime"
import * as Schema from "effect/Schema"
import { isQuiet, type QuietHours } from "../settings/Settings.ts"

/**
 * An hour of the week (in the user's time zone) and how active the audience was then, on average.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ActivitySlot {
  /** 0 (Sunday) to 6. */
  readonly weekday: number
  /** 0 to 23. */
  readonly hour: number
  readonly activity: number
}

const HOURS_A_WEEK = 168

// Hours between two hours of the week, the shorter way round.
const apart = (a: ActivitySlot, b: ActivitySlot) => {
  const distance = Math.abs(a.weekday * 24 + a.hour - (b.weekday * 24 + b.hour))
  return Math.min(distance, HOURS_A_WEEK - distance)
}

/**
 * The `count` most active hours of the week, each at least `gapHours` from the others, most active first; hours with no
 * activity are never chosen.
 *
 * **Example** (Two busy hours next to each other: only the busier)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { bestTimesOf } from "@envoyos/tide-domain/results/BestTimes"
 *
 * const slots = [{ weekday: 1, hour: 9, activity: 50 }, { weekday: 1, hour: 10, activity: 40 }]
 * assert.deepStrictEqual(bestTimesOf(slots, { count: 2, gapHours: 3 }), [{ weekday: 1, hour: 9, activity: 50 }])
 * ```
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const bestTimesOf = (
  slots: ReadonlyArray<ActivitySlot>,
  options: { readonly count: number; readonly gapHours: number }
): ReadonlyArray<ActivitySlot> => {
  const chosen: Array<ActivitySlot> = []
  const busiest = [...slots].filter((slot) => slot.activity > 0).sort((a, b) =>
    b.activity - a.activity || a.weekday - b.weekday || a.hour - b.hour
  )
  for (const slot of busiest) {
    if (chosen.length === options.count) break
    if (chosen.every((other) => apart(slot, other) >= options.gapHours)) chosen.push(slot)
  }
  return chosen
}

/**
 * An account needs this many posts in 90 days before its own results shape its best times; fewer, and only when its
 * followers are active does.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const MIN_POSTS_FOR_OWN = 20

/**
 * One of the account's own posts: the hour of the week it went out (in the user's time zone) and its impressions
 * against the account's median.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface PostedAt {
  readonly weekday: number
  readonly hour: number
  readonly relativeImpressions: number
}

/**
 * Every hour of the week, how good it is to post then (0 to 1), and what that was read from: the account's own posts
 * (weighted by its audience when captured), its audience alone, or nothing yet.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const BestTimesGrid = Schema.Struct({
  basis: Schema.Literals(["posts", "audience", "none"]),
  timeZone: Schema.String,
  cells: Schema.Array(Schema.Struct({ weekday: Schema.Int, hour: Schema.Int, activity: Schema.Number }))
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type BestTimesGrid = typeof BestTimesGrid.Type

const indexOf = (weekday: number, hour: number) => weekday * 24 + hour

const normalized = (values: ReadonlyArray<number>) => {
  const top = Math.max(0, ...values)
  return values.map((value) => top === 0 ? 0 : Math.round(value / top * 1000) / 1000)
}

const cellsOf = (values: ReadonlyArray<number>): ReadonlyArray<ActivitySlot> =>
  values.map((activity, index) => ({ weekday: Math.floor(index / 24), hour: index % 24, activity }))

/**
 * The best times grid: with `MIN_POSTS_FOR_OWN` posts or more, each hour's mean relative impressions, smoothed over its
 * neighbours (0.25, 0.5, 0.25, wrapping Saturday night into Sunday) and weighted by the audience when captured
 * (`own × (0.5 + 0.5 × audience)`); with fewer, the audience alone; with neither, 168 zeros. Always normalized to 0..1.
 *
 * **Example** (Too few posts, no audience)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { bestTimesGridOf } from "@envoyos/tide-domain/results/BestTimes"
 *
 * const grid = bestTimesGridOf({ posts: [], audience: [], timeZone: "UTC" })
 * assert.deepStrictEqual([grid.basis, grid.cells.length], ["none", 168])
 * ```
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const bestTimesGridOf = (input: {
  readonly posts: ReadonlyArray<PostedAt>
  readonly audience: ReadonlyArray<ActivitySlot>
  readonly timeZone: string
}): BestTimesGrid => {
  const audience = Array.from({ length: HOURS_A_WEEK }, () => 0)
  for (const slot of input.audience) audience[indexOf(slot.weekday, slot.hour)] = slot.activity
  const hasAudience = audience.some((value) => value > 0)

  if (input.posts.length < MIN_POSTS_FOR_OWN) {
    return {
      basis: hasAudience ? "audience" : "none",
      timeZone: input.timeZone,
      cells: cellsOf(normalized(audience))
    }
  }

  const sums = Array.from({ length: HOURS_A_WEEK }, () => ({ total: 0, n: 0 }))
  for (const post of input.posts) {
    const cell = sums[indexOf(post.weekday, post.hour)]!
    cell.total += post.relativeImpressions
    cell.n += 1
  }
  const own = sums.map((cell) => cell.n === 0 ? 0 : cell.total / cell.n)
  const smoothed = own.map((value, index) =>
    0.25 * own[(index + HOURS_A_WEEK - 1) % HOURS_A_WEEK]! + 0.5 * value + 0.25 * own[(index + 1) % HOURS_A_WEEK]!
  )
  const weights = normalized(audience)
  return {
    basis: "posts",
    timeZone: input.timeZone,
    cells: cellsOf(
      normalized(smoothed.map((value, index) => hasAudience ? value * (0.5 + 0.5 * weights[index]!) : value))
    )
  }
}

/**
 * The best `count` hours of `day` (`YYYY-MM-DD` in the grid's time zone) to post, at least `gapHours` apart, after
 * `from` (epoch milliseconds) and outside quiet hours, in time order. Hours with nothing to go on are never chosen.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const bestSlotsOn = (grid: BestTimesGrid, day: string, options: {
  readonly from: number
  readonly quietHours: QuietHours | null
  readonly count: number
  readonly gapHours: number
}): ReadonlyArray<{ readonly at: number; readonly activity: number }> => {
  const [year, month, date] = day.split("-").map(Number)
  const hours = Array.from({ length: 24 }, (_, hour) => {
    const at = DateTime.makeZonedUnsafe(
      { year: year!, month: month!, day: date!, hour, minute: 0, second: 0 },
      { timeZone: grid.timeZone, adjustForTimeZone: true }
    )
    const weekday = DateTime.toParts(at).weekDay
    return {
      at: at.epochMilliseconds,
      activity: grid.cells[indexOf(weekday, hour)]?.activity ?? 0
    }
  }).filter((slot) =>
    slot.at > options.from && slot.activity > 0 &&
    !isQuiet({ timeZone: grid.timeZone, quietHours: options.quietHours }, DateTime.makeUnsafe(slot.at))
  )
  const chosen: Array<{ readonly at: number; readonly activity: number }> = []
  for (const slot of hours.toSorted((a, b) => b.activity - a.activity || a.at - b.at)) {
    if (chosen.length === options.count) break
    if (chosen.every((other) => Math.abs(other.at - slot.at) >= options.gapHours * 3_600_000)) chosen.push(slot)
  }
  return chosen.toSorted((a, b) => a.at - b.at)
}
