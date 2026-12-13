import { ANGLES_EVENT, AnglesEvent } from "@envoyos/tide-domain/ask/Angles"
import { MAX_MESSAGE_LENGTH, type Subject } from "@envoyos/tide-domain/ask/Conversation"
import type { AccountId, ConversationId, UserId } from "@envoyos/tide-domain/Ids"
import { angleMessage, STILL_ANSWERING } from "@envoyos/tide-domain/telegram/Messages"
import { eq } from "drizzle-orm"
import type * as AgUiSchema from "effect/ai/AgUiSchema"
import * as Chat from "effect/chat/Chat"
import * as ChatAdapter from "effect/chat/ChatAdapter"
import * as ChatMarkdown from "effect/chat/ChatMarkdown"
import type * as ChatThread from "effect/chat/ChatThread"
import type * as ChatUi from "effect/chat/ChatUi"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Result from "effect/Result"
import * as Schema from "effect/Schema"
import * as Stream from "effect/Stream"
import { randomUUID } from "node:crypto"
import { Database } from "../../platform/db/Database.ts"
import { Ask } from "../ask/Ask.ts"
import { Conversations } from "../ask/Conversations.ts"
import { telegramThreads } from "./tables.ts"
import { TelegramActions } from "./TelegramActions.ts"
import { TelegramLinks } from "./TelegramLinks.ts"

interface Turn {
  readonly thread: ChatThread.ChatThread
  readonly userId: UserId
  readonly text: string
  readonly account?: AccountId
  readonly subject?: Subject
  readonly conversationId?: ConversationId
}

/**
 * The chat as Ask conversations: each message the owner sends is a turn of the chat's conversation (a new one after
 * `/ask`, or when a link or photo gives it a subject), its answer streamed into one message as it arrives, then each
 * angle as a message of its own with Use, Keep and Another. Nothing here acts on X: Use keeps the angle and answers a
 * link that opens X with its text.
 *
 * @stability experimental
 * @category services
 * @since 0.0.1
 */
export class AskChat extends Context.Service<AskChat, {
  /**
   * One turn: in the chat's conversation, or a new one about `subject`. Answers in the chat; a second message while
   * one runs gets "Still answering".
   */
  readonly turn: (input: Turn) => Effect.Effect<void>
  /** The next message starts a new conversation. */
  readonly startOver: (userId: UserId) => Effect.Effect<void>
}>()("@envoyos/tide-server/AskChat") {
  static readonly layer = Layer.effect(
    AskChat,
    Effect.gen(function*() {
      const db = yield* Database
      const ask = yield* Ask
      const conversations = yield* Conversations
      const actions = yield* TelegramActions
      const chat = yield* Chat.Chat
      const registry = yield* ChatAdapter.Registry
      const owner = (userId: UserId) => userId as `user_${string}`

      const links = yield* TelegramLinks
      const remember = Effect.fnUntraced(function*(userId: UserId, conversationId: ConversationId | null) {
        const link = yield* links.ofUser(userId)
        if (!link) return
        const values = { link: link.id, conversationId: conversationId as `conversation_${string}` | null }
        yield* db.insert(telegramThreads).values({ userId: owner(userId), ...values }).onConflictDoUpdate({
          target: telegramThreads.userId,
          set: values
        }).pipe(Effect.orDie)
      })

      const startOver = Effect.fn("AskChat.startOver")(function*(userId: UserId) {
        yield* remember(userId, null)
      })

      const conversationOf = Effect.fnUntraced(function*({ userId, subject, account, conversationId }: Turn) {
        if (conversationId !== undefined) return yield* conversations.get(userId, conversationId)
        if (subject === undefined) {
          const [link] = yield* db.select({ conversationId: telegramThreads.conversationId }).from(telegramThreads)
            .where(eq(telegramThreads.userId, owner(userId))).pipe(Effect.orDie)
          if (link?.conversationId != null) {
            return yield* conversations.get(userId, link.conversationId as ConversationId)
          }
        }
        return yield* conversations.start(userId, { surface: "telegram", subject, account })
      })

      const turn = Effect.fn("AskChat.turn")(function*(input: Turn) {
        const say = (markdown: string) =>
          chat.post(input.thread, { markdown }).pipe(
            Effect.catch((error) => Effect.logWarning("A Telegram reply couldn't be sent", error))
          )
        if (input.text.trim().length === 0 || input.text.trim().length > MAX_MESSAGE_LENGTH) {
          yield* say(`Send a question of up to ${MAX_MESSAGE_LENGTH} characters.`)
          return
        }
        const found = yield* conversationOf(input).pipe(Effect.option)
        if (Option.isNone(found)) {
          yield* say("That conversation or account is gone. Send /ask to start again.")
          return
        }
        const { id: conversationId, subject } = found.value
        const run = yield* ask.run(input.userId, {
          threadId: conversationId,
          runId: randomUUID(),
          messages: [{ id: randomUUID(), role: "user", content: input.text }],
          tools: [],
          context: []
        }).pipe(Effect.option)
        if (Option.isNone(run)) {
          yield* say(STILL_ANSWERING)
          return
        }

        yield* remember(input.userId, conversationId)
        const angles: Array<typeof AnglesEvent.Type["angles"][number]> = []
        const failed: Array<string> = []
        const deltas = run.value.pipe(
          Stream.tap((event: AgUiSchema.Event) =>
            Effect.sync(() => {
              if (event.type === "CUSTOM" && event.name === ANGLES_EVENT) {
                const shown = Schema.decodeUnknownOption(Schema.toCodecJson(AnglesEvent))(event.value)
                if (Option.isSome(shown)) angles.push(...shown.value.angles)
              }
              if (event.type === "RUN_ERROR") failed.push(event.message)
            })
          ),
          Stream.filterMap((event) =>
            event.type === "TEXT_MESSAGE_CONTENT" ? Result.succeed(event.delta) : Result.fail(event)
          )
        )
        yield* ChatMarkdown.stream(input.thread, deltas).pipe(
          Effect.provideService(Chat.Chat, chat),
          Effect.provideService(ChatAdapter.Registry, registry),
          Effect.catch((error) => Effect.logWarning("An answer couldn't be sent to Telegram", error))
        )
        for (const message of failed) yield* say(message)

        for (const angle of angles) {
          const buttons: Array<ChatUi.Action> = [
            yield* actions.button(input.userId, { _tag: "angleUse", conversationId, angleId: angle.id }, "Use", {
              style: "primary"
            })
          ]
          const needsTarget = angle.kind === "reply" || angle.kind === "quote"
          if (!needsTarget || subject?._tag === "Post" || subject?._tag === "Link") {
            buttons.push(
              yield* actions.button(input.userId, { _tag: "angleKeep", conversationId, angleId: angle.id }, "Keep")
            )
          }
          buttons.push(yield* actions.button(input.userId, { _tag: "angleAnother", conversationId }, "Another"))
          yield* chat.post(input.thread, { markdown: angleMessage(angle), actions: buttons }).pipe(
            Effect.catch((error) => Effect.logWarning("An angle couldn't be sent to Telegram", error))
          )
        }
      })

      return AskChat.of({ turn, startOver })
    })
  )
}
