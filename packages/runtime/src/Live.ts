/**
 * Local invalidations for one installed application process.
 * @stability unstable
 * @since 0.0.1
 */
import { AccessDenied } from "@envoyos/sdk/Access"
import type { Manifest } from "@envoyos/sdk/Application"
import type { LiveMessage } from "@envoyos/sdk/Live"
import type { Reference } from "@envoyos/sdk/Resource"
import { Effect, Option, PubSub, Queue, Stream } from "effect"

import { InstalledSession } from "./Installed.ts"

type Resource = Pick<Reference, "installation" | "kind" | "id">
type Signal = { name: string; revision: number }
type Message = typeof LiveMessage.Type

const identity = (resource: Resource) => JSON.stringify([resource.installation, resource.kind, resource.id])

/**
 * Allocate once per app. Publish after commit using a declared event name. Subscribe inside an
 * installed session with a server-chosen operation and a fresh local ACL and revision lookup.
 * Return null when the actor loses access. Reconnect with the last revision read from the API.
 * An idle subscription checks access and reads the revision again when Core pushes a revocation, and at least once a
 * minute in case a wake-up was lost.
 * A refresh requires a new authorized read. No event payload or previous revision is retained.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function make<const App extends Pick<Manifest, "id" | "events">>(app: App) {
  type Name = NonNullable<App["events"]>[number]["name"]
  const readers = new Map<string, Set<Queue.Queue<Signal>>>()

  const publish = Effect.fnUntraced(function*(resource: Resource & Pick<Reference, "revision">, name: Name) {
    if (!app.events?.some((topic) => topic.name === name && topic.resource === resource.kind)) {
      return yield* new AccessDenied()
    }

    for (const queue of readers.get(identity(resource)) ?? []) {
      Queue.offerUnsafe(queue, { name, revision: resource.revision })
    }
  })

  const subscribe = <E, R>(
    resource: Resource,
    operation: string,
    current: Effect.Effect<number | null, E, R>,
    after?: number
  ) => Stream.unwrap(Effect.gen(function*() {
    const session = yield* InstalledSession
    if (session.installation !== resource.installation) return Stream.succeed<Message>({ revoked: true })

    const key = identity(resource)
    const inbox = yield* Queue.sliding<Signal>(1)

    yield* Effect.acquireRelease(
      Effect.sync(() => {
        const group = readers.get(key) ?? new Set<Queue.Queue<Signal>>()
        group.add(inbox)
        readers.set(key, group)
        return group
      }),
      (group) => Effect.sync(() => {
        group.delete(inbox)
        if (!group.size) readers.delete(key)
      })
    )

    const revocations = session.revocations ? yield* session.revocations : undefined
    const revoked = revocations ? PubSub.take(revocations).pipe(Effect.as(Option.none<Signal>())) : Effect.never

    let initial = true
    let cursor = after
    const next = Effect.gen(function*() {
      // Register before reading the revision. A lost wake-up or a restart recovers from the database.
      const signal = initial ? Option.none<Signal>() : yield* Effect.raceFirst(
        Queue.take(inbox).pipe(Effect.timeoutOption("60 seconds")),
        revoked
      )
      initial = false

      const decision = yield* session.check(operation, resource.kind + "/" + resource.id).pipe(
        Effect.catchTag("AccessDenied", () => Effect.succeed(null))
      )
      if (decision?.decision !== "allow") return [{ revoked: true }] as const

      const revision = yield* current
      if (revision === null) return [{ revoked: true }] as const
      if (revision === cursor) return []

      const consecutive = cursor !== undefined && revision === cursor + 1
      cursor = revision
      if (!consecutive || Option.isNone(signal) || signal.value.revision !== revision) {
        return [{ refresh: true }] as const
      }

      return [{ app: app.id, resource: resource.kind, id: resource.id, revision, name: signal.value.name }]
    })

    return Stream.fromEffectRepeat(next).pipe(
      Stream.flatMap((batch) => Stream.fromIterable<Message>(batch)),
      Stream.takeUntil((message) => "revoked" in message)
    )
  }))

  return { publish, subscribe }
}
