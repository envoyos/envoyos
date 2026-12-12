/**
 * Time on X in sessions (ten idle minutes end one): how much of what was read was engaged with.
 *
 * @since 0.0.1
 */

/**
 * At least this many posts read without engaging once makes a session "just scrolling".
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const SCROLLING_READS = 10

/**
 * How a session went: `scrolling` (many posts read, none engaged with), `engaging` (something engaged with), or
 * `reading` (a few posts, none engaged with).
 *
 * **Example** (A long read with no likes or replies)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { sessionStyle } from "@envoyos/tide-domain/activity/BrowsingSessions"
 *
 * assert.strictEqual(sessionStyle({ read: 40, engaged: 0 }), "scrolling")
 * ```
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const sessionStyle = (session: { readonly read: number; readonly engaged: number }) => {
  if (session.engaged > 0) return "engaging" as const
  return session.read >= SCROLLING_READS ? "scrolling" as const : "reading" as const
}

/**
 * The share of posts read that were engaged with, from 0 to 1; `null` when nothing was read.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const engagedShare = (session: { readonly read: number; readonly engaged: number }): number | null =>
  session.read === 0 ? null : Math.min(1, session.engaged / session.read)
