import type { SuggestionId, UserId } from "@envoyos/tide-domain/Ids"
import { escapeMarkdown, reminderOutcome, SKIP_REASONS } from "@envoyos/tide-domain/notifications/Messages"
import { isOpen, type SkipReason } from "@envoyos/tide-domain/suggestions/Lifecycle"
import type { TelegramAction } from "@envoyos/tide-domain/telegram/Actions"
import { PRESSED } from "@envoyos/tide-domain/telegram/Messages"
import * as Chat from "effect/chat/Chat"
import * as ChatInteraction from "effect/chat/ChatInteraction"
import * as ChatUi from "effect/chat/ChatUi"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Accounts } from "../accounts/Accounts.ts"
import { AskAngles } from "../ask/AskAngles.ts"
import { Conversations } from "../ask/Conversations.ts"
import { Memory } from "../memory/Memory.ts"
import { Reminders } from "../reminders/Reminders.ts"
import { Posting } from "../suggestions/Posting.ts"
import { Suggestions } from "../suggestions/Suggestions.ts"
import { AskChat } from "./AskChat.ts"
import { BotReplies } from "./BotReplies.ts"
import { TelegramActions } from "./TelegramActions.ts"
import { TelegramLinks } from "./TelegramLinks.ts"

const OWNER = { kind: "owner" } as const
const TELEGRAM_SKIPS: ReadonlyArray<SkipReason> = ["notMyVoice", "wrongTopic", "tooLate", "notNow", "other"]

/**
 * Each press resolves its opaque action for the linked Telegram user before running a move.
 *
 * @stability experimental
 * @category services
 * @since 0.0.1
 */
