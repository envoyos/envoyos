import * as AnthropicClient from "@effect/ai-anthropic/AnthropicClient"
import { finish, reserve } from "@envoyos/ai/budgets/Ledger"
import { AIError, reject } from "@envoyos/ai/Errors"
import { access, resolve } from "@envoyos/ai/Models"
import { Database } from "@envoyos/database/Database"
import type { Credentials } from "@envoyos/identity/Credentials"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { Effect, Exit, Stream } from "effect"
import { AiError } from "effect/ai"
import type { HttpClient } from "effect/http"

type Payload = Parameters<AnthropicClient.Service["createMessageStream"]>[0]["payload"]

const unavailable = (error: unknown) => AiError.make({
  module: "Tide",
  method: error instanceof AIError && error.reason === "Budget" ? "budget" : "dispatch",
  reason: new AiError.InvalidRequestError({ description: "The model profile or budget is unavailable." })
})

const authorize = Effect.fnUntraced(function*(profileName: string, payload: Payload, streaming: boolean) {
  const db = yield* Database
  const [identity] = yield* db.select({ id: owner.id }).from(owner).limit(1)
  if (!identity) return yield* reject("Denied")

  const principal = { owner: identity.id, apps: ["tide"], fresh: false, trace: crypto.randomUUID() }
  const input = {
    profile: profileName,
    key: crypto.randomUUID(),
    // The ledger reserves the entire context. Encoded image bytes are not text tokens.
    prompt: JSON.stringify(
      payload.messages.map(({ content }) =>
        typeof content === "string" ? content : content.filter((part) => part.type !== "image")
      )
    ),
    maxTokens: payload.max_tokens
  }

  const [profile] = yield* resolve(principal, "tide", input, streaming)
  const vision = payload.messages.some(({ content }) =>
    Array.isArray(content) && content.some((part) => part.type === "image")
  )
  if (
    profile.provider !== "anthropic" || profile.model !== payload.model || (payload.tools?.length && !profile.tools) ||
    (vision && !profile.modes.includes("vision")) ||
    (payload.output_config?.format && !profile.modes.includes("structured"))
  ) {
    return yield* reject("Denied")
  }

  const apiKey = yield* access(principal, profile)
  if (!apiKey) return yield* reject("Denied")

  const client = yield* AnthropicClient.make({ apiKey })
  const row = yield* reserve(principal, "tide", input, profile, 0, {})

  return { client, profile, row }
}, Effect.mapError(unavailable))

type Usage = {
  input_tokens?: number | null
  output_tokens?: number | null
  cache_creation_input_tokens?: number | null
  cache_read_input_tokens?: number | null
}

const counts = (usage: Usage) => {
  const cached = usage.cache_read_input_tokens ?? 0
  return {
    input: (usage.input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0) + cached,
    output: usage.output_tokens ?? 0,
    cached,
    reasoning: 0,
    tools: 0
  }
}

/**
 * Keep the SDK's structured outputs and tool streams while authorizing each attempt against the live profile.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const meteredClient = Effect.fnUntraced(function*(profileName: string) {
  const context = yield* Effect.context<Database | Credentials | HttpClient.HttpClient>()
  const base = yield* AnthropicClient.make({})

  return AnthropicClient.AnthropicClient.of({
    ...base,
    createMessage: (options) =>
      Effect.uninterruptibleMask((restore) => Effect.gen(function*() {
        const { row, profile, client } = yield* authorize(profileName, options.payload, false)
        const result = yield* Effect.exit(restore(client.createMessage(options)))
        const usage = Exit.isSuccess(result) ? counts(result.value[0].usage) : undefined

        yield* finish(row.id, profile, null, usage, usage ? undefined : "Unknown").pipe(Effect.mapError(unavailable))
        return yield* result
      })).pipe(Effect.provide(context)),
    createMessageStream: (options) =>
      Effect.uninterruptibleMask((restore) => Effect.gen(function*() {
        const { row, profile, client } = yield* authorize(profileName, options.payload, true)
        const result = yield* Effect.exit(restore(client.createMessageStream(options)))

        if (Exit.isFailure(result)) {
          yield* finish(row.id, profile, null, undefined, "Unknown").pipe(Effect.mapError(unavailable))
          return yield* result
        }

        const [response, events] = result.value
        let usage: Usage = {}
        let complete = false

        const stream = events.pipe(
          Stream.tap((event) => Effect.sync(() => {
            if (event.type === "message_start") usage = event.message.usage
            if (event.type === "message_delta") usage = { ...usage, ...event.usage }
            if (event.type === "message_stop") complete = true
          })),
          Stream.ensuring(
            Effect.suspend(() =>
              finish(row.id, profile, null, complete ? counts(usage) : undefined, complete ? undefined : "Interrupted")
            ).pipe(Effect.provide(context), Effect.orDie)
          )
        )

        return [response, stream] as [typeof response, typeof stream]
      })).pipe(Effect.provide(context))
  })
})
