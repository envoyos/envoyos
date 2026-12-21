/**
 * NATS publish and subscribe for live invalidations. `LiveTransport` loads this module only when
 * `REALTIME_PROVIDER=nats`.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { connect } from "@nats-io/transport-node"
import { type Cause, Config, Effect, Fiber, Queue, Redacted, Schedule, Stream } from "effect"

/**
 * Connects in a background fiber that retries every second, so a broker outage cannot block startup.
 *
 * @stability unstable
 * @category resource management
 * @since 0.0.1
 */
export const nats = Effect.gen(function*() {
  const url = yield* Config.Redacted("NATS_URL")
  // Keep the retry delay interruptible when the broker is down during shutdown.
  const fiber = yield* Effect.forkScoped(
    Effect.acquireRelease(
      Effect.tryPromise(() => connect({ servers: Redacted.value(url), maxReconnectAttempts: -1, timeout: 1500 })),
      (client) => Effect.promise(() => client.close())
    ).pipe(Effect.retry(Schedule.spaced("1 second")))
  )
  const connection = Fiber.join(fiber)
  return {
    publish: (channel: string, message: string) =>
      connection.pipe(
        Effect.flatMap((client) => Effect.try(() => client.publish(channel, message))),
        Effect.timeout("150 millis")
      ),
    subscribe: Effect.fnUntraced(function*(channel: string) {
      const client = yield* connection
      const subscription = yield* Effect.acquireRelease(
        Effect.try(() => client.subscribe(channel)),
        (sub) => Effect.sync(() => sub.unsubscribe())
      )
      const messages = yield* Queue.bounded<{ message: string }, Cause.Done>(256)
      yield* Stream.fromAsyncIterable(subscription, (e) => e).pipe(
        Stream.runForEach((msg) => Queue.offer(messages, { message: msg.string() })),
        Effect.ensuring(Queue.end(messages)),
        Effect.forkScoped
      )
      return messages
    })
  }
})
