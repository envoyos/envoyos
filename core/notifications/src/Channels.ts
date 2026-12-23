/**
 * Pair verified destinations with the owner. Destination details stay in the vault.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { CurrentTransaction, Database } from "@envoyos/database/Database"
import { audit, CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import { Credentials } from "@envoyos/identity/Credentials"
import { vault } from "@envoyos/identity/Schema"
import { DestinationRegistration } from "@envoyos/protocol/Notifications"
import { Forbidden, FreshSignInRequired, Invalid, Missing, RateLimited } from "@envoyos/sdk/Errors"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { and, eq, gt, isNull, lt, sql } from "drizzle-orm"
import { Effect, Redacted, Schema } from "effect"
import { randomInt, randomUUID } from "node:crypto"

import { NotificationsConfig } from "./NotificationsConfig.ts"
import { channels, telegramCodes, telegramLinks } from "./Schema.ts"
import { currentBot } from "./TelegramLinks.ts"
import { deliver } from "./Transport.ts"

/**
 * One-use numerical proof with at most five attempts.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const code = () => String(randomInt(100000000)).padStart(8, "0")

/**
 * Channel summaries omit addresses, endpoints, code digests and key material.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const list = Effect.fn("Notifications.channels")(function*(owner: OwnerId) {
  const db = yield* Database

  return yield* db.select({
    id: channels.id,
    label: channels.label,
    kind: channels.kind,
    origin: channels.origin,
    device: channels.device,
    created: channels.created,
    verified: sql<
      number | null
    >`case when ${channels.kind} = 'telegram' and not (${yield* currentBot}) then null else ${channels.verified} end`
      .mapWith(channels.verified),
    disabled: channels.disabled
  }).from(channels).where(eq(channels.owner, owner)).orderBy(channels.created)
})

/**
 * Adds a destination or restarts verification. Only a fresh owner session can change delivery targets: a stale one
 * fails `FreshSignInRequired`. Registering the same destination again within a minute fails `RateLimited`. Run it in a
 * transaction and run the effect it returns after that transaction commits: the effect sends the verification code,
 * so a rolled-back registration sends nothing. When the send fails, register the destination again after the minute.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const register = Effect.fn("Notifications.register")(
  function*(input: typeof DestinationRegistration.Type, origin: string) {
    const tx = yield* CurrentTransaction
    const actor = yield* CurrentActor
    const { now } = yield* RequestContext

    if (actor?.kind !== "owner") return yield* new Forbidden()
    if (!actor.fresh) return yield* new FreshSignInRequired()
    if (!Schema.is(DestinationRegistration)(input)) return yield* new Invalid()

    const owner = actor.id
    const target = input.destination
    const push = target.kind === "push"
    const fingerprint = sha256Base64Url(JSON.stringify(push ? [origin, target.device] : target))

    const [previous] = yield* tx.select().from(channels).where(
      and(eq(channels.owner, owner), eq(channels.fingerprint, fingerprint))
    ).for("update")

    if (previous && previous.created + 60000 > now) {
      return yield* new RateLimited({ retryAfter: Math.ceil((previous.created + 60000 - now) / 1000) })
    }

    const id = previous?.id ?? randomUUID()
    const challenge = code()

    const credentials = yield* Credentials
    const credential = yield* credentials.store(
      "notifications",
      "destination",
      Redacted.make(JSON.stringify(target))
    )

    const details = {
      owner,
      label: input.label,
      kind: target.kind,
      credential,
      fingerprint,
      origin: push ? origin : null,
      device: push ? target.device : null,
      created: now,
      verified: push ? now : null,
      disabled: null,
      code: push ? null : sha256Base64Url(id + challenge),
      expires: push ? null : now + 600000,
      attempts: 0
    }

    if (previous) {
      yield* tx.update(channels).set(details).where(eq(channels.id, id))

      if (previous.credential) yield* tx.delete(vault).where(eq(vault.id, previous.credential))
    } else yield* tx.insert(channels).values({ id, ...details })

    yield* audit("notification.register", id)

    return Effect.gen(function*() {
      if (push) return { id, verification: "verified" as const }

      const { name } = yield* NotificationsConfig
      const { outcome } = yield* deliver(target, {
        text: "Verify this destination for " + name + " with code " + challenge + ". It expires in 10 minutes."
      }, credential)

      return { id, verification: outcome }
    })
  }
)

/**
 * Returns false on an incorrect proof so the transaction commits its failed-attempt counter. A channel that is not
 * awaiting verification fails `Missing`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const verify = Effect.fn("Notifications.verify")(function*(id: string, proof: string) {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor
  const { now } = yield* RequestContext

  if (actor?.kind !== "owner") return yield* new Forbidden()
  if (!actor.fresh) return yield* new FreshSignInRequired()

  const [row] = yield* tx.select().from(channels).where(
    and(
      eq(channels.id, id),
      eq(channels.owner, actor.id),
      isNull(channels.verified),
      isNull(channels.disabled),
      gt(channels.expires, now),
      lt(channels.attempts, 5)
    )
  ).for("update")

  if (!row) return yield* new Missing()

  const verified = sha256Base64Url(id + proof) === row.code

  yield* tx.update(channels).set(verified ? { code: null, verified: now } : { attempts: row.attempts + 1 })
    .where(eq(channels.id, id))

  yield* audit("notification.verify", id, verified ? "allow" : "deny")

  return { verified }
})

/**
 * Revokes the address and deletes the associated vault record. Pending sends recheck eligibility.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const disable = Effect.fn("Notifications.disable")(function*(id: string) {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor
  const { now } = yield* RequestContext

  if (actor?.kind !== "owner") return yield* new Forbidden()
  if (!actor.fresh) return yield* new FreshSignInRequired()

  const [row] = yield* tx.update(channels).set({ disabled: now, code: null }).where(
    and(eq(channels.owner, actor.id), eq(channels.id, id), isNull(channels.disabled))
  ).returning()

  // The channel is disabled first, so erasing its target satisfies `channels_target` when the reference clears.
  if (row?.link) {
    yield* tx.delete(telegramLinks).where(eq(telegramLinks.id, row.link))
    yield* tx.delete(telegramCodes).where(eq(telegramCodes.owner, row.owner))
  } else if (row?.credential) yield* tx.delete(vault).where(eq(vault.id, row.credential))

  yield* audit("notification.disable", id)

  return { id }
})
