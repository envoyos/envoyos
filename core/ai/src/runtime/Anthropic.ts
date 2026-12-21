/**
 * Meter Anthropic messages and streams.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as AnthropicClient from "@effect/ai-anthropic/AnthropicClient"
import type { Database } from "@envoyos/database/Database"
import type { Credentials } from "@envoyos/identity/Credentials"
import type { IntegrationsConfig } from "@envoyos/integrations/IntegrationsConfig"
import { Effect, Exit, Stream } from "effect"
import type { HttpClient } from "effect/http"

import type { AIConfig } from "../AIConfig.ts"
import { authorize, type Binding, failure, unavailable } from "./Authorization.ts"
import { normalizeUsage, type ReportedUsage } from "./Usage.ts"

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

/**
 * Keep the SDK's structured outputs and tool streams while authorizing each attempt against the live profile.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const meteredClient = Effect.fnUntraced(function*(binding: Binding) {
  const context = yield* Effect.context<
    Database | Credentials | HttpClient.HttpClient | AIConfig | IntegrationsConfig
  >()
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
        const usage = normalizeUsage(
          response.usage,
          response.content.filter((item) => item.type === "tool_use").length
        )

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
        let usage: ReportedUsage = {}
        let complete = false
        let tools = 0

        // message_start already carries the billed input, so a stream cut off before message_stop still settles at
        // the usage reported so far.
        const stream = events.pipe(
          Stream.tap((event) => Effect.sync(() => {
            if (event.type === "content_block_start" && event.content_block.type === "tool_use") tools++
            if (event.type === "message_start") usage = event.message.usage
            if (event.type === "message_delta") usage = { ...usage, ...event.usage }
            if (event.type === "message_stop") complete = true
          })),
          Stream.ensuring(
            Effect.suspend(() => settle(normalizeUsage(usage, tools), complete ? undefined : "Interrupted")).pipe(
              Effect.catchCause((cause) => Effect.logError("AI usage settlement failed", cause))
            )
          )
        )

        return [response, stream] as [typeof response, typeof stream]
      })).pipe(Effect.provide(context))
  })
})
