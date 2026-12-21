/**
 * Bounded, scoped live registrations. One slow browser cannot stall another.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { LiveHint } from "@envoyos/api/Live"
import { Context, Effect, Layer, Metric, Option, PubSub } from "effect"

import { transport } from "./LiveTransport.ts"

type Hint = typeof LiveHint.Type
type Invalidation = Hint | "refresh"

const make = Effect.gen(function*() {
  const clients = new Set<(hint: Invalidation) => Effect.Effect<void>>()
  const broadcast = (hint: Invalidation) => Effect.forEach(clients, (send) => send(hint), { discard: true })
  const remote = yield* transport(broadcast)

  const publish = Effect.fn("LiveUpdates.publish")(function*(hint: Hint) {
    // Strip extra fields even if a caller passes an entire event row.
    const { app, resource, id, revision, name } = hint
    const message = { app, resource, id, revision, name }
    yield* broadcast(message)
    if (remote) yield* remote(message)
  })

  const subscribe = Effect.fnUntraced(function*(
    accept: (hint: Hint) => boolean,
    revalidate: Effect.Effect<void> = Effect.never
  ) {
    const inbox = yield* PubSub.dropping<Invalidation>(64)
    const subscription = yield* PubSub.subscribe(inbox)
    let refresh = false

    const send = Effect.fnUntraced(function*(hint: Invalidation) {
      if (hint !== "refresh" && !accept(hint)) return
      if (!(yield* PubSub.publish(inbox, hint))) {
        refresh = true
        yield* Metric.update(Metric.counter("platform_live_dropped"), 1)
      }
    })

    yield* Effect.acquireRelease(
      Effect.sync(() => clients.add(send)),
      () => Effect.gen(function*() {
        clients.delete(send)
        yield* Metric.update(Metric.gauge("platform_live_connections"), clients.size)
        yield* PubSub.shutdown(inbox)
      })
    )
    yield* Metric.update(Metric.gauge("platform_live_connections"), clients.size)

    // Each read returns the pending hints, or nothing with `revalidate: true` once the caller must check access again.
    return Effect.gen(function*() {
      const pending = yield* Effect.raceFirst(
        Effect.map(PubSub.takeAll(subscription), Option.some),
        Effect.as(revalidate, Option.none())
      )
      if (refresh) {
        refresh = false
        return { refresh: true, hints: [], revalidate: Option.isNone(pending) }
      }
      const latest = new Map<string, Hint>()
      if (Option.isSome(pending)) {
        for (const hint of pending.value) {
          if (hint === "refresh") return { refresh: true, hints: [], revalidate: false }
          const key = JSON.stringify([hint.app, hint.resource, hint.id])
          const existing = latest.get(key)
          if (!existing || hint.revision >= existing.revision) latest.set(key, hint)
        }
      }
      return { refresh: false, hints: [...latest.values()], revalidate: Option.isNone(pending) }
    })
  })

  return { publish, subscribe }
})

/**
 * Publishes a committed resource revision locally and across configured server instances.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class LiveUpdates extends Context.Service<LiveUpdates, Effect.Success<typeof make>>()(
  "@envoyos/server/LiveUpdates"
) {
  static readonly layer = Layer.effect(LiveUpdates, make)
}
