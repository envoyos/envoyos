import * as AnthropicClient from "@effect/ai-anthropic/AnthropicClient"
import * as AnthropicLanguageModel from "@effect/ai-anthropic/AnthropicLanguageModel"
import * as OpenAiClient from "@effect/ai-openai/OpenAiClient"
import * as OpenAiLanguageModel from "@effect/ai-openai/OpenAiLanguageModel"
import { list } from "@envoyos/ai/Models"
import { Database } from "@envoyos/database/Database"
import type { Credentials } from "@envoyos/identity/Credentials"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { ModelsOff } from "@envoyos/tide-domain/Errors"
import { type ModelPrice, PRICES } from "@envoyos/tide-domain/models/Prices"
import type * as AiError from "effect/ai/AiError"
import type * as LanguageModel from "effect/ai/LanguageModel"
import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import type { HttpClient } from "effect/http"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as Layer from "effect/Layer"
import * as Predicate from "effect/Predicate"
import * as Schedule from "effect/Schedule"
import * as Stream from "effect/Stream"

import { meteredClient } from "./Anthropic.ts"
import { openAiClient } from "./OpenAI.ts"

/**
 * How hard Sonnet thinks: `medium` for Ask, `low` for one-shot drafts.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Effort = "low" | "medium"

/**
 * A model and the layer that runs it.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Model {
  readonly id: string
  readonly layer: Layer.Layer<LanguageModel.LanguageModel>
}

// A failure worth another try: overloaded, rate limited, or the network. Invalid requests fail at once. Also a refusal
// @effect/ai-anthropic can't decode because Anthropic left `stop_details.fallback_credit_token` out of it (bluechip saw
// it once on Sonnet): the next try answers.
const retryable = (error: unknown): boolean => {
  if (!Predicate.isTagged(error, "AiError")) return false
  const { reason } = error as AiError.AiError
  return reason.isRetryable ||
    (reason._tag === "InvalidResponseError" && reason.description.includes("fallback_credit_token"))
}

// Three tries in all, about half a second then a second apart, spread so retries from many calls don't line up.
const retries = Schedule.exponential("500 millis").pipe(Schedule.jittered, Schedule.upTo({ times: 2 }))

const OFF = "Enable Tide models and configure the tide-draft and tide-small profiles."

/**
 * The server's models: Sonnet (`draft`) for Ask and drafts, Haiku (`small`) for every small job. Each call is retried
 * when it fails for a reason worth retrying, and a stream only while it has sent nothing. A port: production runs
 * Anthropic's models, tests recorded ones, and a server without a key `layerOff`, where every call fails with
 * `ModelsOff`.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
interface ActiveModels {
  readonly draftPrice?: ModelPrice
  readonly smallPrice?: ModelPrice
  readonly draftModel: string
  readonly smallModel: string
  /** `false` without a key: every call fails with `ModelsOff`. */
  readonly on: boolean
  /** Streams on Sonnet; retried only while nothing has streamed. */
  readonly draft: <A, E, R>(
    stream: Stream.Stream<A, E, R>
  ) => Stream.Stream<A, E | AiError.AiError | ModelsOff, Exclude<R, LanguageModel.LanguageModel>>
  /** One Sonnet call: drift triage, the fallback refresh, and with `low` effort, reply-window drafts. */
  readonly draftOnce: <A, E, R>(
    effect: Effect.Effect<A, E, R>,
    options?: { readonly effort?: Effort }
  ) => Effect.Effect<A, E | AiError.AiError | ModelsOff, Exclude<R, LanguageModel.LanguageModel>>
  /** One Haiku call. */
  readonly small: <A, E, R>(
    effect: Effect.Effect<A, E, R>
  ) => Effect.Effect<A, E | AiError.AiError | ModelsOff, Exclude<R, LanguageModel.LanguageModel>>
}

