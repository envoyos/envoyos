import {
  type Angle,
  ANGLES_EVENT,
  AnglesEvent,
  MEMORY_EVENT,
  MemoryProposalEvent
} from "@envoyos/tide-domain/ask/Angles"
import { askSystemPrompt } from "@envoyos/tide-domain/ask/AskPrompt"
import {
  type Conversation,
  MAX_MESSAGE_LENGTH,
  MAX_ROUNDS,
  type Message,
  type MessagePart
} from "@envoyos/tide-domain/ask/Conversation"
import { NotFound } from "@envoyos/tide-domain/Errors"
import type { ConversationId, UserId, XUserId } from "@envoyos/tide-domain/Ids"
import { MemoryEntry } from "@envoyos/tide-domain/memory/Memory"
import { AnglesShow } from "@envoyos/tide-domain/tools/AskTools"
import { ToolCaller } from "@envoyos/tide-domain/tools/Caller"
import * as AgUi from "effect/ai/AgUi"
import type * as AgUiSchema from "effect/ai/AgUiSchema"
import * as AiError from "effect/ai/AiError"
import { defaultIdGenerator, IdGenerator } from "effect/ai/IdGenerator"
import * as LanguageModel from "effect/ai/LanguageModel"
import * as Prompt from "effect/ai/Prompt"
import type * as Response from "effect/ai/Response"
import type * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as HttpApiError from "effect/http-api/HttpApiError"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Queue from "effect/Queue"
import * as Ref from "effect/Ref"
import * as Schema from "effect/Schema"
import * as Stream from "effect/Stream"
import { typeid } from "typeid-js"
import { Models } from "../../platform/models/Models.ts"
import { Spend } from "../ai/Spend.ts"
import { MemoryContext } from "../memory/MemoryContext.ts"
import { AskNotes } from "./AskNotes.ts"
import { AskSubjects } from "./AskSubjects.ts"
import { ANGLES_TOOL, AskToolkit, AskToolkitLive, MEMORY_TOOL } from "./AskTools.ts"
import { Conversations } from "./Conversations.ts"
import { Titles } from "./Titles.ts"
import { promptOf, storedParts, usageOf } from "./Transcript.ts"

/**
 * What Ask says when it answers without the model, or stops short.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const SAY = {
  day: "tide's models used today's budget. They come back at midnight UTC.",
  month: "tide's models used this month's budget. They come back on the first of the month, UTC.",
  off: "tide's models are off. Turn them on in Settings, AI.",
  notSetUp: "Ask isn't set up on this server yet.",
  rounds: "That took more steps than I'm allowed in one go. Tell me what to do next.",
  budget: "This request exceeds the AI budget. Check usage and pending reservations in the console.",
  failed: "I can't answer right now. Try again in a moment.",
  refused: "I can't help with that one.",
  stopped: "Stopped."
} as const

// The tools whose results carry text from X: once one answered, the turn's later calls follow untrusted text.
const READS_X = new Set([
  "tide_posts_get",
  "tide_posts_since",
  "tide_people_get",
  "tide_people_search",
  "tide_people_waiting",
  "tide_mentions_since",
  "tide_trends_list",
  "results"
])

const decodeAngles = Schema.decodeUnknownOption(AnglesShow.parametersSchema)
const encodeAngles = Schema.encodeSync(Schema.toCodecJson(AnglesEvent))
const encodeMemory = Schema.encodeSync(Schema.toCodecJson(MemoryProposalEvent))

type Stopped = "cancelled" | "disconnected"

interface Run {
  readonly userId: UserId
  readonly stopped: Deferred.Deferred<Stopped>
}

/**
 * Ask tide's runs: one turn of a conversation, streamed as AG-UI events. The history comes from tide's records (never
 * from the client); the turn checks the caps and the subject first (answering in words, with no model call, when the
 * budget is spent, the models are off or the post was never captured), then runs up to 8 Sonnet rounds with Ask's
 * tools, stores each round as it ends, shows `angles_show` calls as angle cards, and ends with the conversation's
 * title (first turn) and what it noted from the owner's words ("Save this?").
 *
 * A turn runs apart from the response streaming it: a client that goes away stops the turn, and the round as far as
 * it got is stored as `interrupted`. One turn runs per user and surface at a time.
 *
 * @stability experimental
 * @category services
 * @since 0.0.1
 */
