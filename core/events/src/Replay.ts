/**
 * Audited recovery, subscriber controls and retention of completed deliveries.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { control, replay } from "@envoyos/protocol/Events"
import { and, eq, inArray, lt, ne, notExists, or, sql } from "drizzle-orm"
import { Clock, Effect, Metric, Schema } from "effect"
import { deliveryPolicy, EventError, supports } from "./Events.ts"
import { audit, deliveries, outbox, receipts, subscribers } from "./Schema.ts"

/**
 * Locks the event to serialize replays. Rebuilding search can never reissue live or remote effects. A rebuild
 * fails `Conflict` while the previous rebuild delivery is still pending, claimed, retrying, uncertain or
 * quarantined.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const recover = Effect.fn("Events.recover")(
  function*(event: string, actor: string, request: typeof replay.Type) {
    if (!Schema.is(replay)(request)) return yield* new EventError({ reason: "Invalid" })
    const db = yield* Database
    const at = yield* Clock.currentTimeMillis
    const replayed = yield* db.transaction((tx) => Effect.gen(function*() {
      const [fact] = yield* tx.select().from(outbox).where(eq(outbox.id, event)).for("update")
      if (!fact) return yield* new EventError({ reason: "Missing" })
      const rows = yield* tx.select().from(deliveries).where(eq(deliveries.event, event)).for("update")
      const { action, reason, preview } = request
      const selected: Array<string> = []
      if (action === "rebuild") {
        const subscriber = request.subscriber ?? "search.rebuild"
        if (!supports(fact, subscriber) || !deliveryPolicy(subscriber)?.rebuild) {
          return yield* new EventError({ reason: "Invalid" })
        }
        const previous = rows.find((row) => row.subscriber === subscriber)
        if (previous && previous.state !== "completed" && previous.state !== "failed") {
          return yield* new EventError({ reason: "Conflict" })
        }
        selected.push(subscriber)
        if (!preview) {
          yield* tx.delete(receipts).where(and(eq(receipts.event, event), eq(receipts.subscriber, subscriber)))
          yield* tx.insert(deliveries).values({ event, subscriber, due: at }).onConflictDoUpdate({
            target: [deliveries.event, deliveries.subscriber],
            set: { state: "pending", due: at, failures: 0, error: null }
          })
        }
      } else {
        if (action !== "retry" && !request.subscriber) return yield* new EventError({ reason: "Invalid" })
        for (const row of rows) {
          const subscriber = row.subscriber
          if (request.subscriber && subscriber !== request.subscriber) continue
          if (action === "retry" ? row.state !== "failed" && row.state !== "quarantined" : row.state !== "unknown") {
            continue
          }
          if (!supports(fact, subscriber)) return yield* new EventError({ reason: "Invalid" })
          selected.push(subscriber)
          if (preview) continue
          if (action === "confirmed") {
            yield* tx.insert(receipts).values({ event, subscriber, completed: at }).onConflictDoNothing()
          }
          yield* tx.update(deliveries).set({
            state: action === "confirmed" ? "completed" : "pending",
            due: at,
            failures: 0,
            error: null
          }).where(and(eq(deliveries.event, event), eq(deliveries.subscriber, subscriber)))
        }
      }
      if (!preview && selected.length) {
        yield* tx.insert(audit).values(selected.map((subscriber) => ({ event, subscriber, actor, action, reason, at })))
      }
      return selected
    }))

    // Count after the commit, so a rolled-back replay is never counted.
    if (!request.preview && replayed.length) {
      yield* Metric.update(Metric.counter("platform_events_replayed"), replayed.length)
    }

    return replayed
  }
)

/**
 * Changes admission for future claims. Running attempts retain their generation.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const configure = Effect.fn("Events.configure")(
  function*(subscriber: string, actor: string, request: typeof control.Type) {
    if (!Schema.is(control)(request)) return yield* new EventError({ reason: "Invalid" })
    const db = yield* Database
    const at = yield* Clock.currentTimeMillis
    return yield* db.transaction((tx) => Effect.gen(function*() {
      const [updated] = yield* tx.update(subscribers).set({ mode: request.mode, capacity: request.capacity }).where(
        eq(subscribers.id, subscriber)
      ).returning()
      if (!updated) return yield* new EventError({ reason: "Missing" })
      yield* tx.insert(audit).values({
        actor,
        subscriber,
        action: updated.mode + ":" + updated.capacity,
        at,
        reason: request.reason
      })
      return updated
    }))
  }
)

/**
 * Prunes up to 100 events after the last delivery and the deduplication window. Unresolved records stay.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const prune = Effect.fn("Events.prune")(function*(days: number, apply: boolean) {
  if (!Number.isInteger(days) || days < 1 || days > 3650) return yield* new EventError({ reason: "Invalid" })
  const db = yield* Database
  const before = (yield* Clock.currentTimeMillis) - days * 86400000
  return yield* db.transaction((tx) => Effect.gen(function*() {
    const rows = yield* tx.select({ id: outbox.id }).from(outbox).where(
      and(
        lt(outbox.occurred, before),
        notExists(
          tx.select({ one: sql`1` }).from(deliveries).where(
            and(
              eq(deliveries.event, outbox.id),
              or(ne(deliveries.state, "completed"), sql`${deliveries.due}>=${before}`)
            )
          )
        )
      )
    ).orderBy(outbox.occurred).limit(100).for("update", { skipLocked: true })
    const ids = rows.map((r) => r.id)
    if (apply && ids.length) yield* tx.delete(outbox).where(inArray(outbox.id, ids))
    return ids
  }))
})
