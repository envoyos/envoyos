/**
 * How focused an account is: of its last 15 originals, the share on its pillars, against X's 50, 75 and 90% marks
 * (`research/x-algorithm.md`: an account read as one topic is shown to that topic's readers).
 *
 * @since 0.0.1
 */

/**
 * How many of the account's latest originals the score reads.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const NICHE_POSTS = 15

/**
 * `scattered` under 50%, `focused` from 50%, `strong` from 75%, `pure` from 90%.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type NicheLevel = "scattered" | "focused" | "strong" | "pure"

/**
 * The niche score of an account's latest originals, newest first, each `true` when on its pillars; only the first
 * `NICHE_POSTS` count. `share` is `null` with no posts.
 *
 * **Example** (12 of 15 on topic)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { nicheOf } from "@envoyos/tide-domain/feeds/Niche"
 *
 * const posts = [...Array(12).fill(true), ...Array(3).fill(false)]
 * assert.deepStrictEqual(nicheOf(posts), { posts: 15, onTopic: 12, share: 0.8, level: "strong" })
 * ```
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const nicheOf = (onTopic: ReadonlyArray<boolean>) => {
  const latest = onTopic.slice(0, NICHE_POSTS)
  const count = latest.filter(Boolean).length
  const share = latest.length === 0 ? null : count / latest.length
  const level: NicheLevel | null = share === null
    ? null
    : share >= 0.9
    ? "pure"
    : share >= 0.75
    ? "strong"
    : share >= 0.5
    ? "focused"
    : "scattered"
  return { posts: latest.length, onTopic: count, share, level }
}
