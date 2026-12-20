/**
 * Bounded claims, fenced acknowledgements and crash recovery.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database, type Transaction } from "@envoyos/database/Database"
import { attemptSpan } from "@envoyos/database/TraceContext"
import { and, count, eq, gt, inArray, lte, min } from "drizzle-orm"
import { Cause, Clock, Effect, Metric, Random } from "effect"
import { type Envelope, supports } from "./Events.ts"
import { attempts, deliveries, outbox, receipts, subscribers } from "./Schema.ts"

const key = (event: string, subscriber: string) =>
  and(eq(deliveries.event, event), eq(deliveries.subscriber, subscriber))

/**
 * Claims are valid only while the stored generation and lease still match.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Claim {
  readonly event: Envelope
  readonly subscriber: string
  readonly generation: number
  readonly failures: number
  readonly retries: number
  readonly started: number
}

const active = (claim: Claim, now: number) =>
  and(
    key(claim.event.id, claim.subscriber),
    eq(deliveries.generation, claim.generation),
    eq(deliveries.state, "claimed"),
    gt(deliveries.due, now)
  )

/**
 * Serializes capacity decisions per subscriber and releases locks before invoking consumers.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const reserve = Effect.fn("Events.reserve")(function*(subscriber: string) {
  const db = yield* Database
  return yield* db.transaction((tx) => Effect.gen(function*() {
    const now = yield* Clock.currentTimeMillis
    const [policy] = yield* tx.select().from(subscribers).where(eq(subscribers.id, subscriber)).for("update", {
      skipLocked: true
    })
    const claims: Array<Claim> = []
    if (!policy || policy.mode === "paused") return claims

    // Draining starts no attempts. It only parks expired claims as retries for when the subscriber resumes.
    const draining = policy.mode === "draining"
    const [busy] = yield* tx.select({ total: count() }).from(deliveries).where(
      and(eq(deliveries.subscriber, subscriber), eq(deliveries.state, "claimed"), gt(deliveries.due, now))
    )
    if (!draining && busy.total >= policy.capacity) return claims

    const rows = yield* tx.select({ event: outbox, item: deliveries }).from(deliveries).innerJoin(
      outbox,
      eq(deliveries.event, outbox.id)
    ).where(
      and(
        eq(deliveries.subscriber, subscriber),
        draining ? eq(deliveries.state, "claimed") : inArray(deliveries.state, ["pending", "retry", "claimed"]),
        lte(deliveries.due, now)
      )
    ).orderBy(deliveries.due, deliveries.event).limit(draining ? policy.capacity : policy.capacity - busy.total).for(
      "update",
      { of: deliveries, skipLocked: true }
    )
    for (const { event, item } of rows) {
      if (draining) {
        yield* tx.update(attempts).set({ outcome: "expired" }).where(
          and(
            eq(attempts.event, event.id),
            eq(attempts.subscriber, subscriber),
            eq(attempts.generation, item.generation)
          )
        )
        yield* tx.update(deliveries).set({ state: "retry", due: now }).where(key(event.id, subscriber))
        continue
      }

      const generation = item.generation + 1
      // Every consumer deduplicates by event ID, so an expired claim is always safe to retry.
      if (item.state === "claimed") {
        yield* tx.update(attempts).set({ outcome: "expired" }).where(
          and(
            eq(attempts.event, event.id),
            eq(attempts.subscriber, subscriber),
            eq(attempts.generation, item.generation)
          )
        )
      }
      yield* tx.update(deliveries).set({ state: "claimed", generation, due: now + 30000 }).where(
        key(event.id, subscriber)
      )
      yield* tx.insert(attempts).values({ event: event.id, subscriber, generation, started: now, outcome: "claimed" })
      claims.push({ event, subscriber, generation, started: now, retries: policy.retries, failures: item.failures })
    }
    return claims
  }))
})

/**
 * An adapter reports uncertainty when the provider may have committed a write.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Result = "completed" | "unknown" | "retry" | "quarantined"

/**
 * Rejects stale completions and stores only a safe, actionable failure code.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const acknowledge = Effect.fn("Events.acknowledge")(function*(claim: Claim, result: Result) {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis
  const failures = claim.failures + Number(result === "retry")
  const state = result === "retry" && failures > claim.retries ? "failed" : result
  const error = result === "completed"
    ? null
    : result === "unknown"
    ? "VerifyProviderOutcome"
    : result === "quarantined"
    ? "CheckContractVersion"
    : "SubscriberFailed"
  const due = state === "retry"
    ? now + Math.floor((1 + (yield* Random.next)) * Math.min(60000, 500 * 2 ** failures))
    : now
  const acknowledged = yield* db.transaction((tx) => Effect.gen(function*() {
    const changed = yield* tx.update(deliveries).set({ state, failures, error, due }).where(active(claim, now))
      .returning({ event: deliveries.event })
    if (!changed.length) return false

    yield* tx.update(attempts).set({ outcome: state, error }).where(
      and(
        eq(attempts.event, claim.event.id),
        eq(attempts.subscriber, claim.subscriber),
        eq(attempts.generation, claim.generation)
      )
    )
    return true
  }))
  if (!acknowledged) return false

  // Metrics follow the commit, so a rolled-back acknowledgement is never counted.
  yield* Metric.update(
    result === "completed" ? Metric.counter("platform_events_delivered") : Metric.counter("platform_events_failures"),
    1
  )
  yield* Metric.update(Metric.gauge("platform_events_last_delivery_ms"), now - claim.started)

  return true
})

/**
 * Commits a local change and its receipt together. A crash before acknowledgement reuses the receipt.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const record = Effect.fn("Events.record")(
  function*<E, R>(claim: Claim, write: (tx: Transaction) => Effect.Effect<unknown, E, R>) {
    const db = yield* Database
    return yield* db.transaction((tx) => Effect.gen(function*() {
      const now = yield* Clock.currentTimeMillis
      const [current] = yield* tx.select().from(deliveries).where(active(claim, now)).for("update")
      if (!current) return
      const inserted = yield* tx.insert(receipts).values({
        event: current.event,
        subscriber: current.subscriber,
        completed: now
      }).onConflictDoNothing().returning({ event: receipts.event })
      if (inserted.length) yield* write(tx)
    }))
  }
)

/**
 * Remote effects must use the stable key across attempts and report uncertain writes.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Consumer = (claim: Claim, idempotencyKey: string) => Effect.Effect<Result, unknown, Database>

/**
 * Drains one bounded batch without delaying unrelated subscribers on a failed delivery.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const dispatch = Effect.fn("Events.dispatch")(function*(consumers: ReadonlyMap<string, Consumer>) {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis
  const [published] = yield* db.select({ total: count() }).from(outbox).where(gt(outbox.occurred, now - 60000))
  yield* Metric.update(Metric.gauge("platform_events_published_last_minute"), published.total)
  const [summary] = yield* db.select({ total: count(), oldest: min(outbox.occurred) }).from(deliveries).innerJoin(
    outbox,
    eq(deliveries.event, outbox.id)
  ).where(inArray(deliveries.state, ["pending", "claimed", "retry"]))
  yield* Metric.update(Metric.gauge("platform_events_backlog"), summary.total)
  yield* Metric.update(
    Metric.gauge("platform_events_oldest_ms"),
    summary.oldest ? Math.max(0, now - summary.oldest) : 0
  )
  if (summary.total === 0) return false

  const counts = yield* Effect.forEach(consumers, ([id, consume]) => Effect.gen(function*() {
    const claims = yield* reserve(id)
    yield* Effect.forEach(claims, (claim) =>
      Effect.gen(function*() {
        const result = supports(claim.event, id)
          ? yield* consume(claim, id + ":" + claim.event.id).pipe(
            Effect.timeout("20 seconds"),
            // A defect retries this claim only. Shutdown still interrupts the pass.
            Effect.catchCause((cause) =>
              Cause.hasInterruptsOnly(cause)
                ? Effect.failCause(cause)
                : Effect.logWarning("Event delivery failed", cause).pipe(Effect.as<Result>("retry"))
            )
          )
          : "quarantined"
        yield* Effect.annotateCurrentSpan({ subscriber: id, outcome: result })
        yield* acknowledge(claim, result)
      }).pipe(
        attemptSpan("Events.deliver", claim.event.originatingSpan, claim.event.app, claim.generation, {
          eventId: claim.event.id
        })
      ), {
      concurrency: Math.min(64, Math.max(1, claims.length)),
      discard: true
    })
    return claims.length
  }), { concurrency: 3 })

  return counts.some((count) => count > 0)
})
