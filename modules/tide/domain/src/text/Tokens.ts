/**
 * About how many model tokens a text costs. tide's budgets (the context's sections, the tool list) are approximate by
 * design, so one cheap rule used everywhere keeps their numbers comparable without a tokenizer.
 *
 * @since 0.0.1
 */

/**
 * About how many model tokens `text` costs: a quarter of its length, rounded up. The length is in UTF-16 code units,
 * as JavaScript counts it, so an emoji outside the Basic Multilingual Plane counts 2; that is on purpose: real
 * tokenizers charge such characters more, not less.
 *
 * **Example** (Four characters a token)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { estimateTokens } from "@envoyos/tide-domain/text/Tokens"
 *
 * assert.strictEqual(estimateTokens("abcd"), 1)
 * assert.strictEqual(estimateTokens("abcde"), 2)
 * ```
 *
 * @stability unstable
 * @category utilities
 * @since 0.0.1
 */
export const estimateTokens = (text: string): number => Math.ceil(text.length / 4)
