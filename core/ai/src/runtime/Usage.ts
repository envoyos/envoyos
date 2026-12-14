/**
 * Normalize usage returned by Responses and Chat Completions.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { ChatCompletionUsage } from "@effect/ai-openai-compat/OpenAiClient"
import type { ResponseUsage } from "@effect/ai-openai/OpenAiSchema"
import { Schema } from "effect"

import type { Counts } from "../budgets/Price.ts"

const details = Schema.Struct({
  cached_tokens: Schema.optionalKey(Schema.Number),
  reasoning_tokens: Schema.optionalKey(Schema.Number)
})

/**
 * @stability unstable
 * @category conversions
 * @since 0.0.1
 */
export function counts(usage: ResponseUsage | ChatCompletionUsage, tools: number): Counts {
  const responses = "input_tokens" in usage
  const input = responses ? usage.input_tokens_details : usage.prompt_tokens_details
  const output = responses ? usage.output_tokens_details : usage.completion_tokens_details
  return {
    input: responses ? usage.input_tokens : usage.prompt_tokens,
    output: responses ? usage.output_tokens : usage.completion_tokens,
    cached: Schema.is(details)(input) ? input.cached_tokens ?? 0 : 0,
    reasoning: Schema.is(details)(output) ? output.reasoning_tokens ?? 0 : 0,
    tools
  }
}
