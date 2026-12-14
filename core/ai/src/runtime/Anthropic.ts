/**
 * Meter Anthropic messages and streams.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as AnthropicClient from "@effect/ai-anthropic/AnthropicClient"
import type { Database } from "@envoyos/database/Database"
import type { Credentials } from "@envoyos/identity/Credentials"
import { Effect, Exit, Stream } from "effect"
import type { HttpClient } from "effect/http"

import { authorize, type Binding, failure, unavailable } from "./Authorization.ts"

type Payload = Parameters<AnthropicClient.Service["createMessageStream"]>[0]["payload"]

const prepare = Effect.fnUntraced(function*(binding: Binding, payload: Payload, streaming: boolean) {
  if (payload.tools?.some((tool) => tool.type && tool.type !== "custom")) return yield* unavailable(undefined)

  const { apiKey, settle } = yield* authorize(binding, streaming, {
    provider: "anthropic",
    model: payload.model,
    messages: payload.messages,
    maxTokens: payload.max_tokens,
    tools: !!payload.tools?.length,
    structured: !!payload.output_config?.format
  })
  const client = yield* AnthropicClient.make({ apiKey })
  return { client, settle }
})

type Usage = {
  input_tokens?: number | null
  output_tokens?: number | null
  cache_creation_input_tokens?: number | null
  cache_read_input_tokens?: number | null
}

const counts = (usage: Usage, tools: number) => {
  if (usage.input_tokens == null || usage.output_tokens == null) return undefined

  const cached = usage.cache_read_input_tokens ?? 0
  return {
    input: (usage.input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0) + cached,
    output: usage.output_tokens ?? 0,
    cacheWrite: usage.cache_creation_input_tokens ?? 0,
    cached,
    reasoning: 0,
    tools
  }
}

/**
 * Keep the SDK's structured outputs and tool streams while authorizing each attempt against the live profile.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const meteredClient = Effect.fnUntraced(function*(binding: Binding) {
  const context = yield* Effect.context<Database | Credentials | HttpClient.HttpClient>()
  const base = yield* AnthropicClient.make({})

  return AnthropicClient.AnthropicClient.of({
    ...base,
    createMessage: (options) =>
      Effect.uninterruptibleMask((restore) => Effect.gen(function*() {
        const { client, settle } = yield* prepare(binding, options.payload, false)
        const result = yield* Effect.exit(restore(client.createMessage(options)))
        if (Exit.isFailure(result)) {
          yield* settle(undefined, failure(result.cause))
          return yield* result
        }

        const [response] = result.value
        const usage = counts(response.usage, response.content.filter((item) => item.type === "tool_use").length)

        yield* settle(usage)
        return yield* result
      })).pipe(Effect.provide(context)),
    createMessageStream: (options) =>
      Effect.uninterruptibleMask((restore) => Effect.gen(function*() {
        const { client, settle } = yield* prepare(binding, options.payload, true)
        const result = yield* Effect.exit(restore(client.createMessageStream(options)))

        if (Exit.isFailure(result)) {
          yield* settle(undefined, failure(result.cause))
          return yield* result
        }

        const [response, events] = result.value
        let usage: Usage = {}
        let complete = false
        let tools = 0

        const stream = events.pipe(
          Stream.tap((event) => Effect.sync(() => {
            if (event.type === "content_block_start" && event.content_block.type === "tool_use") tools++
            if (event.type === "message_start") usage = event.message.usage
            if (event.type === "message_delta") usage = { ...usage, ...event.usage }
            if (event.type === "message_stop") complete = true
          })),
          Stream.ensuring(
            Effect.suspend(() => settle(complete ? counts(usage, tools) : undefined, "Interrupted")).pipe(Effect.orDie)
          )
        )

        return [response, stream] as [typeof response, typeof stream]
      })).pipe(Effect.provide(context))
  })
})
