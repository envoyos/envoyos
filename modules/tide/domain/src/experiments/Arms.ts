/**
 * Keeping an experiment's arms even: the cycle writes for the arm with the fewest suggestions posted or open, and no arm
 * may lead the smallest by more than one.
 *
 * @since 0.0.1
 */

/**
 * The arm to write for next: the one with the fewest posted plus open suggestions, the first in order on ties.
 *
 * **Example** (A tie goes to the first arm)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { nextArm } from "@envoyos/tide-domain/experiments/Arms"
 *
 * assert.strictEqual(nextArm([["question", 2], ["statement", 2]]), "question")
 * ```
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const nextArm = (counts: ReadonlyArray<readonly [string, number]>): string =>
  counts.reduce((best, each) => each[1] < best[1] ? each : best)[0]

/**
 * Whether one more suggestion for `arm` keeps the arms even: after it, no arm leads the smallest by more than one.
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const armAllowed = (counts: ReadonlyArray<readonly [string, number]>, arm: string): boolean => {
  const after = counts.map(([name, n]) => name === arm ? n + 1 : n)
  return counts.some(([name]) => name === arm) && Math.max(...after) - Math.min(...after) <= 1
}