/**
 * Resolve provider changes at the start of each turn without switching models mid-stream.
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Models
  extends Context.Service<Models, ActiveModels & { readonly current?: Effect.Effect<ActiveModels> }>()(
    "@envoyos/tide-server/Models"
  )
{
  /** The models on three layers: Sonnet at medium and at low effort, and Haiku. */
  static readonly make = (models: {
    readonly draft: Model
    readonly draftLow: Model
    readonly small: Model
  }): Models["Service"] => {
    const once = (layer: Model["layer"]) => <A, E, R>(effect: Effect.Effect<A, E, R>) =>
      effect.pipe(
        Effect.retry(retries.pipe(Schedule.while(({ input }) => retryable(input)))),
        Effect.provide(layer)
      ) as never
    return Models.of({
      draftModel: models.draft.id,
      smallModel: models.small.id,
      on: true,
      draft: (stream) =>
        Stream.suspend(() => {
          // Once a part has reached the client, a retry would repeat it: only a stream that sent nothing is retried.
          let streamed = false
          return stream.pipe(
            Stream.tap(() => Effect.sync(() => (streamed = true))),
            Stream.retry(retries.pipe(Schedule.while(({ input }) => !streamed && retryable(input)))),
            Stream.provide(models.draft.layer)
          )
        }) as never,
      draftOnce: (effect, options) =>
        once(options?.effort === "low" ? models.draftLow.layer : models.draft.layer)(effect),
      small: once(models.small.layer)
    })
  }

  static readonly layerNoDeps = Layer.unwrap(Effect.gen(function*() {
    const draft = yield* Config.String("ENVOYOS_TIDE_MODEL_DRAFT").pipe(Config.withDefault("claude-sonnet-5-5"))
    const small = yield* Config.String("ENVOYOS_TIDE_MODEL_SMALL").pipe(Config.withDefault("claude-haiku-5-5"))
    const draftClient = yield* meteredClient("tide-draft")
    const smallClient = yield* meteredClient("tide-small")

    // Only tools marked `Tool.Strict` are strict: Anthropic limits strict tools and their nullable or union
    // parameters per request. The rest are decoded against their schemas, and a call that doesn't decode goes back to
    // the model as a failure.
    const model = (
      id: string,
      client: AnthropicClient.Service,
      config: Omit<typeof AnthropicLanguageModel.Config.Service, "model">
    ) =>
      AnthropicLanguageModel.layer({ model: id, config: { ...config, strictJsonSchema: false } }).pipe(
        Layer.provide(Layer.succeed(AnthropicClient.AnthropicClient, client)),
        Layer.orDie
      )

    const db = yield* Database
    const context = yield* Effect.context<Database | Credentials | HttpClient.HttpClient>()
    const defaults = Models.make({
      draft: {
        id: draft,
        layer: model(draft, draftClient, {
          max_tokens: 8000,
          output_config: { effort: "medium" },
          cache_control: { type: "ephemeral", ttl: "1h" }
        })
      },
      draftLow: {
        id: draft,
        layer: model(draft, draftClient, {
          max_tokens: 4000,
          output_config: { effort: "low" },
          cache_control: { type: "ephemeral", ttl: "1h" }
        })
      },
      small: {
        id: small,
        layer: model(small, smallClient, {
          max_tokens: 2000,
          output_config: { effort: "low" },
          cache_control: { type: "ephemeral" }
        })
      }
    })

    const current = Effect.gen(function*() {
      const [identity] = yield* db.select({ id: owner.id }).from(owner).limit(1)
      if (!identity) return { ...defaults, on: false }

      const profiles = yield* list({ owner: identity.id, apps: ["tide"], fresh: false, trace: crypto.randomUUID() })
      const enabled = profiles.filter((row) =>
        row.enabled && row.apps.includes("tide") && (row.provider === "anthropic" || row.provider === "openai")
      )
      const writing = enabled.find((row) => row.name === "tide-draft")
      const sorting = enabled.find((row) => row.name === "tide-small")

      if (!writing || !sorting) return { ...defaults, on: false }

      const route = Effect.fnUntraced(
        function*(profile: typeof enabled[number], client: AnthropicClient.Service, tokens: number, effort: Effort) {
          const { name, model: id, pricing: rate } = profile
          const limit = Math.min(tokens, profile.maxTokens)
          const catalog = profile.provider === "anthropic" ? PRICES[id] : undefined
          const price = rate &&
            {
              ...catalog,
              input: rate.input,
              output: rate.output,
              cacheRead: rate.cached ?? catalog?.cacheRead ?? rate.input
            }

          if (profile.provider === "openai") {
            const service = yield* openAiClient(identity.id, profile)
            const layer = OpenAiLanguageModel.layer({
              model: id,
              config: { max_output_tokens: limit, store: false, strictJsonSchema: false }
            }).pipe(
              Layer.provide(Layer.succeed(OpenAiClient.OpenAiClient, service)),
              Layer.orDie
            )
            return {
              id,
              layer,
              price
            }
          }

          return {
            id,
            layer: model(id, client, {
              max_tokens: limit,
              output_config: { effort },
              cache_control: name === "tide-small" ? { type: "ephemeral" } : { type: "ephemeral", ttl: "1h" }
            }),
            price
          }
        }
      )

      const primary = yield* route(writing, draftClient, 8000, "medium")
      const draftLow = yield* route(writing, draftClient, 4000, "low")
      const secondary = yield* route(sorting, smallClient, 2000, "low")

      return {
        ...Models.make({ draft: primary, draftLow, small: secondary }),
        ...(primary.price ? { draftPrice: primary.price } : {}),
        ...(secondary.price ? { smallPrice: secondary.price } : {})
      }
    }).pipe(Effect.provide(context), Effect.orDie)

    return Layer.succeed(Models, Models.of({ ...defaults, current }))
  }))

  /** `layerNoDeps` on the platform's `fetch`. */
  static readonly layer = this.layerNoDeps.pipe(Layer.provide(FetchHttpClient.layer))

  /** No key: `on` is false and every call fails with `ModelsOff` before running anything. */
  static readonly layerOff = Layer.succeed(
    Models,
    Models.of({
      draftModel: "claude-sonnet-5-5",
      smallModel: "claude-haiku-5-5",
      on: false,
      draft: () => Stream.fail(new ModelsOff({ message: OFF })),
      draftOnce: () => Effect.fail(new ModelsOff({ message: OFF })),
      small: () => Effect.fail(new ModelsOff({ message: OFF }))
    })
  )

  static readonly layerFromEnv = Layer.unwrap(Effect.gen(function*() {
    const enabled = yield* Config.Boolean("ENVOYOS_TIDE_AI_ENABLED").pipe(Config.withDefault(false))
    return enabled ? Models.layer : Models.layerOff
  }))
}
