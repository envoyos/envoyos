/**
 * Lease notification batches and reconcile device receipts without retrying an uncertain send.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { Credentials } from "@envoyos/identity/Credentials"
import { vault } from "@envoyos/identity/Schema"
import { destination } from "@envoyos/protocol/Notifications"
import { and, eq, inArray, isNull, lte, sql } from "drizzle-orm"
import { Clock, Config, Effect, Redacted, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { expireInvites } from "./Invitations.ts"
import { due, resolve } from "./Preferences.ts"
import { channels, deliveries, occurrences, receipts, telegramLinks } from "./Schema.ts"
import { deliver, type Result } from "./Transport.ts"

const decode = Schema.decodeUnknownEffect(Schema.fromJsonString(destination))

const ready = (now: number) => and(eq(deliveries.state, "pending"), lte(deliveries.due, now))

const claim = Effect.fnUntraced(function*(id: string) {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const [channel] = yield* tx.select().from(channels).where(eq(channels.id, id)).for("update", { skipLocked: true })

    if (!channel) return

    const candidates = yield* tx.select({ delivery: deliveries, source: occurrences }).from(deliveries)
      .innerJoin(occurrences, eq(occurrences.id, deliveries.occurrence))
      .where(and(eq(deliveries.channel, id), ready(now)))
      .orderBy(deliveries.due, deliveries.id).limit(100).for("update", { of: deliveries, skipLocked: true })

    const selected: Array<string> = []

    for (const { delivery, source } of candidates) {
      const rule = yield* resolve(tx, channel.owner, source.content)
      const when = channel.verified === null || channel.disabled !== null || source.owner !== channel.owner ||
          source.at < channel.created
        ? null :
        due(rule, channel.kind, source.content.urgency, source.at, now)

      if (when === null || when > now) {
        yield* tx.update(deliveries).set({
          state: when === null ? "muted" : "pending",
          due: when ?? now,
          updated: now
        }).where(eq(deliveries.id, delivery.id))

        continue
      }

      if (!rule.digest && selected.length) continue

      selected.push(delivery.id)

      if (!rule.digest) break
    }

    if (!selected.length) return

    const batch = randomUUID()

    yield* tx.insert(receipts).values({ batch, channel: id, started: now, total: selected.length, outcome: "sending" })

    yield* tx.update(deliveries).set({
      state: "sending",
      batch,
      updated: now,
      due: now + 30000,
      attempts: sql`${deliveries.attempts}+1`
    }).where(inArray(deliveries.id, selected))

    return { batch, channel, total: selected.length }
  }))
})

const sendBatch = Effect.fn("Notifications.sendBatch")(function*(id: string) {
  const claimed = yield* claim(id)

  if (!claimed) return

  const db = yield* Database
  const credentials = yield* Credentials
  const { batch, channel, total } = claimed

  const result: Result = yield* db.transaction((tx) => Effect.gen(function*() {
    const now = yield* Clock.currentTimeMillis
    const [current] = yield* tx.select().from(channels).where(and(
      eq(channels.id, id),
      eq(channels.destination, channel.destination),
      isNull(channels.disabled)
    )).for("share")

    if (!current) return { outcome: "rejected", status: null } as const

    const domain = yield* Config.String("OS_DOMAIN").pipe(Config.orElse(() => Config.String("DOMAIN"))).pipe(
      Config.withDefault("os.localhost")
    )
    const port = yield* Config.Port("HTTPS_PORT").pipe(Config.withDefault(443))
    const host = "https://api." + domain + (port === 443 ? "" : ":" + port)
    const actor = { kind: "owner", id: current.owner, fresh: false } as const

    if (current.kind === "telegram") {
      const [link] = yield* tx.select().from(telegramLinks).where(
        and(eq(telegramLinks.id, current.destination), eq(telegramLinks.owner, current.owner))
      )
      if (!link) return { outcome: "rejected", status: null } as const
      return yield* deliver(
        { kind: "telegram", chat: link.chatId.split("/")[0] },
        {
          text: total === 1
            ? "You have a new workspace notification."
            : "You have " + total + " new workspace notifications.",
          link: host.replace("https://api.", "https://console.") + "/inbox"
        },
        batch
      )
    }
    return yield* credentials.use(
      { tx, actor, apps: [], now, traceId: batch, origin: host },
      current.destination,
      "notifications",
      "destination",
      Effect.fnUntraced(function*(value) {
        const target = yield* decode(Redacted.value(value))
        const text = total === 1
          ? "You have a new Personal OS notification."
          : "You have " + total + " new Personal OS notifications."

        return yield* deliver(target, { text, link: host + "/system/notifications" }, batch)
      })
    )
  })).pipe(
    Effect.catchTag(
      ["Unauthorized", "VaultError", "SchemaError"],
      () => Effect.succeed({ outcome: "failed", status: null } as const)
    )
  )

  const updated = yield* Clock.currentTimeMillis

  yield* db.transaction((tx) => Effect.gen(function*() {
    const rows = yield* tx.update(deliveries).set({
      state: result.outcome === "pending"
        ? sql`case when ${deliveries.attempts} >= 3 then 'failed' else 'pending' end`
        : result.outcome,
      status: result.status,
      due: updated + 60000,
      updated
    }).where(and(eq(deliveries.batch, batch), eq(deliveries.state, "sending"))).returning({ id: deliveries.id })

    if (!rows.length) return

    yield* tx.update(receipts).set({ finished: updated, outcome: result.outcome, status: result.status }).where(
      eq(receipts.batch, batch)
    )

    if (channel.kind === "push" && (result.status === 404 || result.status === 410)) {
      yield* tx.update(channels).set({ disabled: updated }).where(
        and(eq(channels.id, id), eq(channels.destination, channel.destination))
      )

      yield* tx.delete(vault).where(eq(vault.id, channel.destination))
    }
  }))
})

/**
 * Runs one bounded pass. A process lost after a send leaves an uncertain receipt for review.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const tick = Effect.gen(function*() {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis

  yield* db.transaction((tx) => Effect.gen(function*() {
    yield* expireInvites(tx, now)

    const lost = yield* tx.update(deliveries).set({ state: "unknown", updated: now })
      .where(and(eq(deliveries.state, "sending"), lte(deliveries.due, now))).returning({ batch: deliveries.batch })
    const batches = lost.flatMap((row) => row.batch ? [row.batch] : [])

    if (batches.length) {
      yield* tx.update(receipts).set({ outcome: "unknown", finished: now }).where(inArray(receipts.batch, batches))
    }
  }))

  const destinations = yield* db.selectDistinct({ id: deliveries.channel }).from(deliveries)
    .where(ready(now)).orderBy(deliveries.channel).limit(16)

  yield* Effect.forEach(destinations, ({ id }) =>
    sendBatch(id).pipe(
      Effect.catch(() => Effect.logWarning("Notification channel unavailable"))
    ), { concurrency: 4, discard: true })
}).pipe(Effect.withSpan("Notifications.tick"))
