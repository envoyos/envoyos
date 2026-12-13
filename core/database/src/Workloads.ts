/**
 * Records scheduled and workflow attempts without storing application payloads.
 *
 * @stability experimental
 * @since 0.0.1
 */
import { and, eq, lt } from "drizzle-orm"
import { Cause, Clock, Effect, Exit, Schedule } from "effect"
import { randomUUID } from "node:crypto"

import { Database } from "./Database.ts"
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
  )).pipe(Effect.orDie)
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
    db.insert(attempts).values({ id, app, name, kind, trace, startedAt, status: "running", heartbeat: startedAt }).pipe(
      Effect.orDie
    ),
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
 * Bound the journal to thirty days and reconcile leases after abandoned workers.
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
  yield* db.delete(attempts).where(lt(attempts.finishedAt, now - 30 * 86_400_000))
})
