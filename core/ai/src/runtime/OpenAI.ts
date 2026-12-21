/**
 * Meter Responses API calls, including cancelled streams.
 * @stability unstable
 * @since 0.0.1
 */
import * as OpenAiClient from "@effect/ai-openai/OpenAiClient"
import * as OpenAiSchema from "@effect/ai-openai/OpenAiSchema"
import type { Database } from "@envoyos/database/Database"
import type { Credentials } from "@envoyos/identity/Credentials"
import type { IntegrationsConfig } from "@envoyos/integrations/IntegrationsConfig"
import { Effect, Exit, Schema, Stream } from "effect"
import type { HttpClient } from "effect/http"

import type { AIConfig } from "../AIConfig.ts"
import { authorize, type Binding, failure, unavailable } from "./Authorization.ts"
import { counts } from "./Usage.ts"

type Usage = OpenAiSchema.ResponseUsage

const completed = Schema.Struct({
  response: Schema.Struct({
    usage: OpenAiSchema.ResponseUsage,
    output: Schema.Array(Schema.Struct({ type: Schema.String }))
  })
})

function proposals(output: ReadonlyArray<{ readonly type: string }>) {
  return output.filter((item) => item.type === "function_call").length
}

/**
 * Recheck the selected revision before every call, even on retries.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const openAiClient = Effect.fnUntraced(function*(binding: Binding) {
  const context = yield* Effect.context<
    Database | Credentials | HttpClient.HttpClient | AIConfig | IntegrationsConfig
  >()
  const base = yield* OpenAiClient.make({})

  const prepare = Effect.fnUntraced(
    function*(payload: Parameters<OpenAiClient.Service["createResponseStream"]>[0], streaming: boolean) {
      // Hosted tools execute outside our approval and pricing policy.
      if (payload.tools?.some((tool) => tool.type !== "function")) return yield* unavailable(undefined)

      const { apiKey, settle } = yield* authorize(binding, streaming, {
        provider: "openai",
        model: payload.model,
        messages: payload.input,
        maxTokens: payload.max_output_tokens,
        tools: !!payload.tools?.length,
        structured: payload.text?.format?.type === "json_schema"
      })
      const client = yield* OpenAiClient.make({ apiKey })

      return { client, settle }
    }
  )

  return OpenAiClient.OpenAiClient.of({
    ...base,
    createResponse: (options) =>
      Effect.uninterruptibleMask((restore) => Effect.gen(function*() {
        const { client, settle } = yield* prepare(options, false)
        const result = yield* Effect.exit(restore(client.createResponse({ ...options, store: false })))

        if (Exit.isFailure(result)) {
          yield* settle(undefined, failure(result.cause))
          return yield* result
        }

        const [response] = result.value

        yield* settle(response.usage ? counts(response.usage, proposals(response.output)) : undefined)
        return yield* result
      })).pipe(Effect.provide(context)),
    createResponseStream: (options) =>
      Effect.uninterruptibleMask((restore) => Effect.gen(function*() {
        const { client, settle } = yield* prepare(options, true)
        const result = yield* Effect.exit(restore(client.createResponseStream({ ...options, store: false })))

        if (Exit.isFailure(result)) {
          yield* settle(undefined, failure(result.cause))
          return yield* result
        }

        const [response, events] = result.value
        let usage: Usage | undefined
        let tools = 0
        const stream = events.pipe(
          Stream.tap((event) => Effect.sync(() => {
            if (
              (event.type === "response.completed" || event.type === "response.incomplete") &&
              Schema.is(completed)(event)
            ) {
              usage = event.response.usage
              tools = proposals(event.response.output)
            }
          })),
          Stream.ensuring(
            Effect.suspend(() => settle(usage ? counts(usage, tools) : undefined, usage ? undefined : "Interrupted"))
              .pipe(
                Effect.catchCause((cause) => Effect.logError("AI usage settlement failed", cause))
              )
          )
        )

        return [response, stream] as const
      })).pipe(Effect.provide(context))
  })
})
