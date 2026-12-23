/**
 * Bounded claims, fenced acknowledgements and crash recovery.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database, type Transaction } from "@envoyos/database/Database"
import * as Scheduler from "@envoyos/database/Scheduler"
import { attemptSpan } from "@envoyos/database/TraceContext"
import { and, count, eq, gt, inArray, lte, min, sql } from "drizzle-orm"
import { Cause, Clock, Effect, Exit, Metric, Queue, Random } from "effect"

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
    // A key-share lock from a concurrent receipt or attempt insert must not hide the policy, so take a no-key lock.
    const [policy] = yield* tx.select().from(subscribers).where(eq(subscribers.id, subscriber)).for("no key update", {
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
 * An adapter reports uncertainty when the provider may have committed a write. `deferred` means the subscriber cannot
 * take the event yet, such as an app at capacity or with its worker stopped. It retries like `retry`, backing off to
 * about a minute, but never uses up the delivery's retries, so a slow subscriber never fails the delivery.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Result = "completed" | "unknown" | "retry" | "deferred" | "quarantined"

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
  const state = result === "deferred" ? "retry" : result === "retry" && failures > claim.retries ? "failed" : result
  const error = result === "completed"
    ? null
    : result === "unknown"
    ? "VerifyProviderOutcome"
    : result === "quarantined"
    ? "CheckContractVersion"
    : result === "deferred"
    ? "SubscriberBusy"
    : "SubscriberFailed"
  // Each claim bumps the generation, so a deferred delivery backs off with every attempt as a failing one does.
  const exponent = result === "deferred" ? claim.generation : failures
  const due = state === "retry"
    ? now + Math.floor((1 + (yield* Random.next)) * Math.min(60000, 500 * 2 ** exponent))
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

// Claims one pass may take before it yields its scheduler permit to other tasks.
const passClaims = 256

/**
 * Drains up to 256 claims for `subscriber`, keeping up to its `capacity` in flight: each finished claim frees a slot
 * that the next reservation fills, so one slow consumer call never holds back the claims behind it. Each claim runs on
 * its own, so a failure or defect retries only that claim. Returns `Worked` after any claim, or the earliest due
 * delivery the subscriber may take next. A paused subscriber has no due time.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const deliver = Effect.fnUntraced(function*(subscriber: string, consume: Consumer) {
  const finished = yield* Queue.unbounded<Exit.Exit<boolean, unknown>>()

  const run = (claim: Claim) =>
    Effect.gen(function*() {
      const result = supports(claim.event, subscriber)
        ? yield* consume(claim, subscriber + ":" + claim.event.id).pipe(
          Effect.timeout("20 seconds"),
          // A defect retries this claim only. Shutdown still interrupts the pass.
          Effect.catchCause((cause) =>
            Cause.hasInterruptsOnly(cause)
              ? Effect.failCause(cause)
              : Effect.logWarning("Event delivery failed", cause).pipe(Effect.as<Result>("retry"))
          )
        )
        : "quarantined"
      yield* Effect.annotateCurrentSpan({ subscriber, outcome: result })

      // A failed acknowledgement leaves the claim to expire and retry. It must not end the other claims of the pass.
      return yield* acknowledge(claim, result).pipe(
        Effect.catchCause((cause) =>
          Cause.hasInterruptsOnly(cause)
            ? Effect.failCause(cause)
            : Effect.logWarning("Event acknowledgement failed", cause).pipe(Effect.as(false))
        )
      )
    }).pipe(
      attemptSpan("Events.deliver", claim.event.originatingSpan, claim.event.app, claim.generation, {
        eventId: claim.event.id
      }),
      Effect.exit,
      Effect.flatMap((exit) => Queue.offer(finished, exit)),
      Effect.forkChild
    )

  let claimed = 0
  let running = 0

  // The database counts claims in flight, so a reservation after a finished claim takes only the freed slots.
  for (;;) {
    if (claimed < passClaims) {
      const claims = yield* reserve(subscriber)

      for (const claim of claims) yield* run(claim)

      claimed += claims.length
      running += claims.length
    }

    if (!running) break

    for (const exit of yield* Queue.takeAll(finished)) {
      running--
      if (Exit.isFailure(exit)) return yield* Effect.failCause(exit.cause)
    }
  }

  if (claimed) return Scheduler.Outcome.Worked()

  const db = yield* Database
  const [policy] = yield* db.select({ mode: subscribers.mode }).from(subscribers).where(eq(subscribers.id, subscriber))
  if (!policy || policy.mode === "paused") return Scheduler.Outcome.Idle({ next: undefined })

  const [next] = yield* db.select({ due: min(deliveries.due) }).from(deliveries).where(and(
    eq(deliveries.subscriber, subscriber),
    policy.mode === "draining"
      ? sql`${deliveries.state} = 'claimed'`
      : sql`${deliveries.state} in ('pending', 'retry', 'claimed')`
  ))

  return Scheduler.idleUntil(next.due)
})
