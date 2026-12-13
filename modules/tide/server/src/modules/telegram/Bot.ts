import { NOT_LINKED, systemHandlers } from "@envoyos/notifications/Bot"
import type { UserId } from "@envoyos/tide-domain/Ids"
import { PAUSE_HOW } from "@envoyos/tide-domain/notifications/Messages"
import { pauseFor } from "@envoyos/tide-domain/notifications/Notification"
import { ASK_WHAT, HELP } from "@envoyos/tide-domain/telegram/Messages"
import { Users } from "../users/Users.ts"

import * as ChatInteraction from "effect/chat/ChatInteraction"
import type * as ChatThread from "effect/chat/ChatThread"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { AskChat } from "./AskChat.ts"
import { BotButtons } from "./BotButtons.ts"
import { BotReplies } from "./BotReplies.ts"
import { BotInteractions } from "./Interactions.ts"
import { TelegramLinks } from "./TelegramLinks.ts"

/**
 * @stability experimental
 * @category operations
 * @since 0.0.1
 */
export const BotInteractionsLive = BotInteractions.toLayer(Effect.gen(function*() {
  const users = yield* Users
  const links = yield* TelegramLinks
  const replies = yield* BotReplies
  const ask = yield* AskChat
  const { press } = yield* BotButtons
  const respond = (markdown: string) => ChatInteraction.respond({ markdown, visibility: "public" })

  const userOf = Effect.fnUntraced(function*(thread: ChatThread.ChatThread, telegramUserId: string) {
    const link = yield* links.ofChat(thread.id)
    return link === undefined || link.telegramUserId !== telegramUserId ? null : link.userId as UserId
  })

  const linked = Effect.fnUntraced(function*(
    event: ChatInteraction.CommandInvoked,
    run: (userId: UserId) => ReturnType<typeof replies.home>
  ) {
    const userId = yield* userOf(event.thread, event.userId)
    if (userId === null) return respond(NOT_LINKED)
    return ChatInteraction.respond({ ...yield* run(userId), visibility: "public" })
  })

  return BotInteractions.of({
    wa: press,
    wk: press,
    ws: press,
    sb: press,
    rp: press,
    rl: press,
    rt: press,
    rs: press,
    my: press,
    mn: press,
    lu: press,
    ma: press,
    mr: press,
    au: press,
    ak: press,
    an: press,
    ba: press,
    br: press,
    ...yield* systemHandlers([{
      command: "/tide",
      help: HELP,
      summary: Effect.fnUntraced(function*(owner) {
        const user = yield* users.ensure(owner)
        return "**Tide**\n" + (yield* replies.home(user.id)).markdown
      })
    }]),
    tide: (event) => linked(event, replies.home),
    waiting: (event) => linked(event, replies.waiting),
    memory: (event) => linked(event, replies.memory),
    spend: (event) => linked(event, replies.spend),
    ask: (event) => linked(event, (userId) => Effect.as(ask.startOver(userId), { markdown: ASK_WHAT })),
    pause: (event) =>
      linked(event, (userId) => {
        const duration = pauseFor(event.text)
        return duration === null ? Effect.succeed({ markdown: PAUSE_HOW }) : replies.pause(userId, duration)
      })
  })
})).pipe(Layer.provide(BotButtons.layer), Layer.provideMerge(ChatInteraction.layer()))
