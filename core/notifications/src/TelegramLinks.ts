import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Database } from "@envoyos/database/Database"
import { and, eq, gt, or } from "drizzle-orm"
import { Clock, Effect } from "effect"
import { randomBytes } from "node:crypto"

import { TelegramConfig } from "@envoyos/telegram/TelegramConfig"
import { channels, telegramCodes, telegramLinks } from "./Schema.ts"

/** @internal */
export const invite = Effect.fn("Telegram.invite")(function*(owner: string) {
  const { username, token } = yield* TelegramConfig
  if (!username || !token) return null

  const db = yield* Database
  const code = randomBytes(18).toString("base64url")
  const expires = (yield* Clock.currentTimeMillis) + 900000
  const values = { hash: sha256Base64Url(code), expires }
  yield* db.insert(telegramCodes).values({ owner, ...values }).onConflictDoUpdate({
    target: telegramCodes.owner,
    set: values
  })
  return { url: "https://t.me/" + username + "?start=" + code, expires }
})

/** @internal */
export const redeem = Effect.fn("Telegram.redeem")(
  function*(code: string, chat: { chatId: string; telegramUserId: string; name: string | null }) {
    const db = yield* Database
    const now = yield* Clock.currentTimeMillis
    return yield* db.transaction((tx) => Effect.gen(function*() {
      const [used] = yield* tx.delete(telegramCodes).where(
        and(eq(telegramCodes.hash, sha256Base64Url(code)), gt(telegramCodes.expires, now))
      ).returning()
      if (!used) return "refused" as const

      // A new pairing invalidates every app's thread for the old chat.
      const previous = yield* tx.delete(telegramLinks).where(
        or(eq(telegramLinks.owner, used.owner), eq(telegramLinks.chatId, chat.chatId))
      ).returning()
      for (const old of previous) yield* tx.update(channels).set({ disabled: now }).where(eq(channels.id, old.id))
      const [link] = yield* tx.insert(telegramLinks).values({ owner: used.owner, ...chat, linkedAt: now }).returning()
      yield* tx.insert(channels).values({
        id: link.id,
        owner: link.owner,
        label: "Telegram",
        kind: "telegram",
        destination: link.id,
        fingerprint: sha256Base64Url("telegram:" + link.id),
        verified: now,
        created: now
      })
      return "linked" as const
    }))
  }
)

/** @internal */
export const linked = Effect.fn("Telegram.linked")(function*(owner: string) {
  const db = yield* Database
  const [row] = yield* db.select().from(telegramLinks).where(eq(telegramLinks.owner, owner))
  return row
})

/** @internal */
export const sender = Effect.fn("Telegram.sender")(function*(chatId: string) {
  const db = yield* Database
  const [row] = yield* db.select().from(telegramLinks).where(eq(telegramLinks.chatId, chatId))
  return row
})

/** @internal */
export const unlink = Effect.fn("Telegram.unlink")(function*(owner: string, expectedChat?: string) {
  const db = yield* Database
  yield* db.transaction((tx) => Effect.gen(function*() {
    const [removed] = yield* tx.delete(telegramLinks).where(
      and(
        eq(telegramLinks.owner, owner),
        expectedChat === undefined ? undefined : eq(telegramLinks.chatId, expectedChat)
      )
    ).returning()
    if (removed) {
      yield* tx.update(channels).set({ disabled: yield* Clock.currentTimeMillis }).where(eq(channels.id, removed.id))
    }
    if (expectedChat !== undefined && !removed) return
    yield* tx.delete(telegramCodes).where(eq(telegramCodes.owner, owner))
  }))
})
