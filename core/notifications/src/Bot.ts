import { Database } from "@envoyos/database/Database"
import { Effect, Layer } from "effect"
import { Chat, ChatHandler, ChatInteraction } from "effect/chat"

import { TelegramChatLive, telegramPolling, telegramWebhook } from "@envoyos/telegram/Telegram"
import * as Inbox from "./Inbox.ts"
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

interface Contribution {
  readonly command: string
  readonly help: string
  readonly summary: (owner: string) => Effect.Effect<string>
}

/** @internal */
export const systemHandlers = Effect.fnUntraced(function*(apps: ReadonlyArray<Contribution>) {
  const chat = yield* Chat.Chat
  const db = yield* Database
  const help = [HELP, ...apps.map((app) => app.help)].join("\n\n")
  const linked = Effect.fnUntraced(
    function*(event: ChatInteraction.CommandInvoked, work: (owner: string) => Effect.Effect<string, never, Database>) {
      const link = yield* Links.sender(event.thread.id).pipe(Effect.provideService(Database, db), Effect.orDie)
      if (!link || link.telegramUserId !== event.userId) return respond(NOT_LINKED)
      return respond(yield* work(link.owner).pipe(Effect.provideService(Database, db)))
    }
  )
  const overview = (event: ChatInteraction.CommandInvoked) =>
    linked(
      event,
      Effect.fnUntraced(function*(owner) {
        const summaries = yield* Effect.forEach(apps, (app) => app.summary(owner))
        return [yield* digest(owner), ...summaries].join("\n\n").slice(0, 3900)
      })
    )
  return systemCommands.of({
    start: Effect.fnUntraced(function*(event) {
      const code = event.text.trim()
      if (!code) return yield* linked(event, () => Effect.succeed(help))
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
            "Manage channels and quiet hours in Console under Notifications. Use /unlink to disconnect this chat."
          )
      ),
    apps: (event) =>
      linked(event, () => Effect.succeed(["**workspace**", ...apps.map((app) => app.command)].join("\n"))),
    help: (event) => linked(event, () => Effect.succeed(help)),
    unlink: (event) => linked(event, (owner) => Links.unlink(owner).pipe(Effect.orDie, Effect.as(UNLINKED)))
  })
})

const standalone = systemCommands.toLayer(systemHandlers([])).pipe(Layer.provideMerge(ChatInteraction.layer()))
const messages = ChatHandler.layer(Effect.fnUntraced(function*(event) {
  if (event._tag !== "MessageCreated" || event.message.author.isBot) return
  const chat = yield* Chat.Chat
  const link = yield* Links.sender(event.thread.id).pipe(Effect.orDie)
  yield* chat.post(event.thread, { markdown: link?.telegramUserId === event.message.author.id ? HELP : NOT_LINKED })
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
