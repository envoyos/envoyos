/**
 * Retention targets for notification history, provider receipts and expired Telegram and invitation proofs.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database, type Transaction } from "@envoyos/database/Database"
import type { Prune } from "@envoyos/database/Retention"
import { invitations } from "@envoyos/identity/access/Schema"
import { vault } from "@envoyos/identity/Schema"
import { and, eq, inArray, isNotNull, lt, notExists, or } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Effect } from "effect"
import type { SqlError } from "effect/sql/SqlError"

import { challenges, deliveries, inbox, interactions, occurrences, receipts, telegramCodes, updates } from "./Schema.ts"

/**
 * Deletes occurrences recorded before `before` with their deliveries. An occurrence stays while any of its deliveries
 * is pending or sending, so a scheduled digest or an in-flight send keeps its source. The inbox item stays.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const pruneOccurrences: Prune<EffectDrizzleQueryError> = Effect.fn("Notifications.pruneOccurrences")(
  function*(before, limit) {
    const db = yield* Database

    const removed = yield* db.delete(occurrences).where(inArray(
      occurrences.id,
      db.select({ id: occurrences.id }).from(occurrences).where(and(
        lt(occurrences.at, before),
        notExists(
          db.select({ id: deliveries.id }).from(deliveries).where(and(
            eq(deliveries.occurrence, occurrences.id),
            inArray(deliveries.state, ["pending", "sending"])
          ))
        )
      )).orderBy(occurrences.at).limit(limit).for("update", { skipLocked: true })
    )).returning({ id: occurrences.id })

    return removed.length
  }
)

/**
 * Deletes provider receipts for batches that finished before `before`. A batch still sending has no finish time and
 * stays. Deliveries keep their own outcome and lose the batch reference.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const pruneReceipts: Prune<EffectDrizzleQueryError> = Effect.fn("Notifications.pruneReceipts")(
  function*(before, limit) {
    const db = yield* Database

    const removed = yield* db.delete(receipts).where(inArray(
      receipts.batch,
      db.select({ batch: receipts.batch }).from(receipts).where(lt(receipts.finished, before))
        .orderBy(receipts.finished).limit(limit).for("update", { skipLocked: true })
    )).returning({ batch: receipts.batch })

    return removed.length
  }
)

const pruneInteractions = Effect.fnUntraced(function*(tx: Transaction, before: number, limit: number) {
  const removed = yield* tx.delete(interactions).where(inArray(
    interactions.hash,
    tx.select({ hash: interactions.hash }).from(interactions).where(lt(interactions.expires, before))
      .orderBy(interactions.expires).limit(limit).for("update", { skipLocked: true })
  )).returning({ hash: interactions.hash })

  return removed.length
})

const pruneCodes = Effect.fnUntraced(function*(tx: Transaction, before: number, limit: number) {
  const removed = yield* tx.delete(telegramCodes).where(inArray(
    telegramCodes.owner,
    tx.select({ owner: telegramCodes.owner }).from(telegramCodes).where(lt(telegramCodes.expires, before))
      .orderBy(telegramCodes.expires).limit(limit).for("update", { skipLocked: true })
  )).returning({ owner: telegramCodes.owner })

  return removed.length
})

// `challenges.expires` times only the current code and starts at 0. The mailed link lives until the invitation's
// redemption window closes, so that window is the clock.
const pruneChallenges = Effect.fnUntraced(function*(tx: Transaction, before: number, limit: number) {
  const ended = yield* tx.select({ id: challenges.invitation, destination: challenges.destination })
    .from(challenges)
    .innerJoin(invitations, eq(invitations.id, challenges.invitation))
    .where(or(lt(invitations.redeemUntil, before), lt(invitations.expires, before)))
    .limit(limit)
    .for("update", { of: challenges, skipLocked: true })

  if (!ended.length) return 0

  // The challenge references the vault record, so it goes first.
  yield* tx.delete(challenges).where(inArray(challenges.invitation, ended.map((row) => row.id)))

  const secrets = ended.flatMap((row) => row.destination ? [row.destination] : [])
  if (secrets.length) yield* tx.delete(vault).where(inArray(vault.id, secrets))

  return ended.length
})

/**
 * Deletes Telegram reply tokens, Telegram pairing codes and guest email challenges that expired before `before`. An
 * unclaimed challenge's encrypted address is erased with it.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const pruneExpired: Prune<EffectDrizzleQueryError | SqlError> = Effect.fn("Notifications.pruneExpired")(
  function*(before, limit) {
    const db = yield* Database

    return yield* db.transaction((tx) =>
      Effect.gen(function*() {
        let removed = 0

        for (const prune of [pruneInteractions, pruneCodes, pruneChallenges]) {
          if (removed >= limit) break

          removed += yield* prune(tx, before, limit - removed)
        }

        return removed
      })
    )
  }
)

/**
 * Deletes Telegram update IDs received before `before`. Telegram stops retrying an update within a day, so a short
 * window still rejects every redelivery.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const pruneUpdates: Prune<EffectDrizzleQueryError> = Effect.fn("Notifications.pruneUpdates")(
  function*(before, limit) {
    const db = yield* Database

    const removed = yield* db.delete(updates).where(inArray(
      updates.id,
      db.select({ id: updates.id }).from(updates).where(lt(updates.at, before))
        .orderBy(updates.at).limit(limit).for("update", { skipLocked: true })
    )).returning({ id: updates.id })

    return removed.length
  }
)

/**
 * Deletes inbox items the owner read and that last changed before `before`, once no occurrence names them. An unread
 * item stays whatever its age. A new notification for a removed group starts a new item.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const pruneInbox: Prune<EffectDrizzleQueryError> = Effect.fn("Notifications.pruneInbox")(
  function*(before, limit) {
    const db = yield* Database

    const removed = yield* db.delete(inbox).where(inArray(
      inbox.id,
      db.select({ id: inbox.id }).from(inbox).where(and(
        isNotNull(inbox.read),
        lt(inbox.updated, before),
        notExists(db.select({ id: occurrences.id }).from(occurrences).where(eq(occurrences.item, inbox.id)))
      )).orderBy(inbox.updated).limit(limit).for("update", { skipLocked: true })
    )).returning({ id: inbox.id })

    return removed.length
  }
)
