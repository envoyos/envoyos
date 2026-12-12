/**
 * Cross-process invalidations. Redis traffic never enters the durable delivery path.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { LiveHint } from "@envoyos/api/Live"
import { cacheConfig, connect } from "@envoyos/cache/Valkey"
import { Effect, Metric, Option, Queue, Schedule, Schema } from "effect"
import { randomUUID } from "node:crypto"

const failure = Metric.counter("envoyos_live_transport_errors")
const healthy = Metric.gauge("envoyos_live_transport_available")
const packet = Schema.fromJsonString(
  Schema.Struct({ source: Schema.String.check(Schema.isUUID()), hint: Schema.optionalKey(LiveHint) })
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
    if (profile === "local") return

    const channel = "envoyos:" + environment + ":live:v1"
    const source = randomUUID()
    const remote = yield* connect
    let interrupted = false

    const unavailable = Effect.gen(function*() {
      yield* Metric.update(failure, 1)
      if (interrupted) return
      interrupted = true
      yield* Metric.update(healthy, 0)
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
          yield* Metric.update(failure, 1)
          continue
        }
        const payload = value.value
        if (payload.source !== source) {
          if (payload.hint) yield* deliver(payload.hint)
        } else if (!payload.hint) {
          acknowledged = true
          yield* Metric.update(healthy, 1)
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
