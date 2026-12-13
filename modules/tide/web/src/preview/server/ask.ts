// The mock API's Ask tide: conversations from the world, a canned turn streamed over AG-UI a few events at a time
// (or the budget's or the off switch's words, or a failure, as the panel sets), angles kept as suggestions on Home,
// screenshots through the made-up storage, and local checks for specific draft wording.
import { TideApi } from "@envoyos/tide-domain/Api"
import { type DraftNote, KeptAngle } from "@envoyos/tide-domain/api/AskApi"
import { MediaUpload } from "@envoyos/tide-domain/api/SuggestionsApi"
import { draftOfAngle } from "@envoyos/tide-domain/ask/Angles"
import { Conversation, ConversationThread, Message } from "@envoyos/tide-domain/ask/Conversation"
import { Conflict, InvalidRequest, ModelsOff, NotFound, OverBudget } from "@envoyos/tide-domain/Errors"
import type { AccountId, ConversationId, MediaId } from "@envoyos/tide-domain/Ids"
import { openInX } from "@envoyos/tide-domain/notifications/Messages"
import { textOf as draftText } from "@envoyos/tide-domain/suggestions/Draft"
import { isOpen } from "@envoyos/tide-domain/suggestions/Lifecycle"
import type * as AgUiSchema from "effect/ai/AgUiSchema"
import * as AgUiServer from "effect/ai/AgUiServer"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as HttpApiError from "effect/http-api/HttpApiError"
import * as Stream from "effect/Stream"
import {
  addProposal,
  CANNED_WORDS,
  cannedTurn,
  failedTurn,
  newConversation,
  wordsTurn,
  yourMessage
} from "../world/asks.ts"
import { previewId } from "../world/ids.ts"
import { keepAngle } from "../world/keepAngle.ts"
import { nextNumber } from "../world/sequence.ts"
import { pageOf } from "./lookups.ts"
import { Preview } from "./Preview.ts"
import { UPLOAD_PREFIX } from "./suggestions.ts"

/** How long each event waits: tools a beat, words quickly, as a model streams. */
const pause = (event: AgUiSchema.Event) =>
  event.type === "TOOL_CALL_START" ? "400 millis" : event.type === "TEXT_MESSAGE_CONTENT" ? "45 millis" : "60 millis"

const SCREENSHOT_BYTES = 10 * 1024 * 1024

const textOf = (input: AgUiSchema.RunAgentInput): string => {
  const last = input.messages.findLast((message) => message.role === "user")
  if (last === undefined || last.role !== "user") return ""
  return typeof last.content === "string" ?
    last.content :
    last.content.flatMap((part) => part.type === "text" ? [part.text] : []).join("\n")
}

