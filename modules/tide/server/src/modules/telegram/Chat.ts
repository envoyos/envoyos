import { digest, NOT_LINKED } from "@envoyos/notifications/Bot"
import { MAX_MESSAGE_LENGTH } from "@envoyos/tide-domain/ask/Conversation"
import { postIdOfLink } from "@envoyos/tide-domain/ask/Subjects"
import type { UserId } from "@envoyos/tide-domain/Ids"
import { SEND_A_PHOTO } from "@envoyos/tide-domain/telegram/Messages"
import * as Chat from "effect/chat/Chat"
import * as ChatHandler from "effect/chat/ChatHandler"
import * as Effect from "effect/Effect"
import * as Option from "effect/Option"
import * as Stream from "effect/Stream"
import { Screenshots } from "../ask/Screenshots.ts"
import { AskChat } from "./AskChat.ts"
import { TelegramLinks } from "./TelegramLinks.ts"

const MAX_BYTES = 5_000_000

/**
 * Text continues the conversation. A photo or a post link starts a new one.
 *
 * @stability experimental
 * @category operations
 * @since 0.0.1
 */
export const ChatHandlerLive = ChatHandler.layer(Effect.fnUntraced(function*(event) {
  if (event._tag !== "MessageCreated" || event.message.author.isBot) return
  const { message, thread } = event
  const chat = yield* Chat.Chat
  const links = yield* TelegramLinks
  const link = yield* links.ofChat(thread.id)
  const say = (markdown: string) =>
    chat.post(thread, { markdown }).pipe(
      Effect.catch((error) => Effect.logWarning("A Telegram reply couldn't be sent", error))
    )
  if (link === undefined || link.telegramUserId !== message.author.id) {
    yield* say(NOT_LINKED)
    return
  }
  const userId = link.userId as UserId
  const ask = yield* AskChat
  const text = message.text.trim()
  if (
    !message.attachments.length &&
    /^(?:show (?:me )?(?:my )?)?(?:inbox|unread notifications|(?:pending )?approvals)[?.!]?$/i.test(text)
  ) {
    yield* say(yield* digest(link.owner, /approvals/i.test(text)))
    return
  }
  if (text.length > MAX_MESSAGE_LENGTH) {
    yield* say(`Send a question of up to ${MAX_MESSAGE_LENGTH} characters.`)
    return
  }

  // The Telegram adapter picks the largest photo. Telegram gives it no MIME type, so Screenshots checks the bytes.
  const [file] = message.attachments
  if (file !== undefined) {
    if ((file.size ?? 0) > MAX_BYTES || (file.contentType !== undefined && !file.contentType.startsWith("image/"))) {
      yield* say(SEND_A_PHOTO)
      return
    }
    const screenshots = yield* Screenshots
    const saved = yield* chat.download(thread, file, { maxBytes: MAX_BYTES }).pipe(
      Stream.runCollect,
      Effect.flatMap((chunks) => screenshots.put(userId, Buffer.concat(chunks))),
      Effect.result
    )
    if (saved._tag === "Failure") {
      yield* say(
        saved.failure._tag === "Conflict"
          ? "Your storage is full. Remove a file before sending another photo."
          : SEND_A_PHOTO
      )
      return
    }
    return yield* ask.turn({
      thread,
      userId,
      text: text || "Help me reply",
      subject: { _tag: "Screenshot", mediaId: saved.success }
    })
  }

  const url = text.split(/\s+/).find((word) => word.length <= 2000 && Option.isSome(postIdOfLink(word)))
  yield* ask.turn({ thread, userId, text, ...(url === undefined ? {} : { subject: { _tag: "Link" as const, url } }) })
}))
