/**
 * How an account's follower goal is going, from its brief's `goal`.
 *
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"

/**
 * How a goal is going: the goal (`followers` by `by`, set at `since`, when the account had `startValue` followers),
 * where the account is, the share of the way done, the gain needed each day from now, and whether the pace since it
 * was set reaches the target in time.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const GoalProgress = Schema.Struct({
  goal: Schema.Struct({
    followers: Schema.Int,
    by: Schema.DateTimeUtc,
    since: Schema.DateTimeUtc,
    startValue: Schema.NullOr(Schema.Int)
  }),
  current: Schema.NullOr(Schema.Int),
  done: Schema.NullOr(Schema.Number),
  neededPerDay: Schema.NullOr(Schema.Number),
  onTrack: Schema.NullOr(Schema.Boolean)
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type GoalProgress = typeof GoalProgress.Type

const DAY = 86_400_000

/**
 * The progress of a goal (times in epoch milliseconds) with the account at `current` followers at `now`. Nothing is
 * known when the followers now or at the start are unknown (`null`).
 *
 * **Example** (Halfway there, half the time gone)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { progressOf } from "@envoyos/tide-domain/accounts/GoalProgress"
 *
 * const goal = { startValue: 1000, followers: 2000, since: 0, by: 100 * 86_400_000 }
 * assert.deepStrictEqual(progressOf(goal, 1500, 50 * 86_400_000), { done: 0.5, neededPerDay: 10, onTrack: true })
 * ```
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const progressOf = (
  goal: {
    readonly followers: number
    readonly by: number
    readonly since: number
    readonly startValue: number | null
  },
  current: number | null,
  now: number
): { readonly done: number | null; readonly neededPerDay: number | null; readonly onTrack: boolean | null } => {
  if (current === null || goal.startValue === null) return { done: null, neededPerDay: null, onTrack: null }
  const way = goal.followers - goal.startValue
  const done = way <= 0 ? 1 : Math.min(1, Math.max(0, (current - goal.startValue) / way))
  const daysLeft = Math.max(0, (goal.by - now) / DAY)
  const left = Math.max(0, goal.followers - current)
  const neededPerDay = left === 0 ? 0 : daysLeft === 0 ? null : left / daysLeft
  const daysGone = (now - goal.since) / DAY
  const pace = daysGone <= 0 ? 0 : (current - goal.startValue) / daysGone
  const onTrack = left === 0 || (daysLeft > 0 && pace * daysLeft >= left)
  return { done, neededPerDay, onTrack }
}