export const AskGroupLive = HttpApiBuilder.group(
  TideApi,
  "ask",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview
    // The conversations with a turn streaming, and the runs Stop cut off.
    const running = new Map<string, string>()
    const cancelled = new Set<string>()

    const find = (id: ConversationId) => {
      const record = preview.world.asks.find((each) => each.conversation.id === id)
      return record === undefined ? Effect.fail(new NotFound({ resource: "conversation", id })) : Effect.succeed(record)
    }

    const touch = (record: (typeof preview.world.asks)[number], title: string | null) => {
      record.conversation = new Conversation({
        ...record.conversation,
        title: record.conversation.title ?? title,
        updatedAt: DateTime.makeUnsafe(Date.now())
      })
      preview.world.asks = [record, ...preview.world.asks.filter((each) => each !== record)]
    }

    return handlers.handleAll({
      conversations: ({ query }) =>
        Effect.sync(() =>
          pageOf(
            preview.world.asks.map((record) => record.conversation).filter((item) =>
              (!query.source || (item.surface === "extension") === (query.source === "extension")) &&
              (!query.account || item.accountId === query.account) &&
              (!query.post || item.subject?._tag === "Post" && item.subject.postId === query.post)
            ),
            query
          )
        ),
      start: ({ payload }) =>
        Effect.sync(() => {
          const record = newConversation(preview.world, {
            account: payload.account ?? null,
            subject: payload.subject ?? null,
            intent: payload.intent ?? null
          }, Date.now())
          preview.update((world) => world.asks.unshift(record))
          return record.conversation
        }),
      thread: ({ params }) =>
        Effect.map(
          find(params.id),
          (record) => new ConversationThread({ conversation: record.conversation, messages: record.messages })
        ),
      delete: ({ params }) =>
        Effect.flatMap(find(params.id), (record) =>
          Effect.sync(() =>
            preview.update((world) => {
              world.asks = world.asks.filter((each) => each !== record)
            })
          )),
      run: ({ payload }) =>
        Effect.gen(function*() {
          const record = yield* find(payload.threadId as ConversationId)
          if (running.has(record.conversation.id)) return yield* new HttpApiError.BadRequest()
          const { settings, world } = preview
          const at = Date.now()
          const text = textOf(payload)
          const runId = payload.runId
          const id = record.conversation.id
          record.messages.push(yourMessage(world, text, at))
          touch(record, text.slice(0, 48) || "Screenshot")
          const turn = settings.modelsOff ?
            wordsTurn(world, id, runId, CANNED_WORDS.off, at) :
            settings.outOfBudget ?
            wordsTurn(world, id, runId, CANNED_WORDS.overBudget, at) :
            settings.askFails ?
            failedTurn(world, id, runId, at) :
            cannedTurn(world, record, runId, at)
          running.set(id, runId)

          let ended = false
          const events = Stream.fromIterable(turn.events).pipe(
            Stream.mapEffect((event) =>
              Effect.as(
                Effect.sleep(pause(event)),
                cancelled.has(runId) ?
                  {
                    type: "RUN_FINISHED",
                    threadId: id,
                    runId,
                    outcome: { type: "cancelled" }
                  } satisfies AgUiSchema.Event :
                  event
              )
            ),
            Stream.tap((event) =>
              Effect.sync(() => {
                if (event.type === "RUN_FINISHED" || event.type === "RUN_ERROR") ended = true
                if (event.type === "CUSTOM" && turn.proposal !== null && event.name === "tide.memoryProposal") {
                  addProposal(world, turn.proposal)
                }
              })
            ),
            Stream.takeUntil((event) => event.type === "RUN_FINISHED" || event.type === "RUN_ERROR"),
            // As the server stores a turn: whole when it ended, its first round marked interrupted when cut off.
            Stream.ensuring(Effect.sync(() => {
              running.delete(id)
              const cut = cancelled.delete(runId) || !ended
              const stored = cut
                ? turn.messages.slice(0, 1).map((each) => new Message({ ...each, interrupted: true }))
                : turn.messages
              record.messages.push(...stored)
              touch(record, null)
            }))
          )
          return yield* AgUiServer.handler(() => events)({ payload })
        }),
      cancel: ({ params }) =>
        Effect.gen(function*() {
          if (![...running.values()].includes(params.id)) {
            return yield* new NotFound({ resource: "run", id: params.id })
          }
          cancelled.add(params.id)
        }),
      keepAngle: ({ params, payload }) =>
        Effect.gen(function*() {
          const record = yield* find(params.id)
          const angle = record.messages
            .flatMap((message) => message.parts)
            .flatMap((part) => part.type === "angles" ? part.angles : [])
            .find((each) => each.id === params.angleId)
          if (angle === undefined) return yield* new NotFound({ resource: "angle", id: params.angleId })
          const account = payload.account ?? record.conversation.accountId ?? preview.world.accounts[0]?.account.id
          if (account === undefined) return yield* new InvalidRequest({ field: "account", problem: "missing" })
          const { subject } = record.conversation
          const answers = angle.kind === "reply" || angle.kind === "quote"
          const targetPostId = answers && subject?._tag === "Post" ? subject.postId : null
          // As the server: an answer to a post tide never captured (pasted text, a screenshot) can't be kept.
          if (answers && (subject?._tag === "Text" || subject?._tag === "Screenshot")) {
            return yield* new InvalidRequest({ field: "subject", problem: "notAllowed" })
          }
          const open = preview.world.suggestions.find(({ suggestion }) =>
            angle.kind === "reply" && targetPostId !== null && suggestion.targetPostId === targetPostId &&
            suggestion.accountId === account && isOpen(suggestion.status)
          )
          if (open !== undefined) {
            return yield* new Conflict({ reason: "openTarget", existingId: open.suggestion.id })
          }
          preview.act(keepAngle(JSON.stringify({
            account: account as AccountId,
            conversationId: record.conversation.id,
            draft: draftOfAngle(angle),
            edited: payload.edited ?? null,
            why: angle.why,
            targetPostId,
            repurposes: record.conversation.intent === "repurpose" && subject?._tag === "Post" ? subject.postId : null
          })))
          const kept = preview.world.suggestions[0]!.suggestion
          const draft = kept.yourDraft ?? kept.draft
          return new KeptAngle({
            suggestion: kept,
            intentUrl: payload.open ? openInX({ kind: kept.kind, draft, targetPostId: kept.targetPostId }) : null
          })
        }),
      uploadScreenshot: ({ payload }) =>
        Effect.gen(function*() {
          if (payload.bytes > SCREENSHOT_BYTES) {
            return yield* new InvalidRequest({ field: "bytes", problem: "outOfRange" })
          }
          const mediaId = previewId("media", nextNumber(preview.world)) as MediaId
          return new MediaUpload({
            mediaId,
            url: `${UPLOAD_PREFIX}${mediaId}`,
            expiresAt: DateTime.makeUnsafe(Date.now() + 15 * 60_000)
          })
        }),
      confirmScreenshot: ({ params }) =>
        preview.world.media.has(params.mediaId) ?
          Effect.void :
          Effect.fail(new InvalidRequest({ field: "mediaId", problem: "invalid" })),
      check: ({ payload }) =>
        Effect.gen(function*() {
          if (!preview.world.accounts.some((each) => each.account.id === payload.account)) {
            return yield* new NotFound({ resource: "account", id: payload.account })
          }
          if (preview.settings.modelsOff) return yield* new ModelsOff({ message: CANNED_WORDS.off })
          if (preview.settings.outOfBudget) return yield* new OverBudget({ until: "tomorrow" })
          const text = draftText(payload.draft).trim()
          const notes: Array<DraftNote> = []
          const opening = /^(?:i think|maybe|in my opinion|i feel like)\b/i.exec(text)
          if (opening) {
            notes.push({
              issue: "The opening softens your point.",
              line: null,
              suggestion: `Try starting without “${opening[0]}”.`
            })
          }
          if (/\bleverage\b/i.test(text) && !/trading|stock|spot|margin/i.test(text)) {
            notes.push({
              issue: "“Leverage” can mean several things.",
              line: null,
              suggestion: "If you mean “use”, say that directly."
            })
          }
          return notes
        })
    })
  })
)
