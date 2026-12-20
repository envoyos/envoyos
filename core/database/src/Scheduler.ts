/**
 * One coordinator for every durable background job. It keeps a due time per task, sleeps until the earliest one or a
 * wake-up, and runs each due task in its own fiber. The database stays the source of truth: a task learns its next
 * due time from the rows it read, and a lost NOTIFY only delays work until that time or the idle ceiling.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Clock, Data, Duration, Effect, Exit, Metric, Option, Queue, Random, type Scope, Semaphore } from "effect"

import { Wakeups } from "./Wakeups.ts"

/**
 * What one pass found. `Worked` runs the task again at once. `Idle` carries the earliest known future due time, in
 * Unix milliseconds, among the rows the pass read, or `undefined` when only a wake-up can bring new work.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Outcome = Data.TaggedEnum<{
  Worked: {}
  Idle: { readonly next: number | undefined }
}>

/**
 * Constructors and matchers for {@link Outcome}.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const Outcome = Data.taggedEnum<Outcome>()

/**
 * `Idle` until the earliest of `times`. Missing times, such as a `min` over no rows, are ignored, and none at all
 * means only a wake-up or the idle ceiling runs the task again.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const idleUntil = (...times: ReadonlyArray<number | null | undefined>): Outcome => {
  const known = times.filter((time) => typeof time === "number")

  return Outcome.Idle({ next: known.length ? Math.min(...known) : undefined })
}

/**
 * One background job. `name` is the log and span name, so it must be an allowlisted operation. `wake` lists the
 * Wakeups keys that make the task due now. `every` makes it a cadence task that runs at its last start plus `every`
 * and ignores `Idle.next`; use it only for maintenance with no due time of its own.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Task<R, Name extends string = string> {
  readonly name: Name
  readonly run: Effect.Effect<Outcome, unknown, R>
  readonly wake?: ReadonlyArray<string> | undefined
  readonly every?: Duration.Input | undefined
}

/**
 * `ceiling` is the longest idle sleep while LISTEN is connected, and `fallback` the longest while it is down or
 * disabled. `concurrency` bounds how many passes run, and so hold a connection, at once.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Settings {
  readonly ceiling: Duration.Duration
  readonly fallback: Duration.Duration
  readonly concurrency: number
}

type Signal =
  | { readonly _tag: "Wake"; readonly key: string }
  | { readonly _tag: "Connected" }
  | { readonly _tag: "Finished"; readonly index: number; readonly exit: Exit.Exit<Outcome, unknown> }

interface Slot {
  due: number
  running: boolean
  dirty: boolean
  failures: number
  started: number
  finished: number
}

// A `next` at or before now names a row this pass could not take, such as a locked row or a full subscriber.
const blockedRetryMs = 1000

/**
 * Runs `tasks` until interrupted. Each task runs at once on start, never twice at the same time, and in its own fiber,
 * so a slow or failing task never delays another. A wake-up during a pass runs the task again right after it. Every
 * reconnect of LISTEN makes every task without a cadence due, because NOTIFYs sent while it was down are lost.
 *
 * A failed or dead pass is logged as `<name> failed` with its cause and retried after
 * `min(ceiling, 1 s * 2^(failures - 1))`, with 20% jitter. A success resets the count.
 *
 * Metrics: `platform_scheduler_passes_total{task, outcome}`, `platform_scheduler_failures_total{task}` and
 * `platform_scheduler_lag_ms{task}`, the time from due to start.
 *
 * @stability unstable
 * @category execution
 * @since 0.0.1
 */
