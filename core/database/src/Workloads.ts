/**
 * Records scheduled and workflow attempts without storing application payloads.
 *
 * @stability experimental
 * @since 0.0.1
 */
import { and, eq, inArray, lt, ne } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Cause, Clock, Effect, Exit, Schedule } from "effect"
import { randomUUID } from "node:crypto"

import { Database } from "./Database.ts"
import type { Prune } from "./Retention.ts"
import { attempts, pausedSchedules } from "./schema/Workloads.ts"

/**
 * Skip future ticks of a paused schedule without interrupting work in progress.
 *
 * @category operations
 * @stability experimental
 * @since 0.0.1
 */
export const scheduled = Effect.fnUntraced(function*<E, R>(app: string, name: string, body: Effect.Effect<void, E, R>) {
  const db = yield* Database
  const [paused] = yield* db.select().from(pausedSchedules).where(and(
    eq(pausedSchedules.app, app),
    eq(pausedSchedules.name, name)
  ))
  if (!paused) yield* recordAttempt(app, name, "schedule", body)
})

/**
 * Keep a lease for each attempt so a terminated worker leaves a bounded record.
 *
 * @category operations
 * @stability experimental
 * @since 0.0.1
 */
export const recordAttempt = Effect.fnUntraced(function*<A, E, R>(
  app: string,
  name: string,
  kind: "schedule" | "workflow",
  body: Effect.Effect<A, E, R>
) {
  const db = yield* Database
  const id = randomUUID()
  const startedAt = yield* Clock.currentTimeMillis
  const trace = yield* Effect.currentSpan.pipe(
    Effect.match({ onFailure: () => null, onSuccess: (span) => span.sampled ? span.traceId : null })
  )
  const active = and(eq(attempts.id, id), eq(attempts.status, "running"))
  const heartbeat = Effect.gen(function*() {
    yield* db.update(attempts).set({ heartbeat: yield* Clock.currentTimeMillis }).where(active)
  }).pipe(Effect.catchCause((cause) => Effect.logError("Workload heartbeat failed", cause)))

  return yield* Effect.acquireUseRelease(
    db.insert(attempts).values({ id, app, name, kind, trace, startedAt, status: "running", heartbeat: startedAt }),
    () => Effect.scoped(Effect.gen(function*() {
      yield* heartbeat.pipe(Effect.schedule(Schedule.spaced("1 minute")), Effect.forkScoped)
      return yield* body
    })),
    (_, exit) =>
      Effect.gen(function*() {
        const finishedAt = yield* Clock.currentTimeMillis
        const status = Exit.isSuccess(exit)
          ? "completed"
          : Cause.hasInterruptsOnly(exit.cause)
          ? "interrupted"
          : "failed"
        yield* db.update(attempts).set({ status, finishedAt }).where(eq(attempts.id, id))
      }).pipe(Effect.catchCause((cause) => Effect.logError("Workload outcome write failed", cause)))
  )
})

/**
 * Mark attempts whose worker stopped sending heartbeats for five minutes as interrupted.
 *
 * @category operations
 * @stability experimental
 * @since 0.0.1
 */
export const expireAttempts = Effect.gen(function*() {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis

  yield* db.update(attempts).set({ status: "interrupted", finishedAt: attempts.heartbeat }).where(and(
    eq(attempts.status, "running"),
    lt(attempts.heartbeat, now - 5 * 60_000)
  ))
})

/**
 * Deletes finished workload attempts that ended before `before`, oldest first. A running attempt has no
 * `finishedAt`, so it stays until `expireAttempts` reconciles its lease.
 *
 * @category maintenance
 * @stability unstable
 * @since 0.0.1
 */
export const pruneWorkloads: Prune<EffectDrizzleQueryError> = Effect.fn("Workloads.prune")(
  function*(before: number, limit: number) {
    const db = yield* Database

    const batch = db.select({ id: attempts.id }).from(attempts).where(and(
      ne(attempts.status, "running"),
      lt(attempts.finishedAt, before)
    )).orderBy(attempts.finishedAt).limit(limit).for("update", { skipLocked: true })

    const deleted = yield* db.delete(attempts).where(inArray(attempts.id, batch)).returning({ id: attempts.id })
    return deleted.length
  }
)
