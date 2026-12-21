import { installations } from "@envoyos/applications/Schema"
import { Database } from "@envoyos/database/Database"
import { InstallationId, type OwnerId } from "@envoyos/sdk/Identifiers"
import { inArray } from "drizzle-orm"
import { Effect, Layer, Schema } from "effect"
import { Chat, ChatHandler, ChatInteraction } from "effect/chat"
import type { HttpClient } from "effect/http"

import { TelegramChatLive, telegramPolling, telegramWebhook } from "@envoyos/telegram/Telegram"
import type { TelegramConfig } from "@envoyos/telegram/TelegramConfig"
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
  "**workspace**\n\n/home Unread and approval counts\n/inbox Latest unread notifications\n/approvals Unread approval alerts\n/apps Available apps\n/settings Preferences\n/unlink Disconnect Telegram"

/** @internal */
export const systemCommands = ChatInteraction.group(
  ChatInteraction.button("respond", { label: "Respond", value: Schema.String }),
  ChatInteraction.command("start", { description: "Connect workspace" }),
  ChatInteraction.command("home", { description: "Your overview" }),
  ChatInteraction.command("inbox", { description: "Unread notifications" }),
  ChatInteraction.command("approvals", { description: "Approval alerts" }),
  ChatInteraction.command("apps", { description: "Available apps" }),
  ChatInteraction.command("settings", { description: "Notification preferences" }),
  ChatInteraction.command("help", { description: "Show commands" }),
  ChatInteraction.command("unlink", { description: "Disconnect workspace" })
)

const respond = (markdown: string) => ChatInteraction.respond({ markdown, visibility: "public" })

const UNAVAILABLE = "workspace is unavailable right now. Try again in a moment."

// Command handlers cannot fail. A failure is logged with its cause and answered in the chat.
const answered = <E, R>(reply: Effect.Effect<ReturnType<typeof respond>, E, R>) =>
  reply.pipe(
    Effect.tapCause((cause) => Effect.logError("Telegram command failed", cause)),
    Effect.catch(() => Effect.succeed(respond(UNAVAILABLE)))
  )

/** @internal */
export const overview = Effect.fn("Telegram.overview")(function*(owner: OwnerId) {
  const unread = yield* Inbox.unread(owner)
  const approvals = yield* Inbox.unread(owner, "approval")

  return [
    "**Overview**",
    unread.count + " unread " + (unread.count === 1 ? "notification" : "notifications") + ", " +
    approvals.count + " unread approval " + (approvals.count === 1 ? "alert" : "alerts") + ".",
    "Send /inbox or /approvals to list them."
  ].join("\n\n")
})

/** @internal */
export const digest = Effect.fn("Telegram.digest")(function*(owner: OwnerId, approvals = false) {
  const db = yield* Database
  const rows = yield* Inbox.list(owner, { unread: "true", ...(approvals ? { category: "approval" } : {}) })
  const shown = rows.slice(0, 5)

  // Installed apps store their installation ID. Show the slug the owner types in commands.
  const ids = shown.map(({ content }) => content.app).filter(Schema.is(InstallationId))
  const apps = ids.length
    ? yield* db.select({ id: installations.id, slug: installations.slug }).from(installations)
      .where(inArray(installations.id, ids))
    : []
  const slugs = new Map<string, string>(apps.map((app) => [app.id, app.slug]))

  const title = approvals ? "Approval alerts" : "Inbox"
  const items = shown.map(({ content }) =>
    "- " + ((slugs.get(content.app) ?? content.app) + " / " + content.title).replace(/[^\p{L}\p{N} ,:!?/.-]/gu, " ")
  )
  return ["**" + title + "**", items.length ? items.join("\n") : "You're all caught up."].join("\n\n")
})

const systemHandlers = Effect.gen(function*() {
  const chat = yield* Chat.Chat
  const db = yield* Database
  const verification = yield* Effect.context<TelegramConfig | HttpClient.HttpClient>()
  const linked = <E>(
    event: ChatInteraction.CommandInvoked,
    work: (owner: OwnerId) => Effect.Effect<string, E, Database>
  ) =>
    answered(Effect.gen(function*() {
      const link = yield* Links.sender(event.thread.id)
      if (!link || link.telegramUserId !== event.userId) return respond(NOT_LINKED)
      return respond(yield* work(link.owner))
    })).pipe(Effect.provideService(Database, db))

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
        Effect.tapCause((cause) => Effect.logError("Telegram response failed", cause)),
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
    start: (event) =>
      answered(Effect.gen(function*() {
        const code = event.text.trim()
        if (!code) return yield* linked(event, () => Effect.succeed(HELP))
        if (!/^[a-zA-Z0-9_-]{24}$/.test(code)) return respond(CODE_REFUSED)
        const target = { chatId: event.thread.id, telegramUserId: event.userId }
        if (target.chatId.split("/")[0] !== target.telegramUserId) return respond(PRIVATE_ONLY)
        // A callback can move during the fifteen minutes an invitation remains valid.
        if ((yield* Links.check(target).pipe(Effect.provide(verification))) !== "ready") {
          return respond("Could not verify this chat. Check Telegram in Console and try again.")
        }
        const name = yield* chat.getUser(event.thread.platform, event.userId, { in: event.thread }).pipe(
          Effect.map((user) => user.name ?? null),
          Effect.orElseSucceed(() => null)
        )
        const result = yield* Links.redeem(code, { ...target, name }).pipe(Effect.provideService(Database, db))
        return respond(result === "linked" ? LINKED : CODE_REFUSED)
      })),
    home: (event) => linked(event, overview),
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
          Effect.map((items) => ["**workspace**", ...items].join("\n").slice(0, 3900))
        )),
    help: (event) => linked(event, () => Effect.succeed(HELP)),
    unlink: (event) => linked(event, (owner) => Links.unlink(owner, event.thread.id).pipe(Effect.as(UNLINKED)))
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
  }).pipe(
    Effect.tapCause((cause) => Effect.logError("Telegram message failed", cause)),
    Effect.mapError(() => new ChatHandler.NotAccepted())
  )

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
