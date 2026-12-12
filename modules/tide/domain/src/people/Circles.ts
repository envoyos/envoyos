/**
 * The circles tide offers, in the order lists sort people by.
 *
 * @since 0.0.1
 */

/**
 * The circles offered first, closest first: owner-made names sort after them.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const CIRCLE_ORDER = ["inner", "team", "peers", "targets"] as const

/**
 * A circle's place in lists: the offered circles in order, then any other name, then no circle.
 *
 * **Example** (An owner-made circle after targets)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { circleRank } from "@envoyos/tide-domain/people/Circles"
 *
 * assert.deepStrictEqual([circleRank("inner"), circleRank("investors"), circleRank(null)], [0, 4, 5])
 * ```
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const circleRank = (circle: string | null): number => {
  if (circle === null) return CIRCLE_ORDER.length + 1
  const at = (CIRCLE_ORDER as ReadonlyArray<string>).indexOf(circle.toLowerCase())
  return at === -1 ? CIRCLE_ORDER.length : at
}
