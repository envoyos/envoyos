/**
 * An account's week: what is scheduled each day, the posting limits it breaks, and the days with no post.
 *
 * @since 0.0.1
 */
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Schema from "effect/Schema"
import { AccountId, ReminderId, SuggestionId } from "../Ids.ts"
import { SuggestionKind } from "../suggestions/Kinds.ts"
import { type Clock, ScheduleWarning, scheduleWarnings } from "./Timing.ts"

/**
 * A planned post: a scheduled suggestion, or one the account already posted that week.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const PlannedPost = Schema.Struct({
  suggestionId: Schema.NullOr(SuggestionId),
  kind: SuggestionKind,
  text: Schema.String,
  at: Schema.DateTimeUtc,
  posted: Schema.Boolean,
  original: Schema.Boolean,
  warnings: Schema.Array(ScheduleWarning),
  /** Suggestions it is planned with (`partOf` links), such as a quote from another account a few hours later. */
  partOf: Schema.Array(SuggestionId).pipe(Schema.withDecodingDefaultKey(Effect.succeed([])))
})

/**
 * An account's week, day by day in the user's time zone: its posts, and whether the day has no original (a gap).
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class WeekPlan extends Schema.Class<WeekPlan>("@envoyos/tide-domain/plan/Plan/WeekPlan")({
  accountId: AccountId,
  timeZone: Schema.String,
  days: Schema.Array(Schema.Struct({ day: Schema.String, posts: Schema.Array(PlannedPost), gap: Schema.Boolean }))
}) {}

/**
 * A reminder to post a scheduled suggestion: `pending`, then `sent` (by Telegram) or `cancelled` (posted, moved or
 * skipped first).
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class Reminder extends Schema.Class<Reminder>("@envoyos/tide-domain/plan/Plan/Reminder")({
  id: ReminderId,
  suggestionId: SuggestionId,
  accountId: AccountId,
  at: Schema.DateTimeUtc,
  status: Schema.Literals(["pending", "sent", "cancelled"])
}) {}

/**
 * A post in a week, before its warnings.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface WeekPost {
  readonly suggestionId: string | null
  readonly kind: SuggestionKind
  readonly text: string
  readonly at: number
  readonly posted: boolean
  readonly original: boolean
}

/**
 * The days `days` (each `YYYY-MM-DD` with the epoch milliseconds it starts and ends at) laid out with `posts`: each
 * post's warnings against the account's other originals, and whether the day has no original.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const weekOf = (
  days: ReadonlyArray<{ readonly day: string; readonly start: number; readonly end: number }>,
  posts: ReadonlyArray<WeekPost>,
  clock: Clock
) =>
  days.map(({ day, end, start }) => {
    const ofDay = posts.filter((post) => post.at >= start && post.at < end).sort((a, b) => a.at - b.at)
    return {
      day,
      posts: ofDay.map((post) => ({
        ...post,
        warnings: post.posted ? [] : scheduleWarnings(
          post.at,
          posts.filter((other) => other !== post && other.original).map((other) => other.at),
          clock,
          post.original
        )
      })),
      gap: !ofDay.some((post) => post.original)
    }
  })

/**
 * The day `at` (epoch milliseconds) falls on in `timeZone`, as `YYYY-MM-DD`.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const dayOf = (at: number, timeZone: string): string => {
  const parts = DateTime.toParts(DateTime.makeZonedUnsafe(at, { timeZone }))
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`
}

/**
 * When `day` (`YYYY-MM-DD`) starts and ends in `timeZone`, as epoch milliseconds (its end is the next day's start).
 *
 * **Example** (A day in Kolkata)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { boundsOf } from "@envoyos/tide-domain/plan/Plan"
 *
 * const { start } = boundsOf("2026-12-07", "Asia/Kolkata")
 * assert.strictEqual(new Date(start).toISOString(), "2026-12-06T18:30:00.000Z")
 * ```
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const boundsOf = (day: string, timeZone: string) => {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number]
  const startOf = (offset: number) =>
    DateTime.makeZonedUnsafe(
      { year, month, day: date + offset, hour: 0, minute: 0, second: 0, millisecond: 0 },
      { timeZone, adjustForTimeZone: true }
    ).epochMilliseconds
  return { start: startOf(0), end: startOf(1) }
}

/**
 * The seven days from the Monday of the week holding `day`, each with its bounds in `timeZone`.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const weekFrom = (day: string, timeZone: string) => {
  const { start } = boundsOf(day, timeZone)
  const weekday = DateTime.toParts(DateTime.makeZonedUnsafe(start, { timeZone })).weekDay
  const monday = dayOf(start - ((weekday + 6) % 7) * 86_400_000 + 12 * 3_600_000, timeZone)
  const days: Array<{ day: string; start: number; end: number }> = []
  let current = monday
  for (let index = 0; index < 7; index++) {
    const bounds = boundsOf(current, timeZone)
    days.push({ day: current, ...bounds })
    current = dayOf(bounds.end + 12 * 3_600_000, timeZone)
  }
  return days
}