export const run: <R, Name extends string>(
  tasks: ReadonlyArray<Task<R, Name>>,
  settings: Settings
) => Effect.Effect<never, never, R | Wakeups | Scope.Scope> = Effect.fnUntraced(
  function*<R, Name extends string>(tasks: ReadonlyArray<Task<R, Name>>, settings: Settings) {
    const wakeups = yield* Wakeups
    const signals = yield* Queue.unbounded<Signal>()
    const permits = yield* Semaphore.make(settings.concurrency)
    const ceiling = Duration.toMillis(settings.ceiling)
    const fallback = Duration.toMillis(settings.fallback)
    const start = yield* Clock.currentTimeMillis

    const slots: Array<Slot> = tasks.map(() => ({
      due: start,
      running: false,
      dirty: false,
      failures: 0,
      started: start,
      finished: start
    }))

    for (const key of new Set(tasks.flatMap((task) => task.wake ?? []))) {
      const payloads = yield* wakeups.subscribe(key)

      yield* Queue.take(payloads).pipe(
        Effect.andThen(Queue.offer(signals, { _tag: "Wake", key })),
        Effect.forever,
        Effect.forkScoped
      )
    }

    const reconnects = yield* wakeups.connected

    yield* Queue.take(reconnects).pipe(
      Effect.andThen(Queue.offer(signals, { _tag: "Connected" })),
      Effect.forever,
      Effect.forkScoped
    )

    const launch = (index: number) => {
      const task = tasks[index]
      const slot = slots[index]
      const due = slot.due
      const labels = { task: task.name }

      slot.running = true
      slot.dirty = false

      return Effect.gen(function*() {
        slot.started = yield* Clock.currentTimeMillis

        yield* Metric.update(
          Metric.withAttributes(Metric.gauge("platform_scheduler_lag_ms"), labels),
          Math.max(0, slot.started - due)
        )

        return yield* task.run.pipe(Effect.withSpan(task.name))
      }).pipe(
        permits.withPermit,
        Effect.exit,
        Effect.flatMap((exit) => Queue.offer(signals, { _tag: "Finished", index, exit })),
        Effect.forkChild
      )
    }

    const settle = Effect.fnUntraced(function*(index: number, exit: Exit.Exit<Outcome, unknown>) {
      const task = tasks[index]
      const slot = slots[index]
      const labels = { task: task.name }
      const now = yield* Clock.currentTimeMillis
      const limit = (yield* wakeups.listening) ? ceiling : fallback
      const cadence = task.every === undefined ? undefined : slot.started + Duration.toMillis(task.every)
      const dirty = slot.dirty

      slot.running = false
      slot.dirty = false
      slot.finished = now

      if (Exit.isFailure(exit)) {
        slot.failures++

        yield* Effect.logError(task.name + " failed", exit.cause)
        yield* Metric.update(
          Metric.withAttributes(Metric.counter("platform_scheduler_failures_total", { incremental: true }), labels),
          1
        )
        yield* Metric.update(
          Metric.withAttributes(Metric.counter("platform_scheduler_passes_total", { incremental: true }), {
            ...labels,
            outcome: "failed"
          }),
          1
        )

        const jitter = 0.8 + 0.4 * (yield* Random.next)
        const backoff = now + Math.min(limit, Math.ceil(1000 * 2 ** (slot.failures - 1) * jitter))

        slot.due = cadence === undefined ? backoff : Math.min(backoff, cadence)
        return
      }

      const outcome = exit.value

      slot.failures = 0

      yield* Metric.update(
        Metric.withAttributes(Metric.counter("platform_scheduler_passes_total", { incremental: true }), {
          ...labels,
          outcome: outcome._tag === "Worked" ? "worked" : "idle"
        }),
        1
      )

      if (cadence !== undefined) {
        slot.due = cadence
        return
      }

      if (dirty || outcome._tag === "Worked") {
        slot.due = now
        return
      }

      const next = outcome.next

      slot.due = next === undefined
        ? now + limit
        : next <= now
        ? now + Math.min(limit, blockedRetryMs)
        : Math.min(next, now + limit)
    })

    const handle = Effect.fnUntraced(function*(signal: Signal) {
      if (signal._tag === "Finished") return yield* settle(signal.index, signal.exit)

      const now = yield* Clock.currentTimeMillis

      tasks.forEach((task, index) => {
        const matches = signal._tag === "Connected"
          ? task.every === undefined
          : task.wake?.includes(signal.key) === true
        if (!matches) return

        const slot = slots[index]

        if (slot.running) slot.dirty = true
        else slot.due = now
      })
    })

    while (true) {
      const now = yield* Clock.currentTimeMillis
      const listening = yield* wakeups.listening

      // Wake at least once per fallback period, so a dropped LISTEN shortens the idle sleeps it no longer covers.
      let wait = fallback

      for (const [index, slot] of slots.entries()) {
        if (slot.running) continue

        const due = listening || tasks[index].every !== undefined
          ? slot.due
          : Math.min(slot.due, slot.finished + fallback)

        if (due <= now) yield* launch(index)
        else wait = Math.min(wait, due - now)
      }

      const signal = yield* Queue.take(signals).pipe(Effect.timeoutOption(wait))
      if (Option.isNone(signal)) continue

      yield* handle(signal.value)

      while (true) {
        const pending = yield* Queue.poll(signals)
        if (Option.isNone(pending)) break

        yield* handle(pending.value)
      }
    }
  }
)
