/**
 * Which of an account's own posts are worth repurposing: ones that did twice its usual or more, at least a week old,
 * not repurposed in the last 60 days.
 *
 * @since 0.0.1
 */

/**
 * A post is a candidate at this many times the account's median impressions for its kind, or more.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const REPURPOSE_FACTOR = 2

/**
 * A post is a candidate once it is this many days old: its numbers have settled.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const REPURPOSE_MIN_AGE_DAYS = 7

/**
 * A post repurposed this recently isn't a candidate again.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const REPURPOSE_COOLDOWN_DAYS = 60

/**
 * Whether a post is worth repurposing: its final numbers at `REPURPOSE_FACTOR` times the median or more, at least
 * `REPURPOSE_MIN_AGE_DAYS` old, and not repurposed within `REPURPOSE_COOLDOWN_DAYS` (`null`: never).
 *
 * **Example** (Twice the median, a week old, never repurposed)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { isRepurposable } from "@envoyos/tide-domain/results/Repurpose"
 *
 * const input = { relativeImpressions: 2, final: true, ageDays: 7, lastRepurposedDaysAgo: null }
 * assert.isTrue(isRepurposable(input))
 * ```
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const isRepurposable = (input: {
  readonly relativeImpressions: number
  readonly final: boolean
  readonly ageDays: number
  readonly lastRepurposedDaysAgo: number | null
}): boolean =>
  input.final && input.relativeImpressions >= REPURPOSE_FACTOR && input.ageDays >= REPURPOSE_MIN_AGE_DAYS &&
  (input.lastRepurposedDaysAgo === null || input.lastRepurposedDaysAgo >= REPURPOSE_COOLDOWN_DAYS)