export class BotButtons extends Context.Service<BotButtons, {
  readonly press: (click: ChatInteraction.Click<string>) => Effect.Effect<ChatInteraction.Ack>
}>()("@envoyos/tide-server/BotButtons") {
  static readonly layer = Layer.effect(
    BotButtons,
    Effect.gen(function*() {
      const links = yield* TelegramLinks
      const actions = yield* TelegramActions
      const reminders = yield* Reminders
      const suggestions = yield* Suggestions
      const memory = yield* Memory
      const posting = yield* Posting
      const ask = yield* AskChat
      const angles = yield* AskAngles
      const accounts = yield* Accounts
      const conversations = yield* Conversations
      const replies = yield* BotReplies
      const chat = yield* Chat.Chat
      const scope = yield* Effect.scope

      const edit = (
        click: ChatInteraction.Click<string>,
        markdown: string,
        buttons: ReadonlyArray<ChatUi.Action> = []
      ) =>
        chat.edit(click.thread, click.messageId, { markdown, actions: buttons }).pipe(
          Effect.catch((error) => Effect.logWarning("A Telegram message couldn't be changed", error))
        )

      const skip = Effect.fnUntraced(
        function*(click: ChatInteraction.Click<string>, userId: UserId, suggestionId: SuggestionId) {
          const chips = yield* Effect.forEach(
            TELEGRAM_SKIPS,
            (reason) => actions.button(userId, { _tag: "skipBecause", suggestionId, reason }, SKIP_REASONS[reason])
          )
          yield* edit(click, PRESSED.skipWhy, chips)
        }
      )

      const perform = Effect.fnUntraced(
        function*(click: ChatInteraction.Click<string>, userId: UserId, action: TelegramAction) {
          const { thread } = click
          // Telegram's callback deadline is shorter than an Ask turn. The bot's layer owns the stream.
          const turn = (input: Omit<Parameters<typeof ask.turn>[0], "thread" | "userId">) =>
            ask.turn({ userId, thread, ...input }).pipe(
              Effect.forkIn(scope),
              Effect.asVoid
            )
          switch (action._tag) {
            case "briefAsk":
              yield* ask.startOver(userId)
              return yield* turn({ text: "What should I focus on today?" })
            case "briefReply":
              return yield* turn({
                account: action.accountId,
                subject: { _tag: "Post", postId: action.postId },
                text: "Help me reply"
              })
            case "windowAnother": {
              const { suggestion } = yield* suggestions.get(userId, action.suggestionId)
              if (!isOpen(suggestion.status) || suggestion.targetPostId === null) {
                return yield* edit(click, PRESSED.gone)
              }
              return yield* turn({
                account: suggestion.accountId,
                subject: { _tag: "Post", postId: suggestion.targetPostId },
                text: "Give me another angle for this reply."
              })
            }
            case "windowKeep":
              yield* suggestions.keep(userId, OWNER, action.suggestionId)
              return yield* edit(click, PRESSED.kept)
            case "windowSkip":
              return yield* skip(click, userId, action.suggestionId)
            case "skipBecause":
              yield* suggestions.skip(userId, OWNER, action.suggestionId, [action.reason], undefined)
              return yield* edit(click, PRESSED.skipped)
            case "reminderSkip": {
              const id = yield* reminders.suggestionOf(userId, action.reminderId)
              if (id === null) {
                return yield* edit(click, reminderOutcome({ _tag: "Gone" }))
              }
              return yield* skip(click, userId, id)
            }
            case "reminderPosted":
            case "reminderLater":
            case "reminderTomorrow": {
              const id = action.reminderId
              const rendered = yield* reminders.render(userId, id)
              if (rendered === null) return yield* edit(click, reminderOutcome({ _tag: "Gone" }))
              const outcome = Effect.fnUntraced(function*() {
                if (action._tag === "reminderPosted") {
                  return (yield* reminders.posted(userId, id))
                    ? reminderOutcome({ _tag: "Posted" })
                    : reminderOutcome({ _tag: "Gone" })
                }
                const at = yield* reminders.move(userId, id, action._tag === "reminderLater" ? "hour" : "tomorrow")
                return at === null
                  ? reminderOutcome({ _tag: "Gone" })
                  : reminderOutcome({ _tag: "Moved", time: yield* reminders.timeLabel(userId, at) })
              })
              return yield* edit(click, `${rendered.markdown}\n\n_${yield* outcome()}_`)
            }
            case "matchYes":
              yield* posting.confirmPost(userId, OWNER, action.suggestionId, action.postId)
              return yield* edit(click, PRESSED.matched)
            case "matchNo": {
              yield* posting.rejectPost(userId, OWNER, action.suggestionId, action.postId, "candidate")
              return yield* edit(click, PRESSED.notMatched)
            }
            case "learnedUndo": {
              // One message may have several Undo buttons. Keep the others available.
              const receipt = (markdown: string) =>
                chat.post(thread, { markdown }).pipe(
                  Effect.catch((error) => Effect.logWarning("A Telegram reply couldn't be sent", error)),
                  Effect.asVoid
                )
              if (action.was === "promoted") {
                yield* memory.undoPromotion(userId, action.memoryId)
                return yield* receipt("Returned to memory proposals.")
              }
              yield* memory.retire(userId, OWNER, action.memoryId, undefined)
              return yield* receipt(PRESSED.undone)
            }
            case "memoryAccept":
            case "memoryReject": {
              if (action._tag === "memoryAccept") yield* memory.promote(userId, OWNER, action.memoryId)
              else yield* memory.reject(userId, OWNER, action.memoryId, undefined)
              const remaining = yield* replies.memory(userId)
              const said = action._tag === "memoryAccept" ? PRESSED.accepted : PRESSED.rejected
              return yield* edit(click, said + "\n\n" + remaining.markdown, remaining.actions)
            }
            case "angleAnother":
              return yield* turn({ conversationId: action.conversationId, text: "Give me another angle." })
            case "angleUse":
            case "angleKeep": {
              const { conversationId, angleId } = action
              const conversation = yield* conversations.get(userId, conversationId)
              // Never turn a reply to a screenshot into a standalone post.
              if (
                action._tag === "angleUse" && conversation.subject?._tag !== "Post" &&
                conversation.subject?._tag !== "Link"
              ) {
                const { messages } = yield* conversations.thread(userId, conversationId)
                const angle = messages.flatMap((message) => message.parts)
                  .flatMap((part) => part.type === "angles" ? part.angles : []).find((item) => item.id === angleId)
                if (angle?.kind === "reply" || angle?.kind === "quote") {
                  return yield* edit(
                    click,
                    escapeMarkdown(angle.text) +
                      "\n\nCopy the text and paste it on the original post. I need the post link to keep it.",
                    [
                      ChatUi.linkButton({ label: "Open X", url: "https://x.com/" })
                    ]
                  )
                }
              }
              let account = action.accountId ?? conversation.accountId
              if (account === null) {
                const mine = yield* accounts.list(userId)
                if (mine.length === 0) {
                  return yield* edit(click, "Add an account in Settings before keeping this angle.")
                }
                if (mine.length > 1) {
                  const choices = yield* Effect.forEach(
                    mine,
                    (a) => actions.button(userId, { ...action, accountId: a.id }, "@" + a.handle)
                  )
                  return yield* edit(click, "Which account is this for?", choices)
                }
                account = mine[0]!.id
              }
              const { intentUrl } = yield* angles.keep(userId, conversationId, angleId, {
                account,
                open: action._tag === "angleUse"
              })
              if (conversation.accountId === null) {
                yield* conversations.setAccount(userId, conversationId, account)
              }
              if (intentUrl === null) return yield* edit(click, PRESSED.kept)
              return yield* edit(click, PRESSED.keptOpen, [ChatUi.linkButton({ label: "Open in X", url: intentUrl })])
            }
          }
        }
      )

      const press = Effect.fn("BotButtons.press")(function*(click: ChatInteraction.Click<string>) {
        const link = yield* links.ofChat(click.thread.id)
        if (link === undefined || link.telegramUserId !== click.userId) return ChatInteraction.ack
        const userId = link.userId as UserId
        const taken = yield* actions.take(userId, click.value)
        switch (taken._tag) {
          case "Unknown":
            yield* Effect.logDebug("Unknown Telegram button")
            break
          case "Expired":
            yield* edit(click, PRESSED.expired)
            break
          case "Used":
            yield* chat.post(click.thread, { markdown: PRESSED.used }).pipe(
              Effect.catch((error) => Effect.logWarning("A Telegram reply couldn't be sent", error))
            )
            break
          case "Action":
            yield* perform(click, userId, taken.action).pipe(Effect.catch(() => edit(click, PRESSED.gone)))
        }
        return ChatInteraction.ack
      })
      return BotButtons.of({ press })
    })
  )
}
