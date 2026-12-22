/**
 * In-process fan-out of access changes to open installed-app watches and Core live streams.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Wakeups } from "@envoyos/database/Wakeups"
import { Context, Effect, Layer, Queue, type Scope } from "effect"

/**
 * An access change. `Installation` names the installation whose grants, guests or sessions changed. `Session` means
 * some browser session ended and carries no identifier. `Device` names a paired device of `installation` whose token
 * stopped working.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type AccessHint =
  | { readonly _tag: "Installation"; readonly id: string }
  | { readonly _tag: "Session" }
  | { readonly _tag: "Device"; readonly installation: string; readonly device: string }

const make = Effect.sync(() => {
  const watchers = new Map<string, Set<Queue.Queue<number>>>()
  const deviceWatchers = new Map<string, Set<Queue.Queue<string>>>()
  const sessions = new Set<Queue.Queue<void>>()
  let generation = 0

  const register = <A>(group: Set<Queue.Queue<A>>, queue: Queue.Queue<A>) =>
    Effect.acquireRelease(
      Effect.sync(() => group.add(queue)),
      () => Effect.sync(() => group.delete(queue)).pipe(Effect.andThen(Queue.shutdown(queue)))
    )

  // Finalizers run in reverse, so the cleanup added first runs after the queue leaves the group.
  const watch = Effect.fnUntraced(function*<A>(groups: Map<string, Set<Queue.Queue<A>>>, id: string, capacity: number) {
    const queue = yield* Queue.sliding<A>(capacity)
    const group = groups.get(id) ?? new Set<Queue.Queue<A>>()

    groups.set(id, group)
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        if (!group.size && groups.get(id) === group) groups.delete(id)
      })
    )
    yield* register(group, queue)

    return queue
  })

  const publish = (hint: AccessHint) =>
    Effect.sync(() => {
      if (hint._tag === "Session") {
        for (const queue of sessions) Queue.offerUnsafe(queue, undefined)
        return
      }

      if (hint._tag === "Device") {
        for (const queue of deviceWatchers.get(hint.installation) ?? []) Queue.offerUnsafe(queue, hint.device)
        return
      }

      generation++
      for (const queue of watchers.get(hint.id) ?? []) Queue.offerUnsafe(queue, generation)
    })

  return AccessRevocations.of({
    publish,
    // A slow watcher may miss intermediate generations, never the latest.
    installation: (id) => watch(watchers, id, 1),
    // A watcher that falls 64 devices behind misses the oldest. Apps cache a device answer for 15 s at most.
    devices: (id) => watch(deviceWatchers, id, 64),
    sessions: Effect.gen(function*() {
      const queue = yield* Queue.sliding<void>(1)

      yield* register(sessions, queue)
      return queue
    }),
    everything: Effect.gen(function*() {
      for (const id of watchers.keys()) yield* publish({ _tag: "Installation", id })
      yield* publish({ _tag: "Session" })
    })
  })
})

/**
 * Delivers access hints to subscribers in this process. Each subscriber holds a sliding queue of one, so a hint never
 * blocks the publisher. Hints only shorten a wait: every subscriber reads current access again before acting.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class AccessRevocations extends Context.Service<AccessRevocations, {
  readonly publish: (hint: AccessHint) => Effect.Effect<void>
  /** Generations of each change to installation `id`, until the scope closes. */
  readonly installation: (id: string) => Effect.Effect<Queue.Dequeue<number>, never, Scope.Scope>
  /** The paired devices of installation `id` whose tokens stop working, until the scope closes. */
  readonly devices: (id: string) => Effect.Effect<Queue.Dequeue<string>, never, Scope.Scope>
  /** One signal per ended session anywhere, until the scope closes. */
  readonly sessions: Effect.Effect<Queue.Dequeue<void>, never, Scope.Scope>
  /** Hints every watched installation and every session, for when changes may have been missed. */
  readonly everything: Effect.Effect<void>
}>()("@envoyos/server/AccessRevocations") {
  static readonly layer = Layer.effect(AccessRevocations, make)

  /**
   * Routes `access:<installation>`, `device:<installation>:<device>` and `session` payloads from the process's single
   * `envoyos_work` listener. After each LISTEN connect, including reconnects, it hints everything, because
   * notifications sent while LISTEN was down are lost. A missed device hint is covered too: `Revoked` makes apps drop
   * every cached device answer.
   */
  static readonly listen = Layer.effectDiscard(Effect.gen(function*() {
    const wakeups = yield* Wakeups
    const revocations = yield* AccessRevocations
    const access = yield* wakeups.subscribe("access")
    const ended = yield* wakeups.subscribe("session")
    const device = yield* wakeups.subscribe("device")
    const connected = yield* wakeups.connected

    yield* Queue.take(access).pipe(
      Effect.flatMap((payload) => revocations.publish({ _tag: "Installation", id: payload.slice("access:".length) })),
      Effect.forever,
      Effect.forkScoped
    )
    yield* Queue.take(device).pipe(
      Effect.flatMap((payload) => {
        const [, installation = "", id = ""] = payload.split(":")
        return revocations.publish({ _tag: "Device", installation, device: id })
      }),
      Effect.forever,
      Effect.forkScoped
    )
    yield* Queue.take(ended).pipe(
      Effect.andThen(revocations.publish({ _tag: "Session" })),
      Effect.forever,
      Effect.forkScoped
    )
    yield* Queue.take(connected).pipe(Effect.andThen(revocations.everything), Effect.forever, Effect.forkScoped)
  }))
}
