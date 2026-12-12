// The server's models in tests: recorded answers replayed by the owner's message (Ask) or by a job and its subject
// (every one-shot job), so the loop runs exactly and free, and no test reaches Anthropic.
import type { ModelJob } from "@envoyos/tide-domain/models/Jobs"
import * as AiError from "effect/ai/AiError"
import * as LanguageModel from "effect/ai/LanguageModel"
import type * as Prompt from "effect/ai/Prompt"
import type * as Response from "effect/ai/Response"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Stream from "effect/Stream"
import { Models } from "../../src/platform/models/Models.ts"

/**
 * One thing the model does in a round: write text (`partial`: a block it is still writing), call a tool, or go quiet
 * as a model still answering (`hang`, a round's last step: nothing more streams until the run stops it, `cutOff`).
 */
export type Step =
  | { readonly text: string; readonly partial?: boolean }
  | { readonly call: string; readonly params: object }
  | { readonly hang: true }

/** Ask's recorded answer to one owner message. */
export interface Reply {
  /** The owner's message, word for word. */
  readonly to: string
  /** Each model round's steps, in order: a round after tool calls reads their results. */
  readonly rounds: ReadonlyArray<ReadonlyArray<Step>>
  /** The model fails with an error not worth retrying. */
  readonly fails?: boolean
  /** The model fails after sending its first round's parts (an overload mid-answer, worth retrying before any). */
  readonly failsAfterParts?: boolean
  /** Rate limited this many times before it answers. */
  readonly rateLimited?: number
  /** The model refuses: its first round ends as a refusal. */
  readonly refuses?: boolean
  /** Tokens each round reports (1,000 in and 100 out when absent). */
  readonly usage?: { readonly input: number; readonly output: number; readonly cacheRead?: number }
  /** `askTitle`'s answer (the message's first 30 characters when absent). */
  readonly title?: string
  /** `askNotes`' answer, as the job's schema encodes it (none when absent). */
  readonly notes?: ReadonlyArray<unknown>
}

/** A one-shot job's recorded answer, by job and the subject its prompt names (`<subject id="…">`). */
export interface JobAnswer {
  readonly job: ModelJob
  readonly subject: string
  /** The answer, as the job's schema encodes it. */
  readonly value: unknown
  /** The model refuses instead. */
  readonly refuse?: boolean
  /** Rate limited this many times before it answers. */
  readonly rateLimited?: number
  /** The request is invalid: it fails at once, not worth retrying. */
  readonly invalid?: boolean
  /** Tokens the call reports (300 in and 30 out when absent). */
  readonly usage?: { readonly input: number; readonly output: number }
}

/** The model ids the recorded models report: Anthropic's, so spend is priced as in production. */
export const DRAFT_MODEL = "claude-sonnet-5-5"
export const SMALL_MODEL = "claude-haiku-5-5"

const textOf = (message: Prompt.Message): string =>
  typeof message.content === "string" ?
    message.content :
    (message.content as ReadonlyArray<{ readonly type: string; readonly text?: string }>)
      .flatMap((part) => part.type === "text" && part.text !== undefined ? [part.text] : []).join("\n")

const failure = (method: string, reason: AiError.AiErrorReason) =>
  AiError.make({ module: "RecordedModel", method, reason })

