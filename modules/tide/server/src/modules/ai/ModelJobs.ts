import { ModelsOff } from "@envoyos/tide-domain/Errors"
import type { UserId } from "@envoyos/tide-domain/Ids"
import { JOBS, type ModelJob, type SpendCheck } from "@envoyos/tide-domain/models/Jobs"
import { costMicros, tokenUsage } from "@envoyos/tide-domain/models/Prices"
import type * as AiError from "effect/ai/AiError"
import * as LanguageModel from "effect/ai/LanguageModel"
import type * as Prompt from "effect/ai/Prompt"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as Schema from "effect/Schema"
import { type Effort, Models } from "../../platform/models/Models.ts"
import { Spend } from "./Spend.ts"

/**
 * What a job's call came to: its answer and what it cost, or skipped because its check wasn't `Ok`.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type JobOutcome<A> =
  | { readonly _tag: "Answered"; readonly value: A; readonly costMicros: number }
  | { readonly _tag: "Skipped"; readonly check: Exclude<SpendCheck, { readonly _tag: "Ok" }> }

/**
 * One-shot model jobs, each the same way: checked against the user's caps by its tier and switch first (skipped when
 * it may not run), asked for an object of its schema on its model (Haiku, or Sonnet for the draft jobs) named after
 * the job, and its usage recorded. A refusal doesn't decode, so it fails like any model error.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class ModelJobs extends Context.Service<ModelJobs, {
  readonly generate: <S extends Schema.Encoder<Record<string, any>, unknown>>(
    userId: UserId,
    job: ModelJob,
    options: { readonly schema: S; readonly prompt: Prompt.RawInput; readonly effort?: Effort }
  ) => Effect.Effect<JobOutcome<S["Type"]>, AiError.AiError | ModelsOff, S["DecodingServices"]>
}>()("@envoyos/tide-server/ModelJobs") {
  static readonly layer = Layer.effect(
    ModelJobs,
    Effect.gen(function*() {
      const routing = yield* Models
      const spend = yield* Spend

      const generate = <S extends Schema.Encoder<Record<string, any>, unknown>>(
        userId: UserId,
        job: ModelJob,
        options: { readonly schema: S; readonly prompt: Prompt.RawInput; readonly effort?: Effort }
      ): Effect.Effect<JobOutcome<S["Type"]>, AiError.AiError | ModelsOff, S["DecodingServices"]> =>
        Effect.gen(function*() {
          const models = routing.current ? yield* routing.current : routing
          if (!models.on) return yield* new ModelsOff({ message: "Tide models are disabled." })
          const check = yield* spend.check(userId, job)
          if (check._tag !== "Ok") return { _tag: "Skipped", check } as const

          const info = JOBS[job]
          const request = LanguageModel.generateObject({
            objectName: job,
            schema: options.schema,
            prompt: options.prompt
          })
          const response = info.role === "small"
            ? yield* models.small(request)
            : yield* models.draftOnce(request, options.effort === undefined ? {} : { effort: options.effort })
          const model = info.role === "small" ? models.smallModel : models.draftModel
          const usage = tokenUsage(response.usage)
          const price = info.role === "small" ? models.smallPrice : models.draftPrice
          yield* spend.record(userId, job, model, usage, price)
          return {
            _tag: "Answered",
            value: response.value,
            costMicros: costMicros(model, usage, info.cacheTtl, price)
          } as const
        }).pipe(Effect.withSpan("ModelJobs.generate", { attributes: { "tide.model.job": job } }))

      return ModelJobs.of({ generate })
    })
  )
}
