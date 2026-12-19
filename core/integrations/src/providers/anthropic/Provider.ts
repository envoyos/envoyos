/**
 * Model discovery and scoped, non-streaming Claude messages.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Effect, Redacted, Schema } from "effect"

import { type Credential, empty, identifier, type Operation, operation, ProviderError } from "../Contract.ts"
import { send } from "../Transport.ts"

/**
 * Claude developer keys are restricted to the Anthropic API.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const origin = "https://api.anthropic.com"

/**
 * The subject is a hash of the key, so a reconnect with a new key rotates it on the same connection.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const identity = "credential"

/**
 * Each binding selects one available Claude model.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const kinds = ["model"] as const

const model = Schema.Struct({ id: identifier, display_name: Schema.NonEmptyString })

const page = Schema.Struct({ data: Schema.Array(model), has_more: Schema.Boolean })

const models = Effect.fnUntraced(function*(credential: Credential, limit: number, after_id?: string) {
  const response = yield* send("anthropic", credential, origin, { path: "/v1/models", query: { limit, after_id } })

  return yield* Schema.decodeUnknownEffect(page)(response).pipe(
    Effect.mapError(() => new ProviderError({ reason: "Rejected" }))
  )
})

/**
 * Validate a developer key without requiring an organization admin key or generating text.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const identify = Effect.fn("Anthropic.identify")(function*(credential: Credential) {
  yield* models(credential, 1)

  const subject = sha256Base64Url(Redacted.value(credential.token))

  return { subject, label: "Anthropic " + subject.slice(0, 8) }
})

/**
 * Return a page of models the connected key can use.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const discover = Effect.fn("Anthropic.discover")(
  function*(credential: Credential, kind: string, cursor?: string) {
    if (kind !== "model" || cursor !== undefined && !Schema.is(identifier)(cursor)) {
      return yield* new ProviderError({ reason: "Invalid" })
    }

    const result = yield* models(credential, 100, cursor)
    const next = result.has_more ? result.data.at(-1)?.id : null

    if (next === undefined || next === cursor) return yield* new ProviderError({ reason: "Rejected" })

    const targets = result.data.map(({ id, display_name }) => ({ id, kind, label: display_name }))

    return { targets, next }
  }
)

const text = Schema.NonEmptyString.check(Schema.isMaxLength(100000))

const conversation = {
  system: Schema.optionalKey(text),
  messages: Schema.Array(Schema.Struct({
    role: Schema.Literals(["user", "assistant"]),
    content: text
  })).check(Schema.isBetweenLength(1, 100))
}

const base = { provider: "anthropic", target: "model", host: origin, scopes: ["developer"] } as const

/**
 * Only message creation incurs inference charges and requires approval.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const operations: ReadonlyArray<Operation> = [
  operation({
    ...base,
    name: "anthropic.models.get",
    description: "Read the bound model's capabilities and limits.",
    risk: "read",
    input: empty,
    output: model,
    request: (target) => ({ path: "/v1/models/" + encodeURIComponent(target) })
  }),

  operation({
    ...base,
    name: "anthropic.messages.countTokens",
    description: "Submit a text conversation to Anthropic for an input token estimate.",
    risk: "read",
    input: Schema.Struct(conversation),
    output: Schema.Struct({ input_tokens: Schema.Int }),
    request: (target, input) => ({
      method: "POST",
      path: "/v1/messages/count_tokens",
      body: { ...input, model: target }
    })
  }),

  operation({
    ...base,
    name: "anthropic.messages.create",
    description: "Generate a paid Claude reply with an explicit output token limit.",
    risk: "write",
    // A reply of thousands of tokens takes minutes. Timing out would leave a billed call unknown.
    timeout: "10 minutes",
    input: Schema.Struct({
      ...conversation,
      maxTokens: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 8192 }))
    }),
    output: Schema.Struct({
      id: identifier,
      content: Schema.Array(Schema.JsonObject),
      usage: Schema.Struct({ input_tokens: Schema.Int, output_tokens: Schema.Int })
    }),
    request: (target, { maxTokens, ...input }) => ({
      method: "POST",
      path: "/v1/messages",
      body: { ...input, model: target, max_tokens: maxTokens }
    })
  })
]

/**
 * Rejects malformed model identifiers before request construction.
 *
 * @stability unstable
 * @category guards
 * @since 0.0.1
 */
export const validTarget = Schema.is(identifier)
