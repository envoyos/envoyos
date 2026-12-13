/**
 * Meter Responses API calls, including cancelled streams.
 * @stability unstable
 * @since 0.0.1
 */
import * as OpenAiClient from "@effect/ai-openai/OpenAiClient"
import * as OpenAiSchema from "@effect/ai-openai/OpenAiSchema"
import type { Database } from "@envoyos/database/Database"
import type { Credentials } from "@envoyos/identity/Credentials"
import { Effect, Exit, Schema, Stream } from "effect"
import type { HttpClient } from "effect/http"

import { finish } from "../budgets/Ledger.ts"
import { authorize, type Binding, unavailable } from "./Authorization.ts"
import { counts } from "./Usage.ts"

type Usage = OpenAiSchema.ResponseUsage

const completed = Schema.Struct({ response: Schema.Struct({ usage: OpenAiSchema.ResponseUsage }) })

/**
 * Recheck the selected revision before every call, even on retries.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const openAiClient = Effect.fnUntraced(function*(binding: Binding) {
  const context = yield* Effect.context<Database | Credentials | HttpClient.HttpClient>()
  const base = yield* OpenAiClient.make({})

  const prepare = Effect.fnUntraced(
    function*(payload: Parameters<OpenAiClient.Service["createResponseStream"]>[0], streaming: boolean) {
      const { apiKey, row, profile } = yield* authorize(binding, streaming, {
        provider: "openai",
        model: payload.model,
        messages: payload.input,
        maxTokens: payload.max_output_tokens,
        tools: !!payload.tools?.length,
        structured: payload.text?.format?.type === "json_schema"
      })
      const client = yield* OpenAiClient.make({ apiKey })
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
        const result = yield* Effect.exit(restore(client.createResponse({ ...options, store: false })))

        yield* settle(Exit.isSuccess(result) ? result.value[0].usage : undefined)
        return yield* result
      })).pipe(Effect.provide(context)),
    createResponseStream: (options) =>
      Effect.uninterruptibleMask((restore) => Effect.gen(function*() {
        const { client, settle } = yield* prepare(options, true)
        const result = yield* Effect.exit(restore(client.createResponseStream({ ...options, store: false })))

        if (Exit.isFailure(result)) {
          yield* settle(undefined)
          return yield* result
        }

        const [response, events] = result.value
        let usage: Usage | undefined | null
        const stream = events.pipe(
          Stream.tap((event) => Effect.sync(() => {
            if (
              (event.type === "response.completed" || event.type === "response.incomplete") &&
              Schema.is(completed)(event)
            ) usage = event.response.usage
          })),
          Stream.ensuring(Effect.suspend(() => settle(usage)).pipe(Effect.orDie))
        )

        return [response, stream] as const
      })).pipe(Effect.provide(context))
  })
})
