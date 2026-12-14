import { Database } from "@envoyos/database/Database"
import { Effect, Layer, Schema } from "effect"
import { Chat, ChatHandler, ChatInteraction } from "effect/chat"

import { TelegramChatLive, telegramPolling, telegramWebhook } from "@envoyos/telegram/Telegram"
import * as Inbox from "./Inbox.ts"
import { commands, replyToken, route } from "./TelegramCommands.ts"
import * as Links from "./TelegramLinks.ts"

/** @internal */
export const NOT_LINKED = "Connect Telegram in Console under Notifications, then open the link in this private chat."
/** @internal */
export const CODE_REFUSED = "This link expired or was already used. Get a new link from workspace."
/** @internal */
export const PRIVATE_ONLY = "Connect workspace in a private chat."
/** @internal */
export const LINKED = "Connected to workspace. Send /home for your overview or /help for commands."
/** @internal */
export const UNLINKED = "Disconnected from workspace."
/** @internal */
export const HELP =
  "**workspace**\n\n/home Overview\n/brief Daily brief\n/inbox Unread notifications\n/approvals Approval alerts\n/apps Available apps\n/settings Preferences\n/unlink Disconnect Telegram"

/** @internal */
export const systemCommands = ChatInteraction.group(
  ChatInteraction.button("respond", { label: "Respond", value: Schema.String }),
  ChatInteraction.command("start", { description: "Connect workspace" }),
  ChatInteraction.command("home", { description: "Your overview" }),
  ChatInteraction.command("brief", { description: "Your briefing" }),
  ChatInteraction.command("inbox", { description: "Unread notifications" }),
  ChatInteraction.command("approvals", { description: "Approval alerts" }),
  ChatInteraction.command("apps", { description: "Available apps" }),
  ChatInteraction.command("settings", { description: "Notification preferences" }),
  ChatInteraction.command("help", { description: "Show commands" }),
  ChatInteraction.command("unlink", { description: "Disconnect workspace" })
)

const respond = (markdown: string) => ChatInteraction.respond({ markdown, visibility: "public" })

/** @internal */
export const digest = Effect.fn("Telegram.digest")(function*(owner: string, approvals = false) {
  const rows = yield* Inbox.list(owner, { unread: "true", ...(approvals ? { category: "approval" } : {}) }).pipe(
    Effect.orDie
  )
  const title = approvals ? "Approval alerts" : "Inbox"
  const items = rows.slice(0, 5).map(({ content }) =>
    "- " + (content.app + " / " + content.title).replace(/[^\p{L}\p{N} ,:!?/.-]/gu, " ")
  )
  return ["**" + title + "**", items.length ? items.join("\n") : "You're all caught up."].join("\n\n")
})

const systemHandlers = Effect.gen(function*() {
  const chat = yield* Chat.Chat
  const db = yield* Database
  const linked = Effect.fnUntraced(
    function*(event: ChatInteraction.CommandInvoked, work: (owner: string) => Effect.Effect<string, never, Database>) {
      const link = yield* Links.sender(event.thread.id).pipe(Effect.provideService(Database, db), Effect.orDie)
      if (!link || link.telegramUserId !== event.userId) return respond(NOT_LINKED)
      return respond(yield* work(link.owner).pipe(Effect.provideService(Database, db)))
    }
  )
  const overview = (event: ChatInteraction.CommandInvoked) => linked(event, (owner) => digest(owner))
  return systemCommands.of({
    respond: Effect.fnUntraced(function*(event) {
      const result = yield* route({
        chat: event.thread.id,
        user: event.userId,
        raw: event.raw,
        text: "",
        token: event.value
      }).pipe(
        Effect.provideService(Database, db),
        Effect.catch(() => Effect.succeed("unavailable" as const))
      )

      if (result !== "duplicate" && result !== "unlinked") {
        yield* chat.post(event.thread, {
          markdown: result === "queued" ?
            "Response queued." :
            result === "unavailable"
            ? "Unable to queue the response. Try again."
            : "This action is no longer available."
        })
          .pipe(Effect.catch(() => Effect.logWarning("Telegram confirmation failed")))
      }

      return ChatInteraction.ack
    }),
    start: Effect.fnUntraced(function*(event) {
      const code = event.text.trim()
      if (!code) return yield* linked(event, () => Effect.succeed(HELP))
      const kind = yield* chat.getThread(event.thread).pipe(
        Effect.map((info) => info.kind),
        Effect.orElseSucceed(() => "channel" as const)
      )
      if (kind !== "direct") return respond(PRIVATE_ONLY)
      const name = yield* chat.getUser(event.thread.platform, event.userId, { in: event.thread }).pipe(
        Effect.map((user) => user.name ?? null),
        Effect.orElseSucceed(() => null)
      )
      const result = yield* Links.redeem(code, { chatId: event.thread.id, telegramUserId: event.userId, name }).pipe(
        Effect.provideService(Database, db),
        Effect.orDie
      )
      return respond(result === "linked" ? LINKED : CODE_REFUSED)
    }),
    home: overview,
    brief: overview,
    inbox: (event) => linked(event, (owner) => digest(owner)),
    approvals: (event) => linked(event, (owner) => digest(owner, true)),
    settings: (event) =>
      linked(
        event,
        () =>
          Effect.succeed(
            "Manage channels and delivery rules in Console settings. Use /unlink to disconnect this chat."
          )
      ),
    apps: (event) =>
      linked(event, () =>
        commands.pipe(
          Effect.map((items) => ["**workspace**", ...items].join("\n").slice(0, 3900)),
          Effect.orDie
        )),
    help: (event) => linked(event, () => Effect.succeed(HELP)),
    unlink: (event) =>
      linked(event, (owner) => Links.unlink(owner, event.thread.id).pipe(Effect.orDie, Effect.as(UNLINKED)))
  })
})

const standalone = systemCommands.toLayer(systemHandlers).pipe(Layer.provideMerge(ChatInteraction.layer()))
const messages = ChatHandler.layer(Effect.fnUntraced(function*(event) {
  if (event._tag !== "MessageCreated" || event.message.author.isBot || event.kind !== "direct") return

  const chat = yield* Chat.Chat
  const token = event.message.replyTo?.isSelf ? replyToken(event.raw) : undefined
  const result = yield* route({
    chat: event.thread.id,
    user: event.message.author.id,
    raw: event.raw,
    text: event.message.text,
    token
  }).pipe(Effect.mapError(() => new ChatHandler.NotAccepted()))

  if (result === "duplicate") return

  const markdown = {
    help: HELP,
    invalid: "Invalid message.",
    choose: "Reply directly to the notification you want to answer, or use /apps to choose an application.",
    queued: "Request queued.",
    unlinked: NOT_LINKED,
    denied: "Command unavailable. See /apps for available commands.",
    expired: "This reply has expired."
  }[result]

  yield* chat.post(event.thread, { markdown })
    .pipe(Effect.catch(() => Effect.logWarning("Telegram reply failed")))
}))

/** @internal */
export const platformBot = telegramPolling(systemCommands).pipe(
  Layer.provide([standalone, messages]),
  Layer.provide(TelegramChatLive)
)

/** @internal */
export const platformWebhook = (origin: string) =>
  telegramWebhook(systemCommands, origin).pipe(Layer.provide([standalone, messages]), Layer.provide(TelegramChatLive))
