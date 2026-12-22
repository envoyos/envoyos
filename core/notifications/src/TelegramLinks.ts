/**
 * Telegram links between a workspace owner and a private chat, proven by a one-time code.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Database } from "@envoyos/database/Database"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { and, eq, gt, inArray, isNotNull, isNull, or, sql } from "drizzle-orm"
import { Clock, Effect, Redacted } from "effect"
import { randomBytes } from "node:crypto"

import { NotificationsConfig, telegramBot } from "./NotificationsConfig.ts"
import { channels, telegramCodes, telegramLinks } from "./Schema.ts"
import { TelegramConfig } from "./telegram/TelegramConfig.ts"
import { verifyBot } from "./telegram/Verification.ts"

// A new token for the same bot preserves links. A different bot must prove possession again.
const bot = telegramBot.pipe(Effect.orElseSucceed(() => ""))

/**
 * A condition that matches channels paired with the configured bot. Channels of another bot do not match.
 * @internal
 */
export const currentBot = Effect.gen(function*() {
  const prefix = "telegram:" + (yield* bot) + ":"

  return eq(channels.fingerprint, sql`${prefix}::text || ${channels.id}::text`)
})

/**
 * A join condition for a Telegram link's verified, enabled channel on the configured bot.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const activeChannel = Effect.gen(function*() {
  return and(
    eq(channels.link, telegramLinks.id),
    yield* currentBot,
    isNotNull(channels.verified),
    isNull(channels.disabled)
  )
})

/**
 * Verifies the bot can reach a chat through the public callback. Any failure reads as `"unavailable"`.
 * @internal
 */
export const check = Effect.fn("Telegram.check")(
  function*(target: { chatId: string; telegramUserId: string } | undefined) {
    return yield* verifyBot((yield* NotificationsConfig).origin, target)
  },
  Effect.orElseSucceed(() => "unavailable" as const)
)

/**
 * Issues a fifteen-minute link code for the owner and returns its `t.me` URL. `null` when no bot is configured.
 * @internal
 */
export const invite = Effect.fn("Telegram.invite")(function*(owner: OwnerId) {
  const { username, token } = yield* TelegramConfig
  if (!username || !token) return null

  const db = yield* Database
  const code = randomBytes(18).toString("base64url")
  const expires = (yield* Clock.currentTimeMillis) + 900000
  const values = { hash: sha256Base64Url(Redacted.value(token).split(":")[0] + ":" + code), expires }

  yield* db.insert(telegramCodes).values({ owner, ...values }).onConflictDoUpdate({
    target: telegramCodes.owner,
    set: values
  })

  return { url: "https://t.me/" + username + "?start=" + code, expires }
})

/**
 * Redeems a link code from a private chat. It replaces the owner's previous link and any link for the same chat, and disables their channels.
 * @internal
 */
export const redeem = Effect.fn("Telegram.redeem")(
  function*(code: string, chat: { chatId: string; telegramUserId: string; name: string | null }) {
    const id = yield* bot
    if (!id || chat.chatId.split("/")[0] !== chat.telegramUserId) return "refused" as const

    const db = yield* Database
    const now = yield* Clock.currentTimeMillis

    return yield* db.transaction((tx) => Effect.gen(function*() {
      const [used] = yield* tx.delete(telegramCodes).where(
        and(eq(telegramCodes.hash, sha256Base64Url(id + ":" + code)), gt(telegramCodes.expires, now))
      ).returning()
      if (!used) return "refused" as const

      // A new pairing invalidates every app's thread for the old chat. Channels are disabled before their links go, so
      // `channels_target` holds when the reference clears.
      const previous = or(eq(telegramLinks.owner, used.owner), eq(telegramLinks.chatId, chat.chatId))

      yield* tx.update(channels).set({ disabled: now }).where(
        inArray(channels.link, tx.select({ id: telegramLinks.id }).from(telegramLinks).where(previous))
      )
      yield* tx.delete(telegramLinks).where(previous)

      const [link] = yield* tx.insert(telegramLinks).values({ owner: used.owner, ...chat, linkedAt: now }).returning()
      yield* tx.insert(channels).values({
        id: link.id,
        owner: link.owner,
        label: "Telegram",
        kind: "telegram",
        link: link.id,
        fingerprint: "telegram:" + id + ":" + link.id,
        verified: now,
        created: now
      })

      return "linked" as const
    }))
  }
)

/**
 * The owner's Telegram link with an active channel, if any.
 * @internal
 */
export const linked = Effect.fn("Telegram.linked")(function*(owner: OwnerId) {
  const db = yield* Database
  const [row] = yield* db.select({ link: telegramLinks }).from(telegramLinks).innerJoin(channels, yield* activeChannel)
    .where(eq(telegramLinks.owner, owner))

  return row?.link
})

/**
 * The Telegram link of a chat with an active channel, if any.
 * @internal
 */
export const sender = Effect.fn("Telegram.sender")(function*(chatId: string) {
  const db = yield* Database
  const [row] = yield* db.select({ link: telegramLinks }).from(telegramLinks).innerJoin(channels, yield* activeChannel)
    .where(eq(telegramLinks.chatId, chatId))

  return row?.link
})

/**
 * Removes the owner's link and its pending codes, and disables its channels. With `expectedChat`, only that chat's link goes, and codes stay when it is absent.
 * @internal
 */
export const unlink = Effect.fn("Telegram.unlink")(function*(owner: OwnerId, expectedChat?: string) {
  const db = yield* Database

  yield* db.transaction((tx) => Effect.gen(function*() {
    const target = and(
      eq(telegramLinks.owner, owner),
      expectedChat === undefined ? undefined : eq(telegramLinks.chatId, expectedChat)
    )
    yield* tx.update(channels).set({ disabled: yield* Clock.currentTimeMillis }).where(
      inArray(channels.link, tx.select({ id: telegramLinks.id }).from(telegramLinks).where(target))
    )

    const [removed] = yield* tx.delete(telegramLinks).where(target).returning()
    if (expectedChat !== undefined && !removed) return

    yield* tx.delete(telegramCodes).where(eq(telegramCodes.owner, owner))
  }))
})
