import { Database } from "@envoyos/database/Database"
import { telegramLinks } from "@envoyos/notifications/Schema"
import * as Pairing from "@envoyos/notifications/TelegramLinks"
import { TelegramConfig } from "@envoyos/telegram/TelegramConfig"
import { TelegramLink, TelegramLinkCode } from "@envoyos/tide-domain/api/TelegramApi"
import { Unavailable } from "@envoyos/tide-domain/Errors"
import { UserId } from "@envoyos/tide-domain/Ids"
import { eq } from "drizzle-orm"
import { Context, DateTime, Effect, Layer } from "effect"
import { fromString, fromUUID, toUUID } from "typeid-js"
import { users } from "../users/tables.ts"
import { Users } from "../users/Users.ts"
import { telegramThreads } from "./tables.ts"

const owner = (id: UserId) => toUUID(fromString(id, "user"))
type TelegramLinkRow = typeof telegramLinks.$inferSelect & { userId: UserId; conversationId: string | null }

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
      const accounts = yield* Users
      const config = yield* TelegramConfig
      const makeCode = Effect.fn("Tide.Telegram.invite")(function*(id: UserId) {
        const result = yield* Pairing.invite(owner(id)).pipe(
          Effect.provideService(Database, db),
          Effect.provideService(TelegramConfig, config),
          Effect.orDie
        )
        if (!result) return yield* new Unavailable({ dependency: "telegram", retryAfterSeconds: null })
        return new TelegramLinkCode({ url: result.url, expiresAt: DateTime.makeUnsafe(result.expires) })
      })
      const ofUser = Effect.fnUntraced(function*(userId: UserId) {
        const link = yield* Pairing.linked(owner(userId)).pipe(Effect.provideService(Database, db), Effect.orDie)
        if (!link) return undefined
        const [thread] = yield* db.select({ conversationId: telegramThreads.conversationId }).from(telegramThreads)
          .where(eq(telegramThreads.link, link.id)).pipe(Effect.orDie)
        return { ...link, userId, conversationId: thread?.conversationId ?? null }
      })
      const ofChat = Effect.fnUntraced(function*(id: string) {
        const link = yield* Pairing.sender(id).pipe(Effect.provideService(Database, db), Effect.orDie)
        if (!link) return undefined
        const user = yield* accounts.ensure(link.owner)
        return { ...link, userId: user.id, conversationId: null }
      })
      return TelegramLinks.of({
        makeCode,
        ofUser,
        ofChat,
        redeem: (code, chat) => Pairing.redeem(code, chat).pipe(Effect.provideService(Database, db), Effect.orDie),
        view: Effect.fnUntraced(function*(userId) {
          const link = yield* ofUser(userId)
          return link ? new TelegramLink({ name: link.name, linkedAt: DateTime.makeUnsafe(link.linkedAt) }) : null
        }),
        unlink: (id) => Pairing.unlink(owner(id)).pipe(Effect.provideService(Database, db), Effect.orDie),
        unlinkChat: (id) =>
          Pairing.sender(id).pipe(
            Effect.flatMap((link) => link ? Pairing.unlink(link.owner, id) : Effect.void),
            Effect.provideService(Database, db),
            Effect.orDie
          ),
        linkedUsers: db.select({ id: telegramLinks.owner }).from(telegramLinks).innerJoin(
          users,
          eq(users.id, telegramLinks.owner)
        ).pipe(Effect.map((rows) => rows.map((row) => UserId.make(fromUUID(row.id, "user")))), Effect.orDie)
      })
    })
  )
}
