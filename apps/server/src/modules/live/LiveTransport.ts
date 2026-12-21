/**
 * Cross-process invalidations. Redis traffic never enters the durable delivery path.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { LiveHint } from "@envoyos/api/Live"
import { cacheConfig, connectValkey } from "@envoyos/cache/CacheConfig"
import { Uuid } from "@envoyos/sdk/Identifiers"
import { Effect, Metric, Option, Queue, Schedule, Schema, type Scope } from "effect"
import { randomUUID } from "node:crypto"

import { LiveSettings } from "../../config/LiveSettings.ts"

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
    const selected = Option.getOrElse(
      (yield* LiveSettings).transport,
      () => ({ mode: profile === "local" ? "in-process" as const : "valkey" as const })
    )
    if (selected.mode === "in-process") return

    const channel = "workspace:" + environment + ":live:v1"
    const source = randomUUID()
    const remote: {
      publish: (channel: string, message: string) => Effect.Effect<unknown, unknown>
      subscribe: (
        channel: string
      ) => Effect.Effect<Queue.Dequeue<{ readonly message: string }, unknown>, unknown, Scope.Scope>
    } = selected.mode === "nats"
      ? yield* Effect.flatMap(Effect.promise(() => import("./NatsTransport.ts")), (module) => module.nats(selected.url))
      : yield* connectValkey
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