export class RecordedModel extends Context.Service<RecordedModel, {
  /** Adds Ask's replies. */
  readonly record: (...replies: ReadonlyArray<Reply>) => Effect.Effect<void>
  /** Adds one-shot jobs' answers. */
  readonly answer: (...answers: ReadonlyArray<JobAnswer>) => Effect.Effect<void>
  /** The prompts Ask's model was sent for an owner message, one per round. */
  readonly prompts: (to: string) => Effect.Effect<ReadonlyArray<Prompt.Prompt>>
  /** The prompts a job was sent about a subject. */
  readonly jobPrompts: (job: ModelJob, subject: string) => Effect.Effect<ReadonlyArray<Prompt.Prompt>>
  /** Waits until the run answering `to` stopped the model in a `hang` step. */
  readonly cutOff: (to: string) => Effect.Effect<void>
}>()("@envoyos/tide-server/test/RecordedModel") {
  /** The recordings and the `Models` that replay them. */
  static readonly layer = Layer.unwrap(Effect.sync(() => {
    const replies = new Map<string, Reply>()
    const answers = new Map<string, JobAnswer>()
    const sent = new Map<string, Array<Prompt.Prompt>>()
    const limited = new Map<string, number>()
    const hangs = new Map<string, Deferred.Deferred<void>>()
    const hangOf = (to: string) => {
      const known = hangs.get(to)
      if (known !== undefined) return known
      const made = Deferred.makeUnsafe<void>()
      hangs.set(to, made)
      return made
    }
    const keep = (key: string, prompt: Prompt.Prompt) => sent.set(key, [...(sent.get(key) ?? []), prompt])
    // Whether the call under `key` is still rate limited, counting this one.
    const stillLimited = (key: string, times: number | undefined) => {
      const so = limited.get(key) ?? 0
      if (so >= (times ?? 0)) return false
      limited.set(key, so + 1)
      return true
    }
    let ids = 0
    const nextId = (prefix: string) => `${prefix}_${++ids}`

    const finish = (reason: Response.FinishReason, input: number, output: number, cacheRead = 0) => ({
      type: "finish" as const,
      reason,
      usage: {
        inputTokens: { uncached: input, total: input + cacheRead, cacheRead, cacheWrite: 0 },
        outputTokens: { total: output }
      }
    })

    const encode = (steps: ReadonlyArray<Step>, modelId: string, reply: Reply) => {
      const parts: Array<Response.StreamPartEncoded> = [{ type: "response-metadata", id: nextId("msg"), modelId }]
      let calls = 0
      for (const step of steps) {
        if ("hang" in step) return parts
        if ("text" in step) {
          const id = nextId("text")
          parts.push({ type: "text-start", id }, { type: "text-delta", id, delta: step.text })
          if (step.partial !== true) parts.push({ type: "text-end", id })
        } else {
          calls++
          parts.push({ type: "tool-call", id: nextId("toolu"), name: step.call, params: step.params })
        }
      }
      parts.push(finish(
        reply.refuses === true ? "content-filter" : calls > 0 ? "tool-calls" : "stop",
        reply.usage?.input ?? 1000,
        reply.usage?.output ?? 100,
        reply.usage?.cacheRead
      ))
      return parts
    }

    // One-shot jobs name themselves (`objectName`) and their subject; Ask's titles and notes quote the message.
    const generate = (options: LanguageModel.ProviderOptions) =>
      Effect.suspend(() => {
        if (options.responseFormat.type !== "json") {
          return Effect.fail(failure("generateText", new AiError.UnknownError({ description: "Only objects" })))
        }
        const job = options.responseFormat.objectName as ModelJob
        const prompt = options.prompt.content.map(textOf).join("\n")
        const answered = (value: unknown, usage = { input: 300, output: 30 }) =>
          Effect.succeed(
            [{ type: "text", text: JSON.stringify(value) }, finish("stop", usage.input, usage.output)] satisfies Array<
              Response.PartEncoded
            >
          )

        if (job === "askTitle" || job === "askNotes") {
          const quoted = /<owner_message>\n([\s\S]*)\n<\/owner_message>/.exec(prompt)?.[1] ?? ""
          keep(`${job}:${quoted}`, options.prompt)
          const reply = replies.get(quoted)
          return answered(
            job === "askTitle" ?
              { title: reply?.title ?? quoted.slice(0, 30) } :
              { candidates: reply?.notes ?? [] }
          )
        }

        const subject = /<subject id="([^"]+)">/.exec(prompt)?.[1] ?? ""
        const key = `${job}:${subject}`
        keep(key, options.prompt)
        const recorded = answers.get(key)
        if (recorded === undefined) return Effect.die(`No answer recorded for ${job} about "${subject}"`)
        if (recorded.invalid === true) {
          return Effect.fail(failure("generateText", new AiError.InvalidRequestError({ description: "Recorded" })))
        }
        if (stillLimited(key, recorded.rateLimited)) {
          return Effect.fail(failure("generateText", new AiError.RateLimitError({})))
        }
        if (recorded.refuse === true) {
          return Effect.succeed([finish("content-filter", 300, 0)] satisfies Array<Response.PartEncoded>)
        }
        return answered(recorded.value, recorded.usage)
      })

    const stream = (modelId: string) => (options: LanguageModel.ProviderOptions) =>
      Stream.unwrap(Effect.sync(() => {
        const last = options.prompt.content.findLastIndex((message) => message.role === "user")
        const user = last === -1 ? "" : textOf(options.prompt.content[last]!)
        const round = options.prompt.content.slice(last + 1).filter((message) => message.role === "assistant").length
        const reply = replies.get(user)
        if (reply === undefined) return Stream.die(`No recording answers "${user}"`)
        if (reply.fails === true) {
          return Stream.fail(failure("streamText", new AiError.InvalidRequestError({ description: "Recorded" })))
        }
        if (stillLimited(user, reply.rateLimited)) {
          return Stream.fail(failure("streamText", new AiError.RateLimitError({})))
        }
        keep(user, options.prompt)
        const steps = reply.rounds[round]
        if (steps === undefined) return Stream.die(`No round ${round + 1} for "${user}"`)
        const parts = Stream.fromIterable(encode(steps, modelId, reply))
        if (reply.failsAfterParts === true) {
          return Stream.take(parts, 2).pipe(
            Stream.concat(Stream.fail(failure("streamText", new AiError.RateLimitError({}))))
          )
        }
        if (!steps.some((step) => "hang" in step)) return parts
        return parts.pipe(Stream.concat(Stream.never), Stream.ensuring(Deferred.succeed(hangOf(user), undefined)))
      }))

    const model = (modelId: string) =>
      Layer.effect(
        LanguageModel.LanguageModel,
        LanguageModel.make({ generateText: generate, streamText: stream(modelId) })
      )

    const models = Layer.succeed(
      Models,
      Models.make({
        draft: { id: DRAFT_MODEL, layer: model(DRAFT_MODEL) },
        draftLow: { id: DRAFT_MODEL, layer: model(DRAFT_MODEL) },
        small: { id: SMALL_MODEL, layer: model(SMALL_MODEL) }
      })
    )

    return Layer.merge(
      Layer.succeed(RecordedModel, {
        record: (...recorded) => Effect.sync(() => recorded.forEach((reply) => replies.set(reply.to, reply))),
        answer: (...recorded) =>
          Effect.sync(() => recorded.forEach((each) => answers.set(`${each.job}:${each.subject}`, each))),
        prompts: (to) => Effect.sync(() => sent.get(to) ?? []),
        jobPrompts: (job, subject) => Effect.sync(() => sent.get(`${job}:${subject}`) ?? []),
        cutOff: (to) => Effect.suspend(() => Deferred.await(hangOf(to)))
      }),
      models
    )
  }))
}
