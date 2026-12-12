import { Unavailable } from "@envoyos/tide-domain/Errors"
import type { AccountId, UserId } from "@envoyos/tide-domain/Ids"
import { heldBack, type NotificationKind, sendableAt } from "@envoyos/tide-domain/notifications/Notification"
import { dayOf } from "@envoyos/tide-domain/plan/Plan"
import type { TelegramAction } from "@envoyos/tide-domain/telegram/Actions"
import { and, count, eq } from "drizzle-orm"
import * as Chat from "effect/chat/Chat"
import type * as ChatAdapter from "effect/chat/ChatAdapter"
import * as ChatThread from "effect/chat/ChatThread"
import * as ChatUi from "effect/chat/ChatUi"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { AppConfig } from "../../config/AppConfig.ts"
import { Database } from "../../platform/db/Database.ts"
import { UserSettings } from "../settings/UserSettings.ts"
import { TelegramActions } from "../telegram/TelegramActions.ts"
import { TelegramLinks } from "../telegram/TelegramLinks.ts"
import { notificationLog } from "./tables.ts"

/**
 * The chat platform tide's messages go to.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const TELEGRAM = "telegram"

const destinations: Partial<Record<NotificationKind, string>> = {
  brief: "/home",
  learned: "/settings/memory",
  proposals: "/settings/memory",
  captureNudge: "/settings/extension",
  xChanged: "/settings/extension",
  missedCycle: "/settings/agent",
  spend: "/settings/ai",
  healthFlag: "/growth/health",
  agent: "/suggestions"
}

/**
 * A message for one user: its kind and key (sent once), the account it is about, and its content.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Message {
  readonly kind: NotificationKind
  readonly key: string
  readonly accountId: AccountId | null
  readonly markdown: string
  readonly actions?: ReadonlyArray<ChatUi.Action> | undefined
  readonly buttons?: ReadonlyArray<{
    readonly label: string
    readonly action: TelegramAction
    readonly windowEnds?: DateTime.Utc | undefined
  }>
  readonly files?: ReadonlyArray<ChatAdapter.File> | undefined
}

/**
 * What became of a message.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Outcome =
  | { readonly _tag: "Sent"; readonly chatId: string; readonly messageId: string }
  | { readonly _tag: "Held"; readonly reason: "quiet" | "off" | "muted" | "dailyCap" | "kindCap" }
  | { readonly _tag: "Duplicate" }
  | { readonly _tag: "NotLinked" }

/**
 * Sending to a user's linked Telegram chat, every message through the same rules: an alert waits for neither quiet
 * hours nor a pause (it is held, and its cron finds it again), it respects the user's switches and daily caps, and a key
 * is sent once. Reminders skip the caps (the user scheduled them); their workflow waits out quiet hours
 * itself. A test the user asked for from Settings skips everything but the link: it goes now. A chat whose person blocked the bot is unlinked. A failure Telegram may recover from is `Unavailable`, and the
 * key is free to send again.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Notifications extends Context.Service<Notifications, {
  readonly send: (userId: UserId, message: Message) => Effect.Effect<Outcome, Unavailable>
  /** The user's messages so far on their day, in all and by kind. */
  readonly sentToday: (userId: UserId) => Effect.Effect<{
    readonly total: number
    readonly byKind: Partial<Record<NotificationKind, number>>
  }>
  /** Whether a key was sent already. */
  readonly wasSent: (userId: UserId, key: string) => Effect.Effect<boolean>
}>()("@envoyos/tide-server/Notifications") {
  static readonly layer = Layer.effect(
    Notifications,
    Effect.gen(function*() {
      const db = yield* Database
      const chat = yield* Chat.Chat
      const telegram = yield* TelegramActions
      const { publicOrigin } = yield* AppConfig
      const links = yield* TelegramLinks
      const settings = yield* UserSettings
      const owner = (userId: UserId) => userId as `user_${string}`

      const countDay = Effect.fnUntraced(function*(userId: UserId, day: string) {
        const rows = yield* db.select({ kind: notificationLog.kind, n: count() }).from(notificationLog).where(
          and(eq(notificationLog.userId, owner(userId)), eq(notificationLog.day, day))
        ).groupBy(notificationLog.kind).pipe(Effect.orDie)
        const byKind: Partial<Record<NotificationKind, number>> = {}
        for (const row of rows) byKind[row.kind] = row.n
        return { total: rows.reduce((sum, row) => sum + row.n, 0), byKind }
      })

      const sentToday = Effect.fn("Notifications.sentToday")(function*(userId: UserId) {
        const clock = yield* settings.get(userId)
        return yield* countDay(userId, dayOf((yield* DateTime.now).epochMilliseconds, clock.timeZone))
      })

      const wasSent = Effect.fn("Notifications.wasSent")(function*(userId: UserId, key: string) {
        const [row] = yield* db.select({ key: notificationLog.key }).from(notificationLog).where(
          and(eq(notificationLog.userId, owner(userId)), eq(notificationLog.key, key))
        ).pipe(Effect.orDie)
        return row !== undefined
      })

      const release = (userId: UserId, key: string) =>
        db.delete(notificationLog).where(and(eq(notificationLog.userId, owner(userId)), eq(notificationLog.key, key)))
          .pipe(Effect.orDie)

      const send = Effect.fn("Notifications.send")(function*(userId: UserId, message: Message) {
        const link = yield* links.ofUser(userId)
        if (link === undefined) return { _tag: "NotLinked" } as const

        const now = yield* DateTime.now
        const user = yield* settings.get(userId)
        const day = dayOf(now.epochMilliseconds, user.timeZone)
        if (message.kind !== "test") {
          const clock = { ...user, pausedUntil: user.notifications.pausedUntil }
          if (message.kind !== "reminder" && DateTime.isGreaterThan(sendableAt(clock, now), now)) {
            return { _tag: "Held", reason: "quiet" } as const
          }
          const held = heldBack(user.notifications, message, yield* countDay(userId, day))
          if (held !== null) return { _tag: "Held", reason: held } as const
        }

        // Claimed before it goes, so two runs never send one key twice.
        const claimed = yield* db.insert(notificationLog).values({
          userId: owner(userId),
          key: message.key,
          kind: message.kind,
          accountId: message.accountId as `account_${string}` | null,
          day,
          chatId: link.chatId,
          messageId: null,
          sentAt: now
        }).onConflictDoNothing().returning({ key: notificationLog.key }).pipe(Effect.orDie)
        if (claimed.length === 0) return { _tag: "Duplicate" } as const

        // Mint only after the key is claimed. Held and duplicate alerts never leave usable buttons behind.
        const actions: Array<ChatUi.Action> = [...message.actions ?? []]
        const path = destinations[message.kind]
        if (path !== undefined) {
          actions.push(ChatUi.linkButton({
            label: message.kind === "brief" ? "Open Home" : "Open",
            url: new URL(path, publicOrigin).href
          }))
        }
        for (const button of message.buttons ?? []) {
          actions.push(yield* telegram.button(userId, button.action, button.label, { windowEnds: button.windowEnds }))
        }

        const posted = yield* chat.post(ChatThread.make(TELEGRAM, link.chatId), {
          markdown: message.markdown,
          ...(actions.length === 0 ? {} : { actions }),
          ...(message.files === undefined ? {} : { files: message.files })
        }).pipe(
          Effect.map((posted) => ({ _tag: "Posted", id: posted.id }) as const),
          Effect.catchReason(
            "ChatError",
            "Forbidden",
            (reason, error) =>
              reason.detail === "blocked" || reason.detail === "kicked"
                ? Effect.as(links.unlinkChat(link.chatId), { _tag: "Blocked" } as const)
                : Effect.fail(error)
          ),
          Effect.tapError(() => release(userId, message.key)),
          Effect.mapError((error) =>
            new Unavailable({ dependency: "telegram", retryAfterSeconds: error.retry === "retry" ? 60 : null })
          )
        )
        if (posted._tag === "Blocked") {
          yield* release(userId, message.key)
          return { _tag: "NotLinked" } as const
        }

        yield* db.update(notificationLog).set({ messageId: posted.id }).where(
          and(eq(notificationLog.userId, owner(userId)), eq(notificationLog.key, message.key))
        ).pipe(Effect.orDie)
        return { _tag: "Sent", chatId: link.chatId, messageId: posted.id } as const
      })

      return Notifications.of({ send, sentToday, wasSent })
    })
  )
}
