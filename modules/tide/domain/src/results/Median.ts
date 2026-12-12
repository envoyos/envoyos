/**
 * The median, as every result in tide reads it.
 *
 * @since 0.0.1
 */

/**
 * The middle value of `values` (the mean of the two middle ones for an even count), `null` for none.
 *
 * **Example** (An even count)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { median } from "@envoyos/tide-domain/results/Median"
 *
 * assert.strictEqual(median([4, 1, 3, 2]), 2.5)
 * assert.strictEqual(median([]), null)
 * ```
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const median = (values: ReadonlyArray<number>): number | null => {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2
}
