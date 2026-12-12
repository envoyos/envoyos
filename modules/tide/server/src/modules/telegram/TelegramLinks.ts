import { TelegramLink, TelegramLinkCode } from "@envoyos/tide-domain/api/TelegramApi"
import { Unavailable } from "@envoyos/tide-domain/Errors"
import type { UserId } from "@envoyos/tide-domain/Ids"
import { and, eq, gt, ne } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { createHash, randomBytes } from "node:crypto"
import { Database } from "../../platform/db/Database.ts"
import { telegramLinkCodes, telegramLinks } from "./tables.ts"
import { TelegramConfig } from "./TelegramConfig.ts"

const CODE_LIFETIME = Duration.minutes(15)

const hash = (code: string) => createHash("sha256").update(code).digest("hex")

/**
 * A linked chat: where a user's messages go, and the Telegram account whose clicks count.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type TelegramLinkRow = typeof telegramLinks.$inferSelect

/**
 * Which Telegram chat each user's messages go to. Settings makes a one-time code as a link to the bot; the bot
 * redeems it in a private chat. A chat links to one user: linking it again moves it. Only the codes' hashes are kept.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class TelegramLinks extends Context.Service<TelegramLinks, {
  /** A new link for the user (their earlier unused ones stop working); `Unavailable` without a bot. */
  readonly makeCode: (userId: UserId) => Effect.Effect<TelegramLinkCode, Unavailable>
  /** Links a chat with a code; `refused` for a code unknown, used or run out. */
  readonly redeem: (code: string, chat: {
    readonly chatId: string
    readonly telegramUserId: string
    readonly name: string | null
  }) => Effect.Effect<"linked" | "refused">
  readonly ofUser: (userId: UserId) => Effect.Effect<TelegramLinkRow | undefined>
  readonly ofChat: (chatId: string) => Effect.Effect<TelegramLinkRow | undefined>
  /** The user's link as Settings shows it. */
  readonly view: (userId: UserId) => Effect.Effect<TelegramLink | null>
  readonly unlink: (userId: UserId) => Effect.Effect<void>
  /** Unlinks a chat: `/unlink`, or Telegram saying the person blocked the bot. */
  readonly unlinkChat: (chatId: string) => Effect.Effect<void>
  /** Every user with a linked chat: whom the alerts look at. */
  readonly linkedUsers: Effect.Effect<ReadonlyArray<UserId>>
}>()("@envoyos/tide-server/TelegramLinks") {
  static readonly layer = Layer.effect(
    TelegramLinks,
    Effect.gen(function*() {
      const db = yield* Database
      const config = yield* TelegramConfig
      const owner = (userId: UserId) => userId as `user_${string}`

      const makeCode = Effect.fn("TelegramLinks.makeCode")(function*(userId: UserId) {
        if (config.token === undefined || config.username === undefined) {
          return yield* new Unavailable({ dependency: "telegram", retryAfterSeconds: null })
        }
        const now = yield* DateTime.now
        const code = randomBytes(18).toString("base64url")
        const expiresAt = DateTime.addDuration(now, CODE_LIFETIME)
        // A user holds one code at most, so unused codes never pile up.
        yield* db.delete(telegramLinkCodes).where(eq(telegramLinkCodes.userId, owner(userId))).pipe(Effect.orDie)
        yield* db.insert(telegramLinkCodes).values({ codeHash: hash(code), userId: owner(userId), expiresAt }).pipe(
          Effect.orDie
        )
        return new TelegramLinkCode({ url: `https://t.me/${config.username}?start=${code}`, expiresAt })
      })

      const redeem = Effect.fn("TelegramLinks.redeem")(function*(code: string, chat: {
        readonly chatId: string
        readonly telegramUserId: string
        readonly name: string | null
      }) {
        const now = yield* DateTime.now
        return yield* db.transaction(Effect.fnUntraced(function*(tx) {
          const [used] = yield* tx.delete(telegramLinkCodes).where(and(
            eq(telegramLinkCodes.codeHash, hash(code)),
            gt(telegramLinkCodes.expiresAt, now)
          )).returning()
          if (used === undefined) return "refused" as const
          yield* tx.delete(telegramLinks).where(and(
            eq(telegramLinks.chatId, chat.chatId),
            ne(telegramLinks.userId, used.userId)
          ))
          const values = { chatId: chat.chatId, telegramUserId: chat.telegramUserId, name: chat.name, linkedAt: now }
          yield* tx.insert(telegramLinks).values({ userId: used.userId, ...values }).onConflictDoUpdate({
            target: telegramLinks.userId,
            set: { ...values, conversationId: null }
          })
          return "linked" as const
        })).pipe(Effect.orDie)
      })

      const ofUser = Effect.fn("TelegramLinks.ofUser")(function*(userId: UserId) {
        const [row] = yield* db.select().from(telegramLinks).where(eq(telegramLinks.userId, owner(userId)))
        return row
      }, Effect.orDie)

      const ofChat = Effect.fn("TelegramLinks.ofChat")(function*(chatId: string) {
        const [row] = yield* db.select().from(telegramLinks).where(eq(telegramLinks.chatId, chatId))
        return row
      }, Effect.orDie)

      const view = Effect.fn("TelegramLinks.view")(function*(userId: UserId) {
        const row = yield* ofUser(userId)
        return row === undefined ? null : new TelegramLink({ name: row.name, linkedAt: row.linkedAt })
      })

      const unlink = Effect.fn("TelegramLinks.unlink")(function*(userId: UserId) {
        yield* db.delete(telegramLinks).where(eq(telegramLinks.userId, owner(userId)))
      }, Effect.orDie)

      const unlinkChat = Effect.fn("TelegramLinks.unlinkChat")(function*(chatId: string) {
        yield* db.delete(telegramLinks).where(eq(telegramLinks.chatId, chatId))
      }, Effect.orDie)

      const linkedUsers = db.select({ userId: telegramLinks.userId }).from(telegramLinks).pipe(
        Effect.map((rows) => rows.map((row) => row.userId as UserId)),
        Effect.orDie
      )

      return TelegramLinks.of({
        makeCode,
        redeem,
        ofUser,
        ofChat,
        view,
        unlink,
        unlinkChat,
        linkedUsers
      })
    })
  )
}
