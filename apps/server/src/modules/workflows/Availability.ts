/**
 * Notifications only shorten a wait. Every request checks durable work before parking.
 * @stability unstable
 * @since 0.1.0
 */
import type { Assignment, Availability } from "@envoyos/sdk/Jobs"
import { Clock, Deferred, Effect, Metric, Option, Semaphore } from "effect"

interface Group {
  readonly turn: Semaphore.Semaphore
  readonly workers: Map<string, Deferred.Deferred<void>>
  generation: number
}

type Check = { assignments: ReadonlyArray<typeof Assignment.Type>; next: number | undefined } | null

/** @internal */
export const workerDispatch = (maximum = 12000) => {
  const groups = new Map<string, Group>()
  const claims = Semaphore.makeUnsafe(2)
  let closing = false
  let pending = 0

  const wake = Effect.fnUntraced(function*(app: string) {
    const group = groups.get(app)
    if (!group) return

    group.generation = (group.generation + 1) % Number.MAX_SAFE_INTEGER
    for (const signal of group.workers.values()) yield* Deferred.succeed(signal, undefined)
  })

  const close = Effect.gen(function*() {
    closing = true
    for (const app of groups.keys()) yield* wake(app)
  })

  const poll = <E, R>(
    app: string,
    worker: string,
    availability: typeof Availability.Type | undefined,
    check: Effect.Effect<Check, E, R>
  ) =>
    Effect.acquireUseRelease(
      Effect.gen(function*() {
        const signal = yield* Deferred.make<void>()
        const group: Group = groups.get(app) ?? {
          turn: Semaphore.makeUnsafe(1),
          workers: new Map(),
          generation: availability?.observed ?? 0
        }

        // Keep a quarter of the 128 worker requests available for lease and service traffic.
        if (closing || pending >= 96 || group.workers.size >= 4 || (availability && group.workers.has(worker))) return

        // The single-assignment protocol can have several independent slots for one process.
        const key = availability ? worker : crypto.randomUUID()
        group.workers.set(key, signal)
        groups.set(app, group)
        pending++

        return { group, key, signal, before: group.generation }
      }),
      Effect.fnUntraced(function*(entry) {
        if (!entry) return undefined
        const { group, before, signal } = entry

        // Only one contender per installation can enter the shared FIFO. Never hold a turn while waiting.
        const result = yield* Effect.suspend(() => closing ? Effect.succeed(null) : check).pipe(
          claims.withPermit,
          group.turn.withPermit
        )
        const assignments = result?.assignments ?? []

        if (assignments.length) {
          yield* Metric.update(Metric.counter("platform_worker_claims_total"), assignments.length)
        } else {
          yield* Metric.update(Metric.counter("platform_worker_empty_checks_total"), 1)
          const now = yield* Clock.currentTimeMillis
          const due = result?.next
          const delay = due === undefined ? maximum : Math.max(0, Math.min(maximum, due - now))
          let reason = "notification"

          if (group.generation === before && !closing) {
            const hint = yield* Deferred.await(signal).pipe(Effect.timeoutOption(delay))
            if (Option.isNone(hint)) reason = delay < maximum ? "due" : "reconcile"
          }

          yield* Metric.update(Metric.withAttributes(Metric.counter("platform_worker_wakes_total"), { reason }), 1)
        }

        return { generation: group.generation, assignments }
      }),
      (entry) => Effect.sync(() => {
        if (!entry) return

        entry.group.workers.delete(entry.key)
        pending--
        if (!entry.group.workers.size) groups.delete(app)
      })
    )

  return { poll, wake, close }
}
