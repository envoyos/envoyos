/**
 * Process-local cache for derived data in an installed application.
 * @stability unstable
 * @since 0.0.1
 */
import { AccessDenied } from "@envoyos/sdk/Access"
import type { Key } from "@envoyos/sdk/Cache"
import { Clock, Effect } from "effect"
import { InstalledSession } from "./Installed.ts"

/**
 * Allocate once per representation. Recheck access even on a hit. The loader must enforce local ACLs.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function make<A>(capacity = 128, ttlMs = 15000) {
  const entries = new Map<string, { expires: number; value: A }>()
  const counts = { hits: 0, misses: 0, evictions: 0, bypasses: 0 }
  const identify = Effect.fnUntraced(function*(key: typeof Key.Type) {
    const session = yield* InstalledSession
    const { installation, kind, id, revision, sensitivity } = key.resource
    if (session.installation !== installation) return yield* new AccessDenied()
    const result = yield* session.check(key.operation, kind + "/" + id)
    if (result.decision !== "allow") return yield* new AccessDenied()
    return JSON.stringify([
      installation,
      session.actor.kind,
      session.actor.id,
      session.revision,
      kind,
      id,
      revision,
      sensitivity,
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
      const value = yield* load
      if (entries.size >= capacity) {
        const oldest = entries.keys().next()
        if (!oldest.done) {
          entries.delete(oldest.value)
          counts.evictions++
        }
      }
      entries.set(id, { expires: now + ttlMs, value })
      return value
    }
  )
  return {
    read,
    purge: (key: typeof Key.Type) => identify(key).pipe(Effect.map((id) => entries.delete(id))),
    stats: Effect.sync(() => ({ ...counts, size: entries.size, ttlMs, capacity }))
  }
}
