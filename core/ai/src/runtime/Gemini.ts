/**
 * Meter Gemini chat completion calls, including cancelled streams.
 * @stability unstable
 * @since 0.0.1
 */
import * as OpenAiClient from "@effect/ai-openai-compat/OpenAiClient"
import type { Database } from "@envoyos/database/Database"
import type { Credentials } from "@envoyos/identity/Credentials"
import { Effect, Exit, Schema, Stream } from "effect"
import type { HttpClient } from "effect/http"

import { finish } from "../budgets/Ledger.ts"
import { endpoint } from "../providers/google/Endpoint.ts"
import { authorize, type Binding, unavailable } from "./Authorization.ts"
import { counts } from "./Usage.ts"

type Usage = OpenAiClient.ChatCompletionUsage

// The SDK's streaming request omits two fields from an indexed type, leaving the rest unknown.
const request = Schema.Struct({
  model: Schema.String,
  messages: Schema.Array(Schema.Unknown),
  max_tokens: Schema.Int,
  tools: Schema.optional(Schema.Array(Schema.Unknown)),
  response_format: Schema.optional(Schema.Struct({ type: Schema.String }))
})

/**
 * Recheck the selected revision before every call, even on retries.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const geminiClient = Effect.fnUntraced(function*(binding: Binding) {
  const context = yield* Effect.context<Database | Credentials | HttpClient.HttpClient>()
  const apiUrl = yield* endpoint
  const base = yield* OpenAiClient.make({ apiUrl })

  const prepare = Effect.fnUntraced(
    function*(payload: Parameters<OpenAiClient.Service["createResponseStream"]>[0], streaming: boolean) {
      if (!Schema.is(request)(payload)) return yield* Effect.fail(unavailable(undefined))
      const { apiKey, row, profile } = yield* authorize(binding, streaming, {
        provider: "google",
        model: payload.model,
        messages: payload.messages,
        maxTokens: payload.max_tokens,
        tools: !!payload.tools?.length,
        structured: payload.response_format?.type === "json_schema"
      })
      const client = yield* OpenAiClient.make({ apiKey, apiUrl })
      return {
        client,
        settle: (usage: Usage | undefined | null) =>
          finish(
            row.id,
            profile,
            null,
            usage ? counts(usage) : undefined,
            usage ? undefined : "Unknown"
          ).pipe(Effect.provide(context), Effect.mapError(unavailable))
      }
    }
  )

  return OpenAiClient.OpenAiClient.of({
    ...base,
    createResponse: (options) =>
      Effect.uninterruptibleMask((restore) => Effect.gen(function*() {
        const { client, settle } = yield* prepare(options, false)
        const result = yield* Effect.exit(restore(client.createResponse(options)))

        yield* settle(Exit.isSuccess(result) ? result.value[0].usage : undefined)
        return yield* result
      })).pipe(Effect.provide(context)),
    createResponseStream: (options) =>
      Effect.uninterruptibleMask((restore) => Effect.gen(function*() {
        const { client, settle } = yield* prepare(options, true)
        const result = yield* Effect.exit(restore(client.createResponseStream(options)))

        if (Exit.isFailure(result)) {
          yield* settle(undefined)
          return yield* result
        }

        const [response, events] = result.value
        let usage: Usage | undefined | null
        const stream = events.pipe(
          Stream.tap((event) => Effect.sync(() => {
            if (typeof event !== "string" && "usage" in event && event.usage) usage = event.usage
          })),
          Stream.ensuring(Effect.suspend(() => settle(usage)).pipe(Effect.orDie))
        )

        return [response, stream] as [typeof response, typeof stream]
      })).pipe(Effect.provide(context))
  })
})
