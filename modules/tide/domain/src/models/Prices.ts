/**
 * What the server's models cost: Anthropic's list prices and the cost of one call, in micro-dollars, so spend is
 * counted exactly and summed without rounding drift.
 *
 * @since 0.0.1
 */
import type * as Response from "effect/ai/Response"
import * as Schema from "effect/Schema"

/**
 * Tokens one model call used: input read at full price, output, and cache reads and writes.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const TokenUsage = Schema.Struct({
  inputTokens: Schema.Int,
  outputTokens: Schema.Int,
  cacheReadTokens: Schema.Int,
  cacheWriteTokens: Schema.Int
}).annotate({ identifier: "@envoyos/tide-domain/models/Prices/TokenUsage" })

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type TokenUsage = typeof TokenUsage.Type

/**
 * A model's rates in micro-dollars per million tokens; `long` holds the rates above a prompt size.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ModelPrice {
  readonly input: number
  readonly output: number
  readonly cacheRead: number
  readonly long?: {
    readonly above: number
    readonly input: number
    readonly output: number
    readonly cacheRead: number
  }
}

/**
 * Anthropic's list prices, checked 2026-12-11 (Haiku 5.5's cache read at a tenth of its input, as bluechip prices it
 * in production). Cache writes are priced from the input rate by the cache's lifetime.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const PRICES: Readonly<Record<string, ModelPrice>> = {
  "claude-sonnet-5-5": { input: 2_000_000, output: 10_000_000, cacheRead: 100_000 },
  "claude-haiku-5-5": {
    input: 100_000,
    output: 500_000,
    cacheRead: 10_000,
    long: { above: 100_000, input: 500_000, output: 2_500_000, cacheRead: 50_000 }
  }
}

/** A cache write costs the input rate times this, by how long the cache lasts. */
const CACHE_WRITE = { "5m": 1.25, "1h": 2 } as const

/**
 * A call's cost in micro-dollars, rounded up so many small calls never round to nothing. Cache writes are priced by
 * the job's cache lifetime, since the usage gives one number for them. Haiku's long rates apply to a prompt over
 * 100,000 tokens. An unknown model is priced as Sonnet, so a new id is never free.
 *
 * **Example** (A thousand tokens each way on Sonnet)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { costMicros } from "@envoyos/tide-domain/models/Prices"
 *
 * const usage = { inputTokens: 1000, outputTokens: 1000, cacheReadTokens: 0, cacheWriteTokens: 0 }
 * assert.strictEqual(costMicros("claude-sonnet-5-5", usage, "5m"), 12_000)
 * ```
 *
 * @stability unstable
 * @category prices
 * @since 0.0.1
 */
export const costMicros = (model: string, usage: TokenUsage, cacheTtl: "5m" | "1h", override?: ModelPrice): number => {
  const price = override ?? PRICES[model] ?? PRICES["claude-sonnet-5-5"]!
  const prompt = usage.inputTokens + usage.cacheReadTokens + usage.cacheWriteTokens
  const rates = price.long !== undefined && prompt > price.long.above ? price.long : price
  const total = usage.inputTokens * rates.input +
    usage.outputTokens * rates.output +
    usage.cacheReadTokens * rates.cacheRead +
    usage.cacheWriteTokens * rates.input * CACHE_WRITE[cacheTtl]
  return Math.ceil(total / 1_000_000)
}

/**
 * `effect/ai`'s usage as tide counts it: uncached input (the total less cache reads and writes when the provider
 * leaves it out), output, cache reads and cache writes.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const tokenUsage = (usage: Response.Usage): TokenUsage => {
  const cacheReadTokens = usage.inputTokens.cacheRead ?? 0
  const cacheWriteTokens = usage.inputTokens.cacheWrite ?? 0
  return {
    inputTokens: usage.inputTokens.uncached ??
      Math.max(0, (usage.inputTokens.total ?? 0) - cacheReadTokens - cacheWriteTokens),
    outputTokens: usage.outputTokens.total ?? 0,
    cacheReadTokens,
    cacheWriteTokens
  }
}
