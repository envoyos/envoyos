/**
 * Normalize usage returned by Responses, Chat Completions and Anthropic Messages.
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
 * Converts the usage block of a final Responses or Chat Completions body to billable counts. Missing cache and
 * reasoning details count as zero.
 *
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

/**
 * Token counts as Anthropic Messages and OpenAI-compatible Chat Completions report them, in any stream packet or
 * final body. Anthropic sends `null` for counts it has not measured yet.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ReportedUsage {
  readonly input_tokens?: number | null | undefined
  readonly output_tokens?: number | null | undefined
  readonly cache_read_input_tokens?: number | null | undefined
  readonly cache_creation_input_tokens?: number | null | undefined
  readonly prompt_tokens?: number | undefined
  readonly completion_tokens?: number | undefined
  readonly prompt_tokens_details?: { readonly cached_tokens?: number | undefined } | undefined
  readonly completion_tokens_details?: { readonly reasoning_tokens?: number | undefined } | undefined
}

/**
 * Convert reported usage to billable counts. Anthropic's `input_tokens` excludes cache reads and writes, so both are
 * added back to the input total. Returns `undefined` when input or output is missing, or when the report is
 * inconsistent: more cached tokens than input, or an input total past a 32-bit count. Never fails.
 *
 * @stability unstable
 * @category conversions
 * @since 0.0.1
 */
export function normalizeUsage(reported: ReportedUsage, tools: number): Counts | undefined {
  const cached = reported.cache_read_input_tokens ?? reported.prompt_tokens_details?.cached_tokens ?? 0
  const cacheWrite = reported.cache_creation_input_tokens ?? 0
  const output = reported.output_tokens ?? reported.completion_tokens
  const input = reported.prompt_tokens ??
    (reported.input_tokens == null ? undefined : reported.input_tokens + cached + cacheWrite)

  if (input === undefined || output == null || cached > input || input > 2147483647) return undefined

  return {
    input,
    ...(cacheWrite > 0 && { cacheWrite }),
    output,
    cached,
    tools,
    reasoning: reported.completion_tokens_details?.reasoning_tokens ?? 0
  }
}
