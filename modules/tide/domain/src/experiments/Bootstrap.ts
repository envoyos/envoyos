/**
 * How sure an experiment's difference is: a seeded bootstrap of the difference of two arms' medians, so the same
 * numbers always give the same interval.
 *
 * @since 0.0.1
 */
import { median } from "../results/Median.ts"

/** Each arm needs this many values before the interval means anything. */
const MIN_VALUES = 3

// A small seeded generator (mulberry32): the same seed gives the same draws.
const mulberry32 = (seed: number) => {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6D2B79F5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const round = (n: number) => Math.round(n * 1000) / 1000

/**
 * The difference of `b`'s median from `a`'s, and its `level` interval from `resamples` bootstrap draws, rounded to three
 * decimals; `null` when either arm has fewer than 3 values.
 *
 * **Example** (Identical arms)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { bootstrapMedianDiff } from "@envoyos/tide-domain/experiments/Bootstrap"
 *
 * assert.deepStrictEqual(bootstrapMedianDiff([1, 1, 1], [1, 1, 1], { seed: 7 }), { diff: 0, low: 0, high: 0 })
 * ```
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const bootstrapMedianDiff = (
  a: ReadonlyArray<number>,
  b: ReadonlyArray<number>,
  options: { readonly seed: number; readonly resamples?: number | undefined; readonly level?: number | undefined }
): { readonly diff: number; readonly low: number; readonly high: number } | null => {
  if (a.length < MIN_VALUES || b.length < MIN_VALUES) return null
  const random = mulberry32(options.seed)
  const resample = (values: ReadonlyArray<number>) =>
    median(values.map(() => values[Math.floor(random() * values.length)]!))!
  const diffs = Array.from({ length: options.resamples ?? 2000 }, () => resample(b) - resample(a)).sort((x, y) => x - y)
  const tail = (1 - (options.level ?? 0.9)) / 2
  const at = (q: number) => diffs[Math.min(diffs.length - 1, Math.max(0, Math.floor(q * diffs.length)))]!
  return { diff: round(median(b)! - median(a)!), low: round(at(tail)), high: round(at(1 - tail)) }
}
