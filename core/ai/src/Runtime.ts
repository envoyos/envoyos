/**
 * Shared SDK layers for server applications using tools, structured generation and streams.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as AnthropicClient from "@effect/ai-anthropic/AnthropicClient"
import * as AnthropicLanguageModel from "@effect/ai-anthropic/AnthropicLanguageModel"
import * as CompatibleClient from "@effect/ai-openai-compat/OpenAiClient"
import * as CompatibleLanguageModel from "@effect/ai-openai-compat/OpenAiLanguageModel"
import * as OpenAiClient from "@effect/ai-openai/OpenAiClient"
import * as OpenAiLanguageModel from "@effect/ai-openai/OpenAiLanguageModel"
import { Effect, Layer } from "effect"

import { meteredClient } from "./runtime/Anthropic.ts"
import type { Binding } from "./runtime/Authorization.ts"
import { geminiClient } from "./runtime/Gemini.ts"
import { openAiClient } from "./runtime/OpenAI.ts"

/**
 * Pin one profile for the turn. Every SDK request still checks its live authorization.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const languageModel = Effect.fn("AI.languageModel")(function*(
  binding: Binding,
  options: { maxTokens: number; effort: "low" | "medium"; longCache?: boolean }
) {
  const { model, provider, maxTokens } = binding.selected
  const limit = Math.min(maxTokens, options.maxTokens)
  // The SDK still validates decoded tool arguments. Some models limit strict tool schemas per request.
  const config = { max_output_tokens: limit, strictJsonSchema: false }
  switch (provider) {
    case "anthropic":
      return AnthropicLanguageModel.layer({
        model,
        config: {
          max_tokens: limit,
          output_config: { effort: options.effort },
          cache_control: options.longCache ? { type: "ephemeral", ttl: "1h" } : { type: "ephemeral" },
          strictJsonSchema: false
        }
      }).pipe(
        Layer.provide(Layer.succeed(AnthropicClient.AnthropicClient, yield* meteredClient(binding))),
        Layer.orDie
      )
    case "openai":
      return OpenAiLanguageModel.layer({ model, config: { ...config, store: false } }).pipe(
        Layer.provide(Layer.succeed(OpenAiClient.OpenAiClient, yield* openAiClient(binding))),
        Layer.orDie
      )
    case "google":
      return CompatibleLanguageModel.layer({ model, config }).pipe(
        Layer.provide(Layer.succeed(CompatibleClient.OpenAiClient, yield* geminiClient(binding))),
        Layer.orDie
      )
    default:
      return undefined
  }
})
