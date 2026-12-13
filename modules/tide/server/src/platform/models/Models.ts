import { assigned, list, type Profile } from "@envoyos/ai/Models"
import { languageModel } from "@envoyos/ai/Runtime"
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

/**
 * Drafting effort: `medium` for Ask, `low` for one-shot drafts.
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

const OFF = "Enable Tide models and assign drafting and classification profiles."

/**
 * Tide uses drafting for Ask and drafts and classification for small jobs.
 * Retries stop once the first part reaches the client.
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
  /** Drafting streams; retried only while nothing has streamed. */
  readonly draft: <A, E, R>(
    stream: Stream.Stream<A, E, R>
  ) => Stream.Stream<A, E | AiError.AiError | ModelsOff, Exclude<R, LanguageModel.LanguageModel>>
  /** One drafting call: drift triage, the fallback refresh, and with `low` effort, reply-window drafts. */
  readonly draftOnce: <A, E, R>(
    effect: Effect.Effect<A, E, R>,
    options?: { readonly effort?: Effort }
  ) => Effect.Effect<A, E | AiError.AiError | ModelsOff, Exclude<R, LanguageModel.LanguageModel>>
  /** One classification call. */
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
  /** The models on three layers: drafting at medium and low effort, and classification. */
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

  static readonly off = Models.of({
    draftModel: "drafting",
    smallModel: "classification",
    on: false,
    draft: () => Stream.fail(new ModelsOff({ message: OFF })),
    draftOnce: () => Effect.fail(new ModelsOff({ message: OFF })),
    small: () => Effect.fail(new ModelsOff({ message: OFF }))
  })

  static readonly layerNoDeps = Layer.unwrap(Effect.gen(function*() {
    const db = yield* Database
    const context = yield* Effect.context<Database | Credentials | HttpClient.HttpClient>()
    const current = Effect.gen(function*() {
      const [identity] = yield* db.select({ id: owner.id }).from(owner).limit(1)
      if (!identity) return Models.off
      const app = "tide"
      const principal = { owner: identity.id, apps: [app], fresh: false, trace: crypto.randomUUID() }
      const profiles = yield* list(principal)
      const writing = assigned(profiles, app, "drafting")
      const sorting = assigned(profiles, app, "classification")
      if (!writing || !sorting) return Models.off

      const draft = { principal, app, role: "drafting", selected: writing }
      const small = { principal, app, role: "classification", selected: sorting }
      const primary = yield* languageModel(draft, { maxTokens: 8000, effort: "medium", longCache: true })
      const draftLow = yield* languageModel(draft, { maxTokens: 4000, effort: "low", longCache: true })
      const secondary = yield* languageModel(small, { maxTokens: 2000, effort: "low" })
      if (!primary || !draftLow || !secondary) return Models.off

      const price = ({ model, pricing, provider }: Profile) => {
        const catalog = provider === "anthropic" ? PRICES[model] : undefined
        return pricing &&
          {
            ...catalog,
            input: pricing.input,
            output: pricing.output,
            cacheRead: pricing.cached ?? catalog?.cacheRead ?? pricing.input
          }
      }
      const draftPrice = price(writing)
      const smallPrice = price(sorting)
      return {
        ...Models.make({
          draft: { id: writing.model, layer: primary },
          draftLow: { id: writing.model, layer: draftLow },
          small: { id: sorting.model, layer: secondary }
        }),
        ...(draftPrice ? { draftPrice } : {}),
        ...(smallPrice ? { smallPrice } : {})
      }
    }).pipe(Effect.provide(context), Effect.orDie)

    return Layer.succeed(
      Models,
      Models.of({
        ...Models.off,
        on: true,
        current,
        draft: (stream) => Stream.unwrap(Effect.map(current, (models) => models.draft(stream))),
        draftOnce: (effect, options) => Effect.flatMap(current, (models) => models.draftOnce(effect, options)),
        small: (effect) => Effect.flatMap(current, (models) => models.small(effect))
      })
    )
  }))

  /** `layerNoDeps` on the platform's `fetch`. */
  static readonly layer = this.layerNoDeps.pipe(Layer.provide(FetchHttpClient.layer))

  static readonly layerOff = Layer.succeed(Models, Models.off)

  static readonly layerFromEnv = Layer.unwrap(Effect.gen(function*() {
    const enabled = yield* Config.Boolean("ENVOYOS_TIDE_AI_ENABLED").pipe(Config.withDefault(false))
    return enabled ? Models.layer : Models.layerOff
  }))
}
