/**
 * Process-local cache for derived data in an installed application.
 * @stability unstable
 * @since 0.0.1
 */
import { AccessDenied } from "@envoyos/sdk/Access"
import type { Key } from "@envoyos/sdk/Cache"
import type { Manifest } from "@envoyos/sdk/Manifest"
import type { Reference } from "@envoyos/sdk/Resource"
import { Clock, Effect } from "effect"

import { InstalledSession } from "./Installed.ts"

/**
 * Allocate once per representation. Only the app's own resources are cached. Recheck access even on a hit. The loader
 * must enforce local ACLs.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function make<A>(app: Pick<Manifest, "id">, capacity = 128, ttlMs = 15000) {
  const entries = new Map<string, { expires: number; value: A; resource: string }>()
  const identity = (resource: Reference) => JSON.stringify([resource.app, resource.kind, resource.id])
  const loading = new Set<{ id: string; resource: string }>()

  // Do not let an in-flight load refill a withdrawn entry. The load still returns its value to its caller.
  const invalidate = (resource: Parameters<typeof identity>[0]) => Effect.sync(() => {
    const target = identity(resource)
    for (const load of loading) if (load.resource === target) loading.delete(load)
    for (const [key, entry] of entries) if (entry.resource === target) entries.delete(key)
  })

  const counts = { hits: 0, misses: 0, evictions: 0, bypasses: 0 }
  const identify = Effect.fnUntraced(function*(key: typeof Key.Type) {
    const session = yield* InstalledSession
    const { kind, id, revision } = key.resource
    if (key.resource.app !== app.id) return yield* new AccessDenied()
    const result = yield* session.check(key.operation, kind + "/" + id)
    if (result.decision !== "allow") return yield* new AccessDenied()

    return JSON.stringify([
      session.installation,
      session.actor.kind,
      session.actor.id,
      session.revision,
      session.grant?.id,
      session.grant?.revision,
      session.grant?.workspace,
      kind,
      id,
      revision,
      key.operation,
      key.variant
    ])
  })

  const read = Effect.fnUntraced(
    function*<E, R>(key: typeof Key.Type, authorize: Effect.Effect<void, E, R>, load: Effect.Effect<A, E, R>) {
      const id = yield* identify(key)
      yield* authorize
      if (!Number.isSafeInteger(capacity) || capacity < 1 || !Number.isSafeInteger(ttlMs) || ttlMs < 1) {
        counts.bypasses++
        return yield* load
      }

      const now = yield* Clock.currentTimeMillis
      const cached = entries.get(id)
      if (cached && cached.expires > now) {
        counts.hits++
        return cached.value
      }

      counts.misses++
      entries.delete(id)
      const ticket = { id, resource: identity(key.resource) }

      return yield* Effect.acquireUseRelease(
        Effect.sync(() => loading.add(ticket)),
        () => Effect.gen(function*() {
          const value = yield* load
          // The load ran under an authorized check, so it equals a read that finished just before the invalidation.
          // Only the stale copy is withheld from the cache.
          if (!loading.has(ticket)) return value

          if (!entries.has(id) && entries.size >= capacity) {
            const oldest = entries.keys().next()
            if (!oldest.done) {
              entries.delete(oldest.value)
              counts.evictions++
            }
          }

          entries.set(id, { expires: now + ttlMs, value, resource: ticket.resource })
          return value
        }),
        () => Effect.sync(() => loading.delete(ticket))
      )
    }
  )

  return {
    read,
    invalidate,
    purge: (key: typeof Key.Type) => identify(key).pipe(Effect.map((id) => {
      for (const load of loading) if (load.id === id) loading.delete(load)
      return entries.delete(id)
    })),
    stats: Effect.sync(() => ({ ...counts, size: entries.size, ttlMs, capacity }))
  }
}
