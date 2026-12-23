/**
 * Conservative reservation and exact microdollar settlement for each priced model revision.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type * as Profiles from "@envoyos/protocol/ai/Profiles"
import { Clock, Effect } from "effect"

import { reject } from "../Errors.ts"
import type { GatewayRequest, Profile } from "../Models.ts"

/**
 * Provider token counts. Cached tokens are part of input, reasoning tokens part of output.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Counts {
  readonly input: number
  readonly output: number
  readonly cacheWrite?: number
  readonly cached: number
  readonly reasoning: number
  readonly tools: number
}

/**
 * Computes integer microdollars with a single upward rounding after summing token charges.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const charge = Effect.fnUntraced(function*(pricing: typeof Profiles.Pricing.Type, counts: Counts) {
  const { input, output, cached, tools, cacheWrite = 0, reasoning } = counts
  let rate: Pick<typeof pricing, "input" | "output" | "cached" | "cacheWrite" | "reasoning"> = pricing
  let threshold = 0
  for (const tier of pricing.tiers ?? []) {
    if (input > tier.above && tier.above > threshold) {
      rate = tier
      threshold = tier.above
    }
  }

  if (
    cached + cacheWrite > input || reasoning > output ||
    Object.values(counts).some((value) => !Number.isSafeInteger(value) || value < 0 || value > 2147483647)
  ) {
    return yield* reject("Malformed")
  }

  const amount = BigInt(input - cached - cacheWrite) * BigInt(rate.input) +
    BigInt(cached) * BigInt(rate.cached ?? rate.input) +
    BigInt(cacheWrite) * BigInt(rate.cacheWrite ?? rate.input) +
    BigInt(reasoning) * BigInt(rate.reasoning ?? rate.output) +
    BigInt(output - reasoning) * BigInt(rate.output)
  const total = (amount + BigInt(999999)) / BigInt(1000000) + BigInt(pricing.fixed ?? 0) +
    BigInt(tools) * BigInt(pricing.tool ?? 0)

  if (total > BigInt(1000000000000)) return yield* reject("Budget")

  return Number(total)
})

/**
 * Uses the configured context window to bound uncertain tokenization and multimedia costs. An embedding call reserves
 * its input instead: the UTF-8 bytes of each input, at most `profile.context` each, and no output. A byte count bounds
 * the token count of every tokenizer in use, so the reservation still covers the charge.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const estimate = Effect.fnUntraced(function*(profile: Profile, input: GatewayRequest, sdkTools = false) {
  const pricing = profile.pricing
  const embedding = input.mode === "embedding"
  const output = embedding ? 0 : input.maxTokens ?? profile.maxTokens
  const bytes = embedding ?
    (input.batch?.inputs ?? [input.prompt]).reduce(
      (total, text) => total + Math.min(Buffer.byteLength(text), profile.context),
      0
    ) :
    Buffer.byteLength(input.prompt) + Buffer.byteLength(input.system ?? "") +
    Buffer.byteLength(JSON.stringify([input.tools, input.schema]))

  if (!pricing || pricing.expiresAt !== undefined && pricing.expiresAt <= (yield* Clock.currentTimeMillis)) {
    return yield* reject("Unpriced", "Model prices are out of date. Open Models and save the profile.")
  }

  if (!embedding && input.mode !== "transcription" && bytes + output > profile.context) return yield* reject("Invalid")

  const window = embedding ? bytes : profile.context
  const rates = [pricing, ...(pricing.tiers ?? []).filter((tier) => tier.above < window)]
  const inputRate = Math.max(...rates.flatMap((rate) => [rate.input, rate.cached ?? 0, rate.cacheWrite ?? 0]))
  const outputRate = Math.max(inputRate, ...rates.flatMap((rate) => [rate.output, rate.reasoning ?? 0]))

  // If input is more expensive, a shorter answer can leave more room for billable input.
  const reserved = yield* charge(
    { ...pricing, tiers: [], input: inputRate, output: outputRate },
    {
      input: window - output,
      output,
      cached: 0,
      reasoning: 0,
      tools: sdkTools || input.tools?.length ? 64 : 0
    }
  )

  if (input.maxCost !== undefined && reserved > input.maxCost) return yield* reject("Budget")

  return { reserved, estimated: window }
})
