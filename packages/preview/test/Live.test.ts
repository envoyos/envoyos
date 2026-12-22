/**
 * Preview live streams send the hints production sends and react to sign-out and outdated releases.
 */
import { assert, it } from "@effect/vitest"
import type { Subscription } from "@envoyos/react/Live"
import { LiveMessage } from "@envoyos/sdk/Live"
import { Deferred, Effect, Fiber, Layer, Schema, Stream } from "effect"
import { KeyValueStore } from "effect/persistence"

import * as Live from "../src/Live.ts"
import type * as Settings from "../src/Settings.ts"
import * as Store from "../src/Store.ts"
import { actions, archiveNote, createNote } from "./example/actions.ts"
import { castOf } from "./example/cast.ts"
import { makeWorld } from "./example/world.ts"

type Status = Parameters<NonNullable<Subscription["onStatus"]>>[0]

const tab = Store.layer({
  app: "example",
  scenario: "typical",
  world: (now) => makeWorld(castOf("typical"), now),
  actions,
  session: "owner",
  liveApp: "example",
  now: 0
}).pipe(Layer.provide(KeyValueStore.layerMemory))

const live = (mode: Settings.LiveMode) => Store.configure((current) => ({ ...current, live: mode }))

// Watch the stream until `count` messages arrive, recording every status. Resolves `ready` on the first `connected`.
const watch = Effect.fnUntraced(function*(count: number, filter: Partial<Subscription> = {}) {
  const store = yield* Store.Store
  const statuses: Array<Status> = []
  const ready = yield* Deferred.make<void>()

  const messages = yield* Live.subscribe(store, {
    baseUrl: "http://preview.invalid/system",
    app: "example",
    ...filter,
    onStatus: (status) => {
      statuses.push(status)
      if (status === "connected") Deferred.doneUnsafe(ready, Effect.void)
    }
  }).pipe(Stream.take(count), Stream.runCollect, Effect.forkChild)

  yield* Deferred.await(ready)

  return { messages, statuses }
})

it.effect("announces an action's events in the hint shape production sends", () =>
  Effect.gen(function*() {
    const { messages } = yield* watch(2)

    yield* Store.act(createNote, "note-3", "Birthday")
    const received = yield* Fiber.join(messages)

    assert.deepStrictEqual(received, [
      { refresh: true },
      { app: "example", resource: "item", id: "note-3", name: "note.created", revision: 1 }
    ])
    assert.isTrue(received.every(Schema.is(LiveMessage)))
  }).pipe(Effect.provide(tab)))

it.effect("keeps hints for other resources off a filtered stream", () =>
  Effect.gen(function*() {
    const { messages } = yield* watch(2, { resource: "item", id: "note-1" })

    yield* Store.act(createNote, "note-3", "Birthday")
    yield* Store.act(archiveNote, "note-1")
    const received = yield* Fiber.join(messages)

    assert.deepStrictEqual(received.map((message) => "id" in message ? message.id : "refresh"), ["refresh", "note-1"])
  }).pipe(Effect.provide(tab)))

it.effect("drops hints while dropped and refreshes once it reconnects", () =>
  Effect.gen(function*() {
    const { messages, statuses } = yield* watch(3)

    yield* live("dropped")
    yield* Effect.yieldNow
    yield* Store.act(createNote, "note-3", "Birthday")
    yield* live("connected")
    yield* Store.act(archiveNote, "note-1")
    const received = yield* Fiber.join(messages)

    assert.deepStrictEqual(statuses, ["connecting", "connected", "disconnected", "connected"])
    assert.deepStrictEqual(received.map((message) => "id" in message ? message.id : "refresh"), [
      "refresh",
      "refresh",
      "note-1"
    ])
  }).pipe(Effect.provide(tab)))

it.effect("revokes the session and ends when signed out", () =>
  Effect.gen(function*() {
    const { messages, statuses } = yield* watch(10)

    yield* live("signedOut")
    const received = yield* Fiber.join(messages)

    assert.deepStrictEqual(received, [{ refresh: true }, { revoked: true }])
    assert.strictEqual(statuses.at(-1), "revoked")
  }).pipe(Effect.provide(tab)))

it.effect("reports a closed stream when the release is outdated", () =>
  Effect.gen(function*() {
    const { messages, statuses } = yield* watch(2)

    yield* live("outdated")
    yield* Store.act(createNote, "note-3", "Birthday")
    yield* Effect.yieldNow
    yield* Fiber.interrupt(messages)

    assert.strictEqual(statuses.at(-1), "closed")
  }).pipe(Effect.provide(tab)))
