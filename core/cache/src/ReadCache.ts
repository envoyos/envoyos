/**
 * Bounded, revision-aware read caching with shared in-flight loads.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Cache, Clock, Context, Effect, Layer, Metric, Option, Schema, Semaphore } from "effect"
import { createHash } from "node:crypto"

import { cacheConfig, connectValkey } from "./CacheConfig.ts"

const policies = {
  settings: { capacity: 512, ttl: 60000 },
  search: { capacity: 128, ttl: 15000 },
  // A provider's answer for one viewer and batch. The key carries the provider and link revisions.
  references: { capacity: 256, ttl: 15000 },
  // A query vector depends only on the model and the query text, so it outlives the ranks built from it.
  "search.query-vector": { capacity: 256, ttl: 600000 }
}

type Operation = keyof typeof policies

/**
 * Inputs that isolate cached results by app, audience and source revision.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ReadKey = {
  readonly operation: Operation
  readonly app: string
  readonly audience: string
  readonly revision: string | number
  readonly args: ReadonlyArray<string | number | boolean | null>
}

// Valkey holds the encoded entry. The local cell keeps the decoded value, so a local hit decodes nothing.
const entry = Schema.fromJsonString(Schema.Struct({ expiresAt: Schema.Int, value: Schema.String }))

const local = (policy: typeof policies[Operation]) => Cache.make({
  capacity: policy.capacity,
  timeToLive: policy.ttl,
  lookup: (_key: string) => Effect.sync(() => ({
    lock: Semaphore.makeUnsafe(1),
    loading: false,
    stored: undefined as { readonly expiresAt: number; readonly value: unknown } | undefined
  }))
})

const make = Effect.gen(function*() {
  const { profile, environment } = yield* cacheConfig
  const remote = profile !== "local" ? yield* connectValkey : undefined
  const caches = {
    settings: yield* local(policies.settings),
    search: yield* local(policies.search),
    references: yield* local(policies.references),
    "search.query-vector": yield* local(policies["search.query-vector"])
  }
  const counts = { hits: 0, misses: 0, evictions: 0, waits: 0, errors: 0, remoteHits: 0, remoteErrors: 0, loads: 0 }

  const prefix = (operation: Operation, app: string) =>
    "workspace:" + environment + ":" + encodeURIComponent(app) + ":" + operation + ":v1:"

  const stats = Effect.gen(function*() {
    const size = (yield* Cache.size(caches.settings)) + (yield* Cache.size(caches.search)) +
      (yield* Cache.size(caches.references)) + (yield* Cache.size(caches["search.query-vector"]))

    return {
      profile,
      ...counts,
      size,
      settingsTtlMs: policies.settings.ttl,
      searchTtlMs: policies.search.ttl,
      capacity: policies.search.capacity + policies.settings.capacity + policies.references.capacity +
        policies["search.query-vector"].capacity
    }
  })

  const remoteFailure = () => Effect.sync(() => {
    counts.remoteErrors++
  })

  const record = Effect.fnUntraced(function*(operation: Operation, result: "local" | "valkey" | "miss") {
    yield* Metric.update(
      Metric.withAttributes(Metric.counter("platform_cache_requests_total", { incremental: true }), {
        operation,
        result
      }),
      1
    )

    yield* Metric.update(
      Metric.gauge("platform_cache_hit_percent"),
      100 * (counts.hits + counts.remoteHits) / (counts.hits + counts.misses)
    )
  })

  const read = Effect.fnUntraced(
    function*<A, I, E, R>(input: ReadKey, schema: Schema.Codec<A, I>, load: Effect.Effect<A, E, R>) {
      const { operation, app, audience, revision, args } = input
      // A leaf package hashes with node:crypto directly instead of importing @envoyos/crypto.
      const key = prefix(operation, app) +
        createHash("sha256").update(JSON.stringify([audience, revision, args])).digest("hex")
      const cache = caches[operation]
      const policy = policies[operation]

      if (!(yield* Cache.has(cache, key)) && (yield* Cache.size(cache)) >= policy.capacity) counts.evictions++

      const cell = yield* Cache.get(cache, key)
      if (cell.loading) counts.waits++

      const codec = Schema.fromJsonString(schema)
      const decode = Schema.decodeUnknownOption(codec)

      const fill = Effect.gen(function*() {
        counts.misses++
        cell.loading = true

        const raw = remote ? yield* remote.get(key).pipe(Effect.catch(remoteFailure)) : undefined
        if (raw !== null && raw !== undefined) {
          const now = yield* Clock.currentTimeMillis
          const result = Schema.decodeUnknownOption(entry)(raw)
          if (Option.isSome(result) && result.value.expiresAt > now && result.value.expiresAt <= now + policy.ttl) {
            const decoded = decode(result.value.value)
            if (Option.isSome(decoded)) {
              counts.remoteHits++
              cell.stored = { expiresAt: result.value.expiresAt, value: decoded.value }

              yield* record(operation, "valkey")

              return decoded.value
            }
          }
          counts.remoteErrors++
        }

        counts.loads++
        yield* record(operation, "miss")

        const value = yield* load.pipe(Effect.tapError(() =>
          Effect.sync(() => {
            counts.errors++
          })
        ))
        // Encoding checks the value against the schema even without Valkey, so a mismatched load is never kept.
        const encoded = Schema.encodeOption(codec)(value)
        if (Option.isNone(encoded)) {
          counts.errors++
          return value
        }

        const expiresAt = (yield* Clock.currentTimeMillis) + policy.ttl
        cell.stored = { expiresAt, value }
        if (remote && raw !== undefined && Option.getOrUndefined(yield* Cache.getSuccess(cache, key)) === cell) {
          yield* remote.put(key, Schema.encodeSync(entry)({ expiresAt, value: encoded.value }), policy.ttl).pipe(
            Effect.catch(remoteFailure)
          )
        }

        return value
      }).pipe(Effect.ensuring(Effect.sync(() => {
        cell.loading = false
      })))

      return yield* cell.lock.withPermits(1)(Effect.gen(function*() {
        if (cell.stored && cell.stored.expiresAt > (yield* Clock.currentTimeMillis)) {
          counts.hits++
          yield* record(operation, "local")

          // The key covers the operation and arguments, so every reader of this cell passes the same schema.
          return cell.stored.value as A
        }

        return yield* fill
      }))
    }
  )

  return { read, stats }
})

/**
 * Service that shares concurrent reads and checks each loaded or remote result against the caller's schema. Nothing
 * clears an entry before it expires, so every dependency of a result belongs in its key's `audience` or `revision`.
 * Callers must still check current access.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class ReadCache extends Context.Service<ReadCache, Effect.Success<typeof make>>()("@envoyos/cache/ReadCache") {
  static readonly layer = Layer.effect(ReadCache, make)
}