export class Ask extends Context.Service<Ask, {
  /** Starts a turn; `BadRequest` before anything is stored when it can't run, `NotFound` for another's conversation. */
  readonly run: (
    userId: UserId,
    input: AgUiSchema.RunAgentInput
  ) => Effect.Effect<Stream.Stream<AgUiSchema.Event>, HttpApiError.BadRequest | NotFound>
  /** Stops one of the user's runs: the round going on is stored as far as it got. */
  readonly cancel: (userId: UserId, runId: string) => Effect.Effect<void, NotFound>
}>()("@envoyos/tide-server/Ask") {
  static readonly layer = Layer.effect(
    Ask,
    Effect.gen(function*() {
      const conversations = yield* Conversations
      const spend = yield* Spend
      const routing = yield* Models
      const context = yield* MemoryContext
      const subjects = yield* AskSubjects
      const titles = yield* Titles
      const notes = yield* AskNotes
      const toolkit = yield* AskToolkit
      const scope = yield* Effect.scope
      const runs = new Map<string, Run>()
      // One turn per user and surface. In process: one `api` runner serves today; a split deployment needs a shared
      // lock here.
      const busy = new Set<string>()

      const run = Effect.fn("Ask.run")(function*(userId: UserId, input: AgUiSchema.RunAgentInput) {
        const conversation = yield* conversations.get(userId, input.threadId as ConversationId)
        const last = input.messages.at(-1)
        const text = last?.role !== "user" ? "" : (typeof last.content === "string" ?
          last.content :
          last.content.flatMap((part) => part.type === "text" ? [part.text] : []).join("\n")).trim()
        if (text.length === 0 || text.length > MAX_MESSAGE_LENGTH) return yield* new HttpApiError.BadRequest({})
        const lock = `${userId}:${conversation.surface}`
        if (busy.has(lock) || runs.has(input.runId)) return yield* new HttpApiError.BadRequest({})
        busy.add(lock)
        const release = Effect.sync(() => busy.delete(lock))

        const thread = yield* conversations.thread(userId, conversation.id).pipe(Effect.onError(() => release))
        const first = !thread.messages.some((message) => message.role === "user")
        const messageId = typeid("message").toString() as Message["id"]
        const stopped = yield* Deferred.make<Stopped>()
        runs.set(input.runId, { userId, stopped })
        const done = Effect.sync(() => runs.delete(input.runId)).pipe(Effect.andThen(release))

        const events = yield* Queue.unbounded<AgUiSchema.Event, Cause.Done>()
        yield* turn({ userId, conversation, thread, first, messageId, text, stopped, input }).pipe(
          Stream.runIntoQueue(events),
          Effect.ensuring(done),
          Effect.forkIn(scope)
        )
        return Stream.fromQueue(events).pipe(Stream.ensuring(Deferred.succeed(stopped, "disconnected")))
      })

      const turn = (context_: {
        readonly userId: UserId
        readonly conversation: Conversation
        readonly thread: { readonly messages: ReadonlyArray<Message> }
        readonly first: boolean
        readonly messageId: Message["id"]
        readonly text: string
        readonly stopped: Deferred.Deferred<Stopped>
        readonly input: AgUiSchema.RunAgentInput
      }): Stream.Stream<AgUiSchema.Event> => {
        const { userId, conversation, thread, first, messageId, text, stopped, input } = context_
        const finished = (outcome: AgUiSchema.RunFinishedOutcome = { type: "success" }): AgUiSchema.Event => ({
          type: "RUN_FINISHED",
          threadId: input.threadId,
          runId: input.runId,
          outcome
        })
        const textEvents = (words: string): ReadonlyArray<AgUiSchema.Event> => {
          const id = `said_${typeid("message").toString()}`
          return [
            { type: "TEXT_MESSAGE_START", messageId: id, role: "assistant" },
            { type: "TEXT_MESSAGE_CONTENT", messageId: id, delta: words },
            { type: "TEXT_MESSAGE_END", messageId: id }
          ]
        }
        // An answer in words with no model call: the owner's message and the answer, stored.
        const say = (words: string, parts: ReadonlyArray<MessagePart> = []) =>
          Stream.unwrap(Effect.gen(function*() {
            yield* conversations.append(userId, conversation.id, {
              id: messageId,
              role: "user",
              parts: [...parts, { type: "text", text }]
            })
            yield* conversations.append(userId, conversation.id, {
              role: "assistant",
              parts: [{ type: "text", text: words }]
            })
            return Stream.fromIterable([...textEvents(words), finished()])
          }))

        return Stream.unwrap(Effect.gen(function*() {
          const models = routing.current ? yield* routing.current : routing
          if (!models.on) return say(SAY.notSetUp)
          const check = yield* spend.check(userId, "ask")
          if (check._tag === "Off") return say(SAY.off)
          if (check._tag !== "Ok") return say(check.until === "nextMonth" ? SAY.month : SAY.day)

          // The subject, read once on the first turn and kept with its message; later turns find it in the history.
          const subject = first && conversation.subject !== null ?
            yield* subjects.read(userId, conversation.subject) :
            { _tag: "None" as const }
          if (subject._tag === "Answer") return say(subject.words)
          const author: XUserId | null = subject._tag === "Read" ?
            subject.author :
            yield* subjects.authorOf(userId, conversation.subject)
          const fromX = subject._tag === "Read" ||
            thread.messages.some((message) => message.parts.some((part) => part.type === "xPost"))
          const userMessage = yield* conversations.append(userId, conversation.id, {
            id: messageId,
            role: "user",
            parts: [...(subject._tag === "Read" ? [{ type: "xPost" as const, text: subject.text }] : []), {
              type: "text",
              text
            }],
            untrusted: subject._tag === "Read"
          })

          const document = yield* context.context(userId, {
            ...(conversation.accountId === null ? {} : { account: conversation.accountId }),
            people: author === null ? [] : [author]
          }).pipe(Effect.map((made) => made.text), Effect.orElseSucceed(() => ""))
          const prompt = Prompt.concat(
            // The instructions are the same for everyone, so the cache keeps them (with the tools) for an hour.
            Prompt.make([
              {
                role: "system",
                content: askSystemPrompt,
                options: { anthropic: { cacheControl: { type: "ephemeral", ttl: "1h" } } }
              },
              ...(document === "" ? [] : [{ role: "system" as const, content: document }])
            ]),
            promptOf([...thread.messages, userMessage])
          )

          const untrusted = yield* Ref.make(fromX)
          const caller = ToolCaller.of({
            userId,
            origin: { kind: "ask", conversationId: conversation.id, model: models.draftModel },
            untrustedBefore: () => Ref.get(untrusted)
          })
          return round({ models, step: 1, prompt, caller, untrusted, author })
        })).pipe(Stream.withSpan("Ask.turn", { attributes: { "conversation.id": conversation.id } }))

        // What the turn learned (and, on the first, the conversation's name), then the run's end.
        function ending(author: XUserId | null): Stream.Stream<AgUiSchema.Event> {
          return Stream.unwrap(Effect.gen(function*() {
            const [learned] = yield* Effect.all([
              notes.note(userId, {
                conversationId: conversation.id,
                messageId,
                text,
                account: conversation.accountId,
                author
              }),
              first ? titles.name(userId, conversation.id, text) : Effect.void
            ], { concurrency: 2 })
            if (learned.length > 0) {
              yield* conversations.append(userId, conversation.id, {
                role: "assistant",
                parts: learned.map((entry) => ({ type: "memoryProposal" as const, entry }))
              })
            }
            return Stream.fromIterable([
              ...learned.map((entry): AgUiSchema.Event => ({
                type: "CUSTOM",
                name: MEMORY_EVENT,
                value: encodeMemory({ entry })
              })),
              finished()
            ])
          }))
        }

        function round(state: {
          readonly models: Models["Service"]
          readonly step: number
          readonly prompt: Prompt.Prompt
          readonly caller: ToolCaller["Service"]
          readonly untrusted: Ref.Ref<boolean>
          readonly author: XUserId | null
        }): Stream.Stream<AgUiSchema.Event> {
          return Stream.unwrap(Effect.sync(() => {
            const { models } = state
            const parts: Array<Response.AnyPart> = []
            const angles = new Map<string, ReadonlyArray<Angle>>()
            let failure: unknown = undefined

            const streamed = models.draft(LanguageModel.streamText({ prompt: state.prompt, toolkit })).pipe(
              Stream.provideService(ToolCaller, state.caller),
              Stream.tap((part) =>
                Effect.gen(function*() {
                  parts.push(part)
                  if (part.type === "tool-call" && part.name === ANGLES_TOOL) {
                    const decoded = decodeAngles(part.params)
                    if (Option.isSome(decoded)) {
                      angles.set(
                        part.id,
                        decoded.value.angles.map((angle, index) => ({ id: `${part.id}:${index}`, ...angle }))
                      )
                    }
                  }
                  if (part.type === "tool-result" && READS_X.has(part.name)) yield* Ref.set(state.untrusted, true)
                })
              ),
              Stream.interruptWhen(Deferred.await(stopped)),
              Stream.catch((error) => {
                failure = error
                return Stream.empty
              }),
              AgUi.fromStreamParts,
              Stream.provideService(IdGenerator, defaultIdGenerator),
              Stream.map((event): ReadonlyArray<AgUiSchema.Event> => {
                if (event.type === "STEP_STARTED" || event.type === "STEP_FINISHED") {
                  return [{ ...event, stepName: `round-${state.step}` }]
                }
                if (event.type !== "TOOL_CALL_RESULT") return [event]
                const shown = angles.get(event.toolCallId)
                return shown === undefined ? [event] : [event, {
                  type: "CUSTOM",
                  name: ANGLES_EVENT,
                  value: encodeAngles({ toolCallId: event.toolCallId, angles: shown })
                }]
              }),
              Stream.flattenIterable
            )

            return streamed.pipe(Stream.concat(Stream.unwrap(Effect.gen(function*() {
              const stop = (yield* Deferred.isDone(stopped)) ? yield* Deferred.await(stopped) : null
              const usage = usageOf(parts, state.prompt)
              if (parts.some((part) => part.type === "response-metadata")) {
                yield* spend.record(userId, "ask", models.draftModel, usage, models.draftPrice)
              }
              const end = parts.find((part) => part.type === "finish")
              const refused = end?.type === "finish" && end.reason === "content-filter"
              const overBudget = AiError.isAiError(failure) && failure.module === "Intelligence" &&
                failure.method === "budget"
              const said = overBudget ? SAY.budget : failure !== undefined
                ? SAY.failed
                : refused
                ? SAY.refused
                : stop === "cancelled"
                ? SAY.stopped
                : null
              const memories = parts.flatMap((part) =>
                part.type === "tool-result" && part.name === MEMORY_TOOL && !part.isFailure &&
                  part.result instanceof MemoryEntry ?
                  [part.result] :
                  []
              )
              const stored: Array<MessagePart> = [
                ...storedParts(parts),
                ...[...angles].map(([toolCallId, shown]) => ({ type: "angles" as const, toolCallId, angles: shown })),
                ...memories.map((entry) => ({ type: "memoryProposal" as const, entry })),
                ...(said === null ? [] : [{ type: "error" as const, message: said }])
              ]
              if (stored.length > 0) {
                yield* conversations.append(userId, conversation.id, {
                  role: "assistant",
                  parts: stored,
                  model: models.draftModel,
                  usage,
                  untrusted: yield* Ref.get(state.untrusted),
                  interrupted: stop !== null || failure !== undefined
                })
              }
              const proposals = memories.map((entry): AgUiSchema.Event => ({
                type: "CUSTOM",
                name: MEMORY_EVENT,
                value: encodeMemory({ entry })
              }))

              if (failure !== undefined) {
                yield* Effect.logWarning("Ask's model failed", failure)
                return Stream.fromIterable<AgUiSchema.Event>([
                  ...proposals,
                  {
                    type: "RUN_ERROR",
                    message: overBudget ? SAY.budget : SAY.failed,
                    code: overBudget ? "budget" : "model"
                  }
                ])
              }
              if (stop !== null) return Stream.fromIterable([...proposals, finished({ type: "cancelled" })])
              if (refused) return Stream.fromIterable([...proposals, ...textEvents(SAY.refused), finished()])

              const usedTools = parts.some((part) => part.type === "tool-result")
              const goesOn = end?.type === "finish" && end.reason === "tool-calls" && usedTools
              const next = !goesOn ?
                ending(state.author) :
                state.step >= MAX_ROUNDS ?
                Stream.unwrap(Effect.gen(function*() {
                  yield* conversations.append(userId, conversation.id, {
                    role: "assistant",
                    parts: [{ type: "error", message: SAY.rounds }]
                  })
                  return Stream.fromIterable([...textEvents(SAY.rounds), finished()])
                })) :
                round({
                  ...state,
                  step: state.step + 1,
                  prompt: Prompt.concat(state.prompt, Prompt.fromResponseParts(parts))
                })
              return Stream.fromIterable(proposals).pipe(Stream.concat(next))
            }))))
          }))
        }
      }

      const cancel = Effect.fn("Ask.cancel")(function*(userId: UserId, runId: string) {
        const active = runs.get(runId)
        if (active === undefined || active.userId !== userId) return yield* new NotFound({ resource: "run", id: runId })
        yield* Deferred.succeed(active.stopped, "cancelled")
      })

      return Ask.of({ run, cancel })
    })
  ).pipe(Layer.provide(AskToolkitLive))
}
