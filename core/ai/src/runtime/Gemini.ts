/**
 * Meter Gemini chat completion calls, including cancelled streams.
 * @stability unstable
 * @since 0.0.1
 */
import * as OpenAiClient from "@effect/ai-openai-compat/OpenAiClient"
import type { Database } from "@envoyos/database/Database"
import type { Credentials } from "@envoyos/identity/Credentials"
import type { IntegrationsConfig } from "@envoyos/integrations/IntegrationsConfig"
import { Effect, Exit, Schema, Stream } from "effect"
import type { HttpClient } from "effect/http"

import type { AIConfig } from "../AIConfig.ts"
import { endpoint } from "../providers/google/Endpoint.ts"
import { authorize, type Binding, failure, unavailable } from "./Authorization.ts"
import { counts } from "./Usage.ts"

type Usage = OpenAiClient.ChatCompletionUsage

// The SDK's streaming request omits two fields from an indexed type, leaving the rest unknown.
const request = Schema.Struct({
  model: Schema.String,
  messages: Schema.Array(Schema.Unknown),
  max_tokens: Schema.Int,
  tools: Schema.optional(Schema.Array(Schema.Struct({ type: Schema.Literal("function") }))),
  response_format: Schema.optional(Schema.Struct({ type: Schema.String }))
})

/**
 * Recheck the selected revision before every call, even on retries.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const geminiClient = Effect.fnUntraced(function*(binding: Binding) {
  const context = yield* Effect.context<
    Database | Credentials | HttpClient.HttpClient | AIConfig | IntegrationsConfig
  >()
  const apiUrl = yield* endpoint
  const base = yield* OpenAiClient.make({ apiUrl })

  const prepare = Effect.fnUntraced(
    function*(payload: Parameters<OpenAiClient.Service["createResponseStream"]>[0], streaming: boolean) {
      if (!Schema.is(request)(payload)) return yield* Effect.fail(unavailable(undefined))
      const { apiKey, settle } = yield* authorize(binding, streaming, {
        provider: "google",
        model: payload.model,
        messages: payload.messages,
        maxTokens: payload.max_tokens,
        tools: !!payload.tools?.length,
        structured: payload.response_format?.type === "json_schema"
      })
      const client = yield* OpenAiClient.make({ apiKey, apiUrl })

      return { client, settle }
    }
  )

  return OpenAiClient.OpenAiClient.of({
    ...base,
    createResponse: (options) =>
      Effect.uninterruptibleMask((restore) => Effect.gen(function*() {
        const { client, settle } = yield* prepare(options, false)
        const result = yield* Effect.exit(restore(client.createResponse(options)))

        if (Exit.isFailure(result)) {
          yield* settle(undefined, failure(result.cause))
          return yield* result
        }

        const [response] = result.value
        const tools = response.choices.reduce((total, choice) => total + (choice.message?.tool_calls?.length ?? 0), 0)

        yield* settle(response.usage ? counts(response.usage, tools) : undefined)
        return yield* result
      })).pipe(Effect.provide(context)),
    createResponseStream: (options) =>
      Effect.uninterruptibleMask((restore) => Effect.gen(function*() {
        const { client, settle } = yield* prepare(options, true)
        const result = yield* Effect.exit(restore(client.createResponseStream(options)))

        if (Exit.isFailure(result)) {
          yield* settle(undefined, failure(result.cause))
          return yield* result
        }

        const [response, events] = result.value
        const tools = new Set<string>()
        let usage: Usage | undefined | null
        const stream = events.pipe(
          Stream.tap((event) => Effect.sync(() => {
            if (typeof event === "string" || !("choices" in event)) return
            if (event.usage) usage = event.usage

            for (const choice of event.choices) {
              for (const [position, item] of (choice.delta?.tool_calls ?? []).entries()) {
                tools.add(choice.index + ":" + (item.index ?? position))
              }
            }
          })),
          Stream.ensuring(
            Effect.suspend(() =>
              settle(usage ? counts(usage, tools.size) : undefined, usage ? undefined : "Interrupted")
            ).pipe(
              Effect.catchCause((cause) => Effect.logError("AI usage settlement failed", cause))
            )
          )
        )

        return [response, stream] as [typeof response, typeof stream]
      })).pipe(Effect.provide(context))
  })
})
