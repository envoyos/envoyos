/**
 * Tests the live update stream's coalescing, overflow and idle checks.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { Unauthorized } from "@envoyos/sdk/Errors"
import { ConfigProvider, Effect, Fiber, Layer, Option, Queue, Stream } from "effect"
import { TestClock } from "effect/testing"

import { LiveSettings } from "../../src/config/LiveSettings.ts"
import { connect, follow } from "../../src/modules/live/Http.ts"
import { LiveUpdates } from "../../src/modules/live/LiveUpdates.ts"

const local = LiveUpdates.layer.pipe(
  Layer.provide([
    NodeServices.layer,
    ConfigProvider.layer(ConfigProvider.fromUnknown({})),
    Layer.succeed(LiveSettings, { transport: Option.none() })
  ])
)

it.effect("coalesces revisions and refreshes only the slow browser after overflow", () =>
  Effect.gen(function*() {
    const { publish, subscribe } = yield* LiveUpdates
    const slow = yield* subscribe(() => true)
    const active = yield* subscribe((hint) => hint.app === "alpha")
    const hint = { app: "alpha", resource: "item", id: "record", revision: 3, name: "fixture.item.updated" }
    const event = { ...hint, payload: "private" }

    yield* publish(event)
    yield* publish({ ...event, revision: 1 })
    yield* publish({ ...event, app: "beta" })
    assert.deepStrictEqual(yield* active, { refresh: false, hints: [hint], revalidate: false })

    for (let revision = 4; revision < 80; revision++) {
      yield* publish({ ...event, revision })
      assert.deepStrictEqual(yield* active, { refresh: false, hints: [{ ...hint, revision }], revalidate: false })
    }

    assert.deepStrictEqual(yield* slow, { refresh: true, hints: [], revalidate: false })
    yield* publish(hint)
    assert.deepStrictEqual(yield* slow, { refresh: false, hints: [hint], revalidate: false })
  }).pipe(Effect.provide(local)))

it.effect("checks an idle stream once a minute and ends it when a session ends", () =>
  Effect.gen(function*() {
    const { subscribe } = yield* LiveUpdates
    const ended = yield* Queue.sliding<void>(1)
    const owner = { kind: "owner", principal: "owner" } as const
    let checks = 0
    let signedOut = false
    const authorize = Effect.suspend(() => {
      checks++
      return signedOut ? Effect.fail(new Unauthorized()) : Effect.succeed(owner)
    })
    const read = yield* subscribe(() => true, Effect.raceFirst(Queue.take(ended), Effect.sleep("60 seconds")))
    const messages = yield* follow(owner, authorize, read).pipe(Stream.runCollect, Effect.forkChild)

    yield* TestClock.adjust("59 seconds")
    assert.strictEqual(checks, 0)
    yield* TestClock.adjust("1 second")
    assert.strictEqual(checks, 1)

    signedOut = true
    yield* Queue.offer(ended, undefined)
    assert.deepStrictEqual(yield* Fiber.join(messages), [{ refresh: true }, { revoked: true }])
    assert.strictEqual(checks, 2)
  }).pipe(Effect.provide(local)))

it.effect("answers a connect during an outage as unavailable and a refusal as itself", () =>
  Effect.gen(function*() {
    const outage = yield* Effect.flip(connect(Effect.fail(new Error("database unavailable"))))
    const refusal = yield* Effect.flip(connect(Effect.fail(new Unauthorized())))

    assert.strictEqual(outage._tag, "Unavailable")
    assert.strictEqual(refusal._tag, "Unauthorized")
  }))
