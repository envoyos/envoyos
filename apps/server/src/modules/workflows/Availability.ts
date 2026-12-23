/**
 * Worker claims check durable work before they park. A parked claim holds its request open until a `worker:<app>`
 * wake, its earliest due time or the end of the hold, and checks the database again after a wake or a due time.
 * Notifications only shorten a wait.
 * @stability unstable
 * @since 0.0.1
 */
import type { Availability, Lease } from "@envoyos/sdk/Jobs"
import { Clock, Deferred, Effect, Fiber, Metric, Option, Semaphore, Stream } from "effect"

interface Group {
  readonly turn: Semaphore.Semaphore
  readonly workers: Map<string, Deferred.Deferred<void>>
  generation: number
}

interface Entry {
  readonly group: Group
  readonly key: string
  signal: Deferred.Deferred<void>
  before: number
}

type Check = { assignments: ReadonlyArray<typeof Lease.Encoded>; next: number | undefined } | null

/**
 * The answer to one claim. An empty `assignments` asks the worker to claim again.
 * @internal
 */
export interface Claim {
  readonly generation: number
  readonly assignments: ReadonlyArray<typeof Lease.Encoded>
}

/**
 * `hold` bounds a parked claim in milliseconds. `keepalive` spaces the keepalive pulses of a parked claim, so it must
 * stay below every socket and proxy idle timeout on the path.
 * @internal
 */
export const workerDispatch = (options?: {
  readonly hold?: number | undefined
  readonly keepalive?: number | undefined
}) => {
  const hold = options?.hold ?? 240000
  const keepalive = options?.keepalive ?? 20000
  const groups = new Map<string, Group>()
  const claims = Semaphore.makeUnsafe(2)
  let closing = false
  let pending = 0

  // Answers whether a parked claim of the installation saw the wake.
  const wake = Effect.fnUntraced(function*(app: string) {
    const group = groups.get(app)
    if (!group) return false

    group.generation = (group.generation + 1) % Number.MAX_SAFE_INTEGER
    for (const signal of group.workers.values()) yield* Deferred.succeed(signal, undefined)

    return true
  })

  const close = Effect.gen(function*() {
    closing = true
    for (const app of groups.keys()) yield* wake(app)
  })

  // Only one contender per installation can enter the shared FIFO. Never hold a turn while waiting.
  const check = <E, R>(entry: Entry, claim: Effect.Effect<Check, E, R>) =>
    Effect.suspend(() => closing ? Effect.succeed(null) : claim).pipe(
      claims.withPermit,
      entry.group.turn.withPermit,
      Effect.tap((result) =>
        result?.assignments.length
          ? Metric.update(Metric.counter("platform_worker_claims_total"), result.assignments.length)
          : Metric.update(Metric.counter("platform_worker_empty_checks_total"), 1)
      )
    )

  // Rearm before each recheck, so a wake that lands during the check is seen through the generation.
  const rearm = Effect.fnUntraced(function*(entry: Entry) {
    entry.signal = yield* Deferred.make<void>()
    entry.group.workers.set(entry.key, entry.signal)
    entry.before = entry.group.generation
  })

  const park = Effect.fnUntraced(
    function*<E, R>(entry: Entry, deadline: number, next: number | undefined, claim: Effect.Effect<Check, E, R>) {
      let due = next

      // `closing` changes in another fiber, so the loop checks it after every wait.
      for (;;) {
        if (closing) return []

        const now = yield* Clock.currentTimeMillis
        const until = due === undefined ? deadline : Math.min(deadline, due)
        let reason = "notification"

        if (entry.group.generation === entry.before) {
          const hint = yield* Deferred.await(entry.signal).pipe(Effect.timeoutOption(Math.max(0, until - now)))
          if (Option.isNone(hint)) reason = until < deadline ? "due" : "reconcile"
        }

        yield* Metric.update(Metric.withAttributes(Metric.counter("platform_worker_wakes_total"), { reason }), 1)
        if (reason === "reconcile" || closing) return []

        yield* rearm(entry)
        const result = yield* check(entry, claim)
        if (result?.assignments.length) return result.assignments

        due = result?.next
      }
    }
  )

  /**
   * Answers at once with work, or with `undefined` when no wait slot is free. Otherwise it returns a stream that
   * emits `undefined` as a keepalive pulse at once and every `keepalive` milliseconds and ends with the claim. Interrupting the
   * stream ends the hold.
   */
  const poll = <E, R>(
    app: string,
    worker: string,
    availability: typeof Availability.Type | undefined,
    claim: Effect.Effect<Check, E, R>
  ): Effect.Effect<Claim | Stream.Stream<Claim | undefined> | undefined, E, R> =>
    Effect.uninterruptibleMask((restore) =>
      Effect.gen(function*() {
        const group: Group = groups.get(app) ?? {
          turn: Semaphore.makeUnsafe(1),
          workers: new Map(),
          generation: availability?.observed ?? 0
        }

        // Keep a quarter of the 128 worker requests available for lease and service traffic.
        if (closing || pending >= 96 || group.workers.size >= 4 || (availability && group.workers.has(worker))) return

        // Register the group and its slot before anything can yield, so a concurrent first poll of the same app joins
        // this group instead of replacing it. The single-assignment protocol can have several slots for one process.
        const signal = Deferred.makeUnsafe<void>()
        const entry: Entry = {
          group,
          key: availability ? worker : crypto.randomUUID(),
          signal,
          before: group.generation
        }
        group.workers.set(entry.key, signal)
        groups.set(app, group)
        pending++

        const release = Effect.sync(() => {
          group.workers.delete(entry.key)
          pending--
          if (!group.workers.size) groups.delete(app)
        })

        const deadline = (yield* Clock.currentTimeMillis) + hold
        const first = yield* restore(check(entry, claim)).pipe(Effect.onError(() => release))

        if (first?.assignments.length || closing) {
          yield* release
          return { generation: group.generation, assignments: first?.assignments ?? [] }
        }

        // The hold outlives this request handler, and the stream may never be read. Bound it by the deadline.
        const done = yield* Deferred.make<Claim>()
        const parked = yield* park(entry, deadline, first?.next, claim).pipe(
          Effect.catchCause((cause) =>
            Effect.logWarning("Parked worker claim failed", cause).pipe(Effect.as<ReadonlyArray<never>>([]))
          ),
          Effect.flatMap((assignments) => Deferred.succeed(done, { generation: group.generation, assignments })),
          Effect.ensuring(release),
          Effect.forkDetach
        )

        // The first pulse goes out at once, because Node sends the response head only with the first chunk.
        const pulses = Stream.tick(keepalive).pipe(
          Stream.filterEffect(() => Effect.map(Clock.currentTimeMillis, (now) => now < deadline)),
          Stream.map((): Claim | undefined => undefined),
          Stream.interruptWhen(Deferred.await(done))
        )

        return Stream.concat(pulses, Stream.fromEffect(Deferred.await(done))).pipe(
          Stream.ensuring(Fiber.interrupt(parked))
        )
      })
    )

  return { hold, poll, wake, close }
}
