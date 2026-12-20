/**
 * The one LISTEN connection of a process. A wake-up only shortens a wait: the database stays the source of truth, and
 * every waiter must still find its work with a query.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as PgClient from "@effect/sql-pg/PgClient"
import { Context, type Duration, Effect, Layer, Option, Queue, Schedule, type Scope } from "effect"

const channel = "envoyos_work"

interface Subscriber {
  readonly key: string
  readonly queue: Queue.Queue<string>
}

const make = Effect.sync(() => {
  const subscribers = new Set<Subscriber>()
  const reconnects = new Set<Queue.Queue<void>>()
  let listening = false

  const subscribe = (key: string) =>
    Effect.acquireRelease(
      Effect.map(Queue.unbounded<string>(), (queue) => {
        const subscriber = { key, queue }

        subscribers.add(subscriber)
        return subscriber
      }),
      (subscriber) =>
        Effect.sync(() => subscribers.delete(subscriber)).pipe(Effect.andThen(Queue.shutdown(subscriber.queue)))
    ).pipe(Effect.map((subscriber): Queue.Dequeue<string> => subscriber.queue))

  const connected = Effect.acquireRelease(
    Effect.tap(Queue.unbounded<void>(), (queue) => Effect.sync(() => reconnects.add(queue))),
    (queue) => Effect.sync(() => reconnects.delete(queue)).pipe(Effect.andThen(Queue.shutdown(queue)))
  ).pipe(Effect.map((queue): Queue.Dequeue<void> => queue))

  const service = Wakeups.of({
    subscribe,
    await: (key, timeout) =>
      subscribe(key).pipe(
        Effect.flatMap((queue) => Effect.timeoutOption(Queue.take(queue), timeout)),
        Effect.map(Option.isSome),
        Effect.scoped
      ),
    connected,
    listening: Effect.sync(() => listening)
  })

  return {
    service,
    deliver: (payload: string) =>
      Effect.sync(() => {
        for (const { key, queue } of subscribers) {
          if (payload === key || payload.startsWith(key + ":")) Queue.offerUnsafe(queue, payload)
        }
      }),
    connect: Effect.sync(() => {
      listening = true
      for (const queue of reconnects) Queue.offerUnsafe(queue, undefined)
    }),
    disconnect: Effect.sync(() => {
      listening = false
    })
  }
})

/**
 * Shared NOTIFY wake-ups on the `envoyos_work` channel. A payload matches a key when it equals the key or starts with
 * the key and a colon, so `worker` receives `worker:<app>` and `events:search` does not receive `events:search.rebuild`.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Wakeups extends Context.Service<Wakeups, {
  /** Payloads that match `key`, until the scope closes. */
  readonly subscribe: (key: string) => Effect.Effect<Queue.Dequeue<string>, never, Scope.Scope>
  /** True when a matching payload arrived before the timeout. */
  readonly await: (key: string, timeout: Duration.Input) => Effect.Effect<boolean>
  /** Emits once per successful LISTEN, including reconnects. NOTIFYs sent while LISTEN was down are lost. */
  readonly connected: Effect.Effect<Queue.Dequeue<void>, never, Scope.Scope>
  /** True while LISTEN is connected. Waiters poll more often while it is false. */
  readonly listening: Effect.Effect<boolean>
}>()("@envoyos/database/Wakeups") {
  /**
   * Listens on one pooled connection, and retries LISTEN every 30 seconds after a failure. A pool of one connection
   * never listens, because the listener would hold the only connection that queries can use.
   */
  static readonly layer = Layer.effect(
    Wakeups,
    Effect.gen(function*() {
      const client = yield* PgClient.PgClient
      const hub = yield* make

      if ((yield* client.poolStats).max <= 1) return hub.service

      yield* Effect.gen(function*() {
        const messages = yield* client.listen(channel)

        yield* hub.connect

        while (true) {
          const { payload } = yield* Queue.take(messages)

          yield* hub.deliver(payload)
        }
      }).pipe(
        Effect.scoped,
        Effect.ensuring(hub.disconnect),
        Effect.tapCause((cause) => Effect.logWarning("Wakeups unavailable. Retrying LISTEN.", cause)),
        Effect.retry(Schedule.spaced("30 seconds")),
        Effect.forkScoped
      )

      return hub.service
    })
  )

  /** Never listens. `await` sleeps for its whole timeout, and `connected` never emits. */
  static readonly disabled = Layer.effect(Wakeups, Effect.map(make, (hub) => hub.service))
}
