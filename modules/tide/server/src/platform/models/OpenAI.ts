/**
 * Meter Tide's Responses API calls, including cancelled streams.
 * @stability unstable
 * @since 0.0.1
 */
import * as OpenAiClient from "@effect/ai-openai/OpenAiClient"
import * as OpenAiSchema from "@effect/ai-openai/OpenAiSchema"
import { finish, reserve } from "@envoyos/ai/budgets/Ledger"
import { reject } from "@envoyos/ai/Errors"
import { access, type Profile, resolve } from "@envoyos/ai/Models"
import type { Database } from "@envoyos/database/Database"
import type { Credentials } from "@envoyos/identity/Credentials"
import { Effect, Exit, Schema, Stream } from "effect"
import { AiError } from "effect/ai"
import type { HttpClient } from "effect/http"

type Usage = OpenAiSchema.ResponseUsage

const details = Schema.Struct({
  cached_tokens: Schema.optionalKey(Schema.Number),
  reasoning_tokens: Schema.optionalKey(Schema.Number)
})

const completed = Schema.Struct({ response: Schema.Struct({ usage: OpenAiSchema.ResponseUsage }) })

const unavailable = () => AiError.make({
  module: "Tide",
  method: "dispatch",
  reason: new AiError.InvalidRequestError({ description: "The model profile or budget is unavailable." })
})

/**
 * Recheck the selected revision before every call, even on retries.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const openAiClient = Effect.fnUntraced(function*(owner: string, selected: Profile) {
  const context = yield* Effect.context<Database | Credentials | HttpClient.HttpClient>()
  const base = yield* OpenAiClient.make({})

  const authorize = Effect.fnUntraced(
    function*(payload: Parameters<OpenAiClient.Service["createResponseStream"]>[0], streaming: boolean) {
      const principal = { owner, apps: ["tide"], fresh: false, trace: crypto.randomUUID() }
      const input = {
        profile: selected.name,
        revision: selected.revision,
        key: crypto.randomUUID(),
        prompt: JSON.stringify(payload.input),
        maxTokens: payload.max_output_tokens ?? selected.maxTokens
      }

      const [profile] = yield* resolve(principal, "tide", input, streaming)
      if (
        profile.provider !== "openai" || profile.model !== payload.model || !profile.tools ||
        !profile.modes.includes("structured") || !profile.modes.includes("vision")
      ) return yield* reject("Denied")

      const apiKey = yield* access(principal, profile)
      if (!apiKey) return yield* reject("Denied")

      const client = yield* OpenAiClient.make({ apiKey })
      const row = yield* reserve(principal, "tide", input, profile, 0, {})

      return {
        client,
        settle: (usage: Usage | undefined | null) =>
          finish(
            row.id,
            profile,
            null,
            usage ?
              {
                input: usage.input_tokens,
                output: usage.output_tokens,
                cached: Schema.is(details)(usage.input_tokens_details)
                  ? usage.input_tokens_details.cached_tokens ?? 0
                  : 0,
                reasoning: Schema.is(details)(usage.output_tokens_details)
                  ? usage.output_tokens_details.reasoning_tokens ?? 0
                  : 0,
                tools: 0
              } :
              undefined,
            usage ? undefined : "Unknown"
          ).pipe(Effect.provide(context), Effect.mapError(unavailable))
      }
    },
    Effect.mapError(unavailable)
  )

  return OpenAiClient.OpenAiClient.of({
    ...base,
    createResponse: (options) =>
      Effect.uninterruptibleMask((restore) => Effect.gen(function*() {
        const { client, settle } = yield* authorize(options, false)
        const result = yield* Effect.exit(restore(client.createResponse({ ...options, store: false })))

        yield* settle(Exit.isSuccess(result) ? result.value[0].usage : undefined)
        return yield* result
      })).pipe(Effect.provide(context)),
    createResponseStream: (options) =>
      Effect.uninterruptibleMask((restore) => Effect.gen(function*() {
        const { client, settle } = yield* authorize(options, true)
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
