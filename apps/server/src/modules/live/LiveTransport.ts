/**
 * Cross-process invalidations. Redis traffic never enters the durable delivery path.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { LiveHint } from "@envoyos/api/Live"
import { cacheConfig, connect } from "@envoyos/cache/Valkey"
import { Uuid } from "@envoyos/sdk/Identifiers"
import { connect as openNats } from "@nats-io/transport-node"
import {
  type Cause,
  Config,
  Effect,
  Fiber,
  Metric,
  Option,
  Queue,
  Redacted,
  Schedule,
  Schema,
  type Scope,
  Stream
} from "effect"
import { randomUUID } from "node:crypto"

const nats = Effect.gen(function*() {
  const url = yield* Config.Redacted("NATS_URL")
  // Keep the retry delay interruptible when the broker is down during shutdown.
  const fiber = yield* Effect.forkScoped(
    Effect.acquireRelease(
      Effect.tryPromise(() => openNats({ servers: Redacted.value(url), maxReconnectAttempts: -1, timeout: 1500 })),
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

const packet = Schema.fromJsonString(
  Schema.Struct({ source: Uuid, hint: Schema.optionalKey(LiveHint) })
)
const decode = Schema.decodeUnknownOption(packet, { onExcessProperty: "error" })
const encode = Schema.encodeSync(packet)

/**
 * Subscribes in the background so an unavailable cache cannot block startup.
 * The publisher UUID filters echoes, including during reconnect.
 *
 * @stability unstable
 * @category resource management
 * @since 0.0.1
 */
export const transport = Effect.fnUntraced(
  function*(deliver: (hint: typeof LiveHint.Type | "refresh") => Effect.Effect<void>) {
    const { profile, environment } = yield* cacheConfig
    const mode = yield* Config.Literals(["in-process", "valkey", "nats"], "REALTIME_PROVIDER").pipe(
      Config.withDefault(profile === "local" ? "in-process" : "valkey")
    )
    if (mode === "in-process") return

    const channel = "workspace:" + environment + ":live:v1"
    const source = randomUUID()
    const remote: {
      publish: (channel: string, message: string) => Effect.Effect<unknown, unknown>
      subscribe: (
        channel: string
      ) => Effect.Effect<Queue.Dequeue<{ readonly message: string }, unknown>, unknown, Scope.Scope>
    } = mode === "nats" ? yield* nats : yield* connect
    let interrupted = false

    const unavailable = Effect.gen(function*() {
      yield* Metric.update(Metric.counter("platform_live_transport_errors"), 1)
      if (interrupted) return
      interrupted = true
      yield* Metric.update(Metric.gauge("platform_live_transport_available"), 0)
      yield* Effect.logWarning("live transport unavailable")
    })

    const send = (message: string) =>
      remote.publish(channel, message).pipe(
        Effect.asVoid,
        Effect.catch(() => unavailable)
      )

    // A successful PUBLISH cannot tell us whether our separate subscription is still connected.
    const probe = encode({ source })
    const receive = Effect.scoped(Effect.gen(function*() {
      const messages = yield* remote.subscribe(channel)
      let acknowledged = true
      yield* Effect.gen(function*() {
        if (!acknowledged) yield* unavailable
        acknowledged = false
        yield* send(probe)
      }).pipe(Effect.repeat(Schedule.spaced("5 seconds")), Effect.forkScoped)

      while (true) {
        const { message } = yield* Queue.take(messages)
        const value = decode(message)
        if (Option.isNone(value)) {
          yield* Metric.update(Metric.counter("platform_live_transport_errors"), 1)
          continue
        }
        const payload = value.value
        if (payload.source !== source) {
          if (payload.hint) yield* deliver(payload.hint)
        } else if (!payload.hint) {
          acknowledged = true
          yield* Metric.update(Metric.gauge("platform_live_transport_available"), 1)
          if (interrupted) {
            interrupted = false
            yield* deliver("refresh")
          }
        }
      }
    }))

    yield* receive.pipe(
      Effect.tapError(() => unavailable),
      Effect.retry(Schedule.spaced("1 second")),
      Effect.forkScoped
    )

    return (hint: typeof LiveHint.Type) => send(encode({ source, hint }))
  }
)
