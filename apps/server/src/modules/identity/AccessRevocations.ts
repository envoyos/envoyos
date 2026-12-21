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
 * some browser session ended and carries no identifier.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type AccessHint = { readonly _tag: "Installation"; readonly id: string } | { readonly _tag: "Session" }

const make = Effect.sync(() => {
  const watchers = new Map<string, Set<Queue.Queue<number>>>()
  const sessions = new Set<Queue.Queue<void>>()
  let generation = 0

  const register = <A>(group: Set<Queue.Queue<A>>, queue: Queue.Queue<A>) =>
    Effect.acquireRelease(
      Effect.sync(() => group.add(queue)),
      () => Effect.sync(() => group.delete(queue)).pipe(Effect.andThen(Queue.shutdown(queue)))
    )

  const publish = (hint: AccessHint) =>
    Effect.sync(() => {
      if (hint._tag === "Session") {
        for (const queue of sessions) Queue.offerUnsafe(queue, undefined)
        return
      }

      generation++
      for (const queue of watchers.get(hint.id) ?? []) Queue.offerUnsafe(queue, generation)
    })

  return AccessRevocations.of({
    publish,
    installation: Effect.fnUntraced(function*(id) {
      // A slow watcher may miss intermediate generations, never the latest.
      const queue = yield* Queue.sliding<number>(1)
      const group = watchers.get(id) ?? new Set<Queue.Queue<number>>()

      watchers.set(id, group)
      // Finalizers run in reverse, so this one runs after the queue leaves the group.
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => {
          if (!group.size && watchers.get(id) === group) watchers.delete(id)
        })
      )
      yield* register(group, queue)

      return queue
    }),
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
  /** One signal per ended session anywhere, until the scope closes. */
  readonly sessions: Effect.Effect<Queue.Dequeue<void>, never, Scope.Scope>
  /** Hints every watched installation and every session, for when changes may have been missed. */
  readonly everything: Effect.Effect<void>
}>()("@envoyos/server/AccessRevocations") {
  static readonly layer = Layer.effect(AccessRevocations, make)

  /**
   * Routes `access:<installation>` and `session` payloads from the process's single `envoyos_work` listener. After each
   * LISTEN connect, including reconnects, it hints everything, because notifications sent while LISTEN was down are
   * lost.
   */
  static readonly listen = Layer.effectDiscard(Effect.gen(function*() {
    const wakeups = yield* Wakeups
    const revocations = yield* AccessRevocations
    const access = yield* wakeups.subscribe("access")
    const ended = yield* wakeups.subscribe("session")
    const connected = yield* wakeups.connected

    yield* Queue.take(access).pipe(
      Effect.flatMap((payload) => revocations.publish({ _tag: "Installation", id: payload.slice("access:".length) })),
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
