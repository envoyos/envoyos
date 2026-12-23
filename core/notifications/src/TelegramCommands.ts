/**
 * Route one linked private chat update to a single activated application job.
 * @stability unstable
 * @since 0.0.1
 */
import { installations } from "@envoyos/applications/Schema"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Database, type Transaction } from "@envoyos/database/Database"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { submitIn, TelegramProof } from "@envoyos/workflows/Installed"
import { and, eq, gt, isNotNull, sql } from "drizzle-orm"
import { Clock, Effect, Schema } from "effect"

import { channels, interactions, telegramLinks, updates } from "./Schema.ts"
import { activeChannel } from "./TelegramLinks.ts"

/**
 * The owner's Telegram link with an active channel, locked `FOR SHARE`, or `null`.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const linkStatus = Effect.fnUntraced(function*(tx: Transaction, owner: OwnerId) {
  const [current] = yield* tx.select({ link: telegramLinks.id, linkedAt: telegramLinks.linkedAt })
    .from(telegramLinks).innerJoin(channels, yield* activeChannel).where(eq(telegramLinks.owner, owner)).for("share")

  return current ?? null
})

const active = and(
  eq(installations.status, "active"),
  eq(installations.healthy, true),
  isNotNull(installations.credential)
)

/**
 * The `/app` commands of active, healthy apps that have a credential and both the `telegram.commands` and
 * `jobs.run` grants, ordered by slug.
 * @internal
 */
export const commands = Effect.gen(function*() {
  const db = yield* Database
  const rows = yield* db.select().from(installations).where(active).orderBy(installations.slug)

  return rows.flatMap((app) =>
    app.grants.includes("telegram.commands") && app.grants.includes("jobs.run")
      ? app.release.manifest.telegram?.map(({ command }) => "/app " + app.slug + " " + command) ?? []
      : []
  )
})

const envelope = Schema.Struct({ update_id: Schema.Int })
const photoMessage = Schema.Struct({
  message: Schema.Struct({
    photo: Schema.NonEmptyArray(Schema.Struct({
      file_id: Schema.NonEmptyString.check(Schema.isMaxLength(512)),
      width: Schema.Int,
      height: Schema.Int,
      file_size: Schema.optionalKey(Schema.Int)
    }))
  })
})
const keyboard = Schema.Struct({
  message: Schema.Struct({
    reply_to_message: Schema.Struct({
      reply_markup: Schema.Struct({
        inline_keyboard: Schema.Array(Schema.Array(Schema.Struct({ callback_data: Schema.String })))
      })
    })
  })
})

/**
 * The buttons of one message share a secret, so the first response consumes every choice. A choice token
 * appends its index after a period, outside the hashed secret.
 *
 * @internal
 */
export function interactionHash(token: string) {
  const [secret, choice] = token.split(".", 2)

  return sha256Base64Url(secret) + (choice === undefined ? "" : "." + choice)
}

/**
 * The reply token of the single respond button on the message a reply quotes, if any.
 * @internal
 */
export function replyToken(raw: Schema.Json) {
  if (!Schema.is(keyboard)(raw)) return

  const buttons = raw.message.reply_to_message.reply_markup.inline_keyboard.flat()
  if (buttons.length !== 1) return

  const [action, token, ...extra] = buttons[0].callback_data.split("\u001f")
  if (action === "respond" && !extra.length && token && /^[A-Za-z0-9_-]{43}$/.test(token)) return token
}

/**
 * Consume the update, interaction and job submission atomically. Never redirect an expired reply.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const route = Effect.fn("Telegram.route")(function*(event: {
  chat: string
  user: string
  raw: Schema.Json
  text: string
  token?: string | undefined
}) {
  if (!Schema.is(envelope)(event.raw) || event.text.length > 4096) return "invalid" as const

  const update = String(event.raw.update_id)
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const [match] = yield* tx.select({ link: telegramLinks }).from(telegramLinks).innerJoin(
      channels,
      yield* activeChannel
    ).where(and(
      eq(telegramLinks.chatId, event.chat),
      eq(telegramLinks.telegramUserId, event.user)
    )).for("share")

    const link = match?.link
    if (!link) return "unlinked" as const

    const [seen] = yield* tx.insert(updates).values({ id: update, at: now }).onConflictDoNothing().returning()

    if (!seen) return "duplicate" as const

    const direct = event.text.match(/^\/(?:app\s+)?([a-z][a-z0-9-]*)\s+([a-z][a-z0-9_-]*)(?:\s+([\s\S]*))?$/)
    const hash = event.token === undefined ? undefined : interactionHash(event.token)
    const consumed = hash
      ? yield* tx.delete(interactions).where(and(
        eq(interactions.link, link.id),
        sql`split_part(${interactions.hash}, '.', 1) = ${hash.split(".")[0]}`
      )).returning()
      : []
    const reply = consumed.find((row) => row.hash === hash && row.expires > now)

    if (event.token && !reply) return "expired" as const

    if (!reply && !direct) {
      const pending = yield* tx.select({ id: interactions.hash }).from(interactions).where(
        and(eq(interactions.link, link.id), gt(interactions.expires, now))
      ).limit(2)

      // Even a single pending action is not consent to forward unrelated chat text.
      return pending.length ? "choose" as const : "help" as const
    }

    const [app] = yield* tx.select().from(installations).where(and(
      active,
      reply ? eq(installations.id, reply.app) : eq(installations.slug, direct![1])
    )).for("share")

    if (!app?.grants.includes("telegram.commands") || !app.grants.includes("jobs.run")) return "denied" as const
    if (reply && (app.revision !== reply.revision || !app.grants.includes("notifications.send"))) {
      return "expired" as const
    }

    const command = reply?.command ?? direct![2]
    const definition = app.release.manifest.telegram?.find((item) => item.command === command)
    const job = app.release.manifest.jobs?.find((item) => item.name === definition?.job)

    if (!job?.capabilities?.includes("telegram.commands")) return "denied" as const

    const photo = Schema.is(photoMessage)(event.raw)
      ? event.raw.message.photo.reduce((best, size) =>
        size.width * size.height > best.width * best.height ? size : best
      )
      : undefined
    if (photo && (photo.file_size ?? 0) > 5_000_000) return "invalid" as const

    yield* submitIn(
      tx,
      app.id,
      link.owner,
      {
        job: job.name,
        version: job.version,
        key: "telegram:" + link.id + ":" + update,
        input: { command, text: reply ? event.text : direct![3] ?? "", ...(reply && { interaction: reply.dedupe }) }
      },
      undefined,
      TelegramProof.make({ link: link.id, ...(photo && { photo: photo.file_id }) })
    )

    return "queued" as const
  })).pipe(
    Effect.catchTag(
      "JobError",
      (error) => error.reason === "Busy" ? Effect.fail(error) : Effect.succeed("denied" as const)
    )
  )
})
