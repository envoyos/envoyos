/**
 * Tests the read cache's coalescing, revision and expiry rules and the Valkey reconnect.
 */
import { assert, it } from "@effect/vitest"
import { ReadCache } from "@envoyos/cache/ReadCache"
import { connectWith } from "@envoyos/cache/Valkey"
import { ConfigProvider, Deferred, Effect, Fiber, FileSystem, Layer, Metric, Schema } from "effect"
import * as Redis from "effect/persistence/Redis"
import { TestClock } from "effect/testing"

import { TestFailure } from "../fixtures/TestFailure.ts"

const local = ReadCache.layer.pipe(
  Layer.provide([ConfigProvider.layer(ConfigProvider.fromUnknown({})), FileSystem.layerNoop({})])
)
const connected = Metric.gauge("platform_cache_remote_connected")
const scope = { operation: "search", app: "alpha", audience: "owner", revision: 1, args: ["settings"] } as const

it.effect("coalesces overlapping reads and releases interrupted or failed loads", () =>
  Effect.gen(function*() {
    const cache = yield* ReadCache
    const entered = yield* Deferred.make<void>()
    const release = yield* Deferred.make<void>()
    const first = yield* Effect.forkChild(cache.read(
      scope,
      Schema.String,
      Effect.gen(function*() {
        yield* Deferred.succeed(entered, undefined)
        yield* Deferred.await(release)
        return "one"
      })
    ))
    yield* Deferred.await(entered)
    const second = yield* Effect.forkChild(cache.read(scope, Schema.String, Effect.succeed("two")), {
      startImmediately: true
    })
    yield* Deferred.succeed(release, undefined)
    assert.strictEqual(yield* Fiber.join(first), "one")
    assert.strictEqual(yield* Fiber.join(second), "one")
    assert.strictEqual((yield* cache.stats).waits, 1)

    const next = { ...scope, revision: 2 }
    const blocked = yield* Deferred.make<void>()
    const interrupted = yield* Effect.forkChild(
      cache.read(next, Schema.String, Deferred.succeed(blocked, undefined).pipe(Effect.andThen(Effect.never)))
    )
    yield* Deferred.await(blocked)
    yield* Fiber.interrupt(interrupted)
    const offline = new TestFailure({ reason: "offline" })
    assert.strictEqual(yield* Effect.flip(cache.read(next, Schema.String, Effect.fail(offline))), offline)
    assert.strictEqual(yield* cache.read(next, Schema.String, Effect.succeed("recovered")), "recovered")
    assert.strictEqual((yield* cache.stats).errors, 1)
  }).pipe(Effect.provide(local)))

it.effect("keeps an old revision's fill from replacing a new value and preserves unrelated entries", () =>
  Effect.gen(function*() {
    const cache = yield* ReadCache
    const beta = { ...scope, app: "beta" }
    const next = { ...scope, revision: 2 }
    const entered = yield* Deferred.make<void>()
    const release = yield* Deferred.make<void>()
    const slow = yield* Effect.forkChild(cache.read(
      scope,
      Schema.String,
      Effect.gen(function*() {
        yield* Deferred.succeed(entered, undefined)
        yield* Deferred.await(release)
        return "before"
      })
    ))
    yield* Deferred.await(entered)
    yield* cache.read(beta, Schema.String, Effect.succeed("beta"))
    assert.strictEqual(yield* cache.read(next, Schema.String, Effect.succeed("after")), "after")
    yield* Deferred.succeed(release, undefined)
    assert.strictEqual(yield* Fiber.join(slow), "before")

    const read = (key: typeof next | typeof beta) => cache.read(key, Schema.String, Effect.succeed("uncached"))
    assert.strictEqual(yield* read(next), "after")
    assert.strictEqual(yield* read(beta), "beta")
    assert.strictEqual(
      yield* cache.read({ ...next, audience: "guest" }, Schema.String, Effect.succeed("guest")),
      "guest"
    )
  }).pipe(Effect.provide(local)))

it.effect("bounds search entries and expires them independently of settings", () =>
  Effect.gen(function*() {
    const cache = yield* ReadCache
    const load = (index: number) => cache.read({ ...scope, args: [index] }, Schema.Int, Effect.succeed(index))
    yield* cache.read({ ...scope, operation: "settings" }, Schema.String, Effect.succeed("timezone"))
    yield* Effect.forEach(Array.from({ length: 129 }, (_, index) => index), load, { discard: true })
    assert.strictEqual((yield* cache.stats).evictions, 1)
    assert.strictEqual((yield* cache.stats).size, 129)
    const read = cache.read({ ...scope, args: [128] }, Schema.Int, Effect.succeed(-1))
    assert.strictEqual(yield* read, 128)
    yield* TestClock.adjust("16 seconds")
    assert.strictEqual(yield* read, -1)
    assert.strictEqual(
      yield* cache.read({ ...scope, operation: "settings" }, Schema.String, Effect.succeed("changed")),
      "timezone"
    )
  }).pipe(Effect.provide(local)))

it.effect("reconnects after a failed first connection and reports a dropped one", () =>
  Effect.gen(function*() {
    let attempts = 0
    let offline = false
    const send = <A>() =>
      Effect.suspend(() =>
        offline ? Effect.fail(new Redis.RedisError({ cause: "offline" })) : Effect.succeed("PONG" as A)
      )
    const layer = Layer.effect(
      Redis.Redis,
      Effect.suspend(() =>
        attempts++ === 0
          ? Effect.fail(new TestFailure({ reason: "refused" }))
          : Redis.make({
            send,
            subscribe: () => Effect.succeed(Effect.void),
            connect: Effect.succeed({ send, close: Effect.void })
          })
      )
    )
    const valkey = yield* connectWith(layer)

    const failure = yield* Effect.flip(valkey.send("PING"))
    assert.strictEqual(failure._tag, "CacheUnavailable")

    yield* TestClock.adjust("1 second")
    yield* valkey.ready
    assert.strictEqual(yield* valkey.send("PING"), "PONG")
    assert.strictEqual((yield* Metric.value(connected)).value, 1)

    // Node Redis reconnects in place, so only a failing command shows the dropped connection.
    offline = true
    yield* TestClock.adjust("5 seconds")
    assert.strictEqual((yield* Metric.value(connected)).value, 0)

    offline = false
    yield* TestClock.adjust("5 seconds")
    assert.strictEqual((yield* Metric.value(connected)).value, 1)
  }).pipe(Effect.scoped))
