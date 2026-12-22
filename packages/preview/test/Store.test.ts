/**
 * The preview store replays its saved log and settings and drops what no longer applies.
 */
import { assert, it } from "@effect/vitest"
import { Context, Effect, Layer, Schema, SubscriptionRef } from "effect"
import { KeyValueStore } from "effect/persistence"

import * as Settings from "../src/Settings.ts"
import * as Store from "../src/Store.ts"
import { actions, archiveNote, createNote } from "./example/actions.ts"
import { castOf } from "./example/cast.ts"
import { makeWorld, type World } from "./example/world.ts"

const now = Date.UTC(2026, 11, 22, 9)

const store = (options: { readonly actions?: ReadonlyArray<Store.AnyAction<World>> } = {}) =>
  Store.layer({
    app: "example",
    scenario: "typical",
    world: (at) => makeWorld(castOf("typical"), at),
    actions: options.actions ?? actions,
    session: "owner",
    now
  })

// One storage for every build, as one browser tab keeps one session storage across reloads.
const tab = Effect.map(Layer.build(KeyValueStore.layerMemory), (context) => Layer.succeedContext(context))

const load = (storage: Layer.Layer<KeyValueStore.KeyValueStore>, options?: Parameters<typeof store>[0]) =>
  Effect.provide(store(options).pipe(Layer.provide(storage)))

it.effect("replays the saved log and settings after a reload", () =>
  Effect.gen(function*() {
    const storage = yield* tab

    const before = yield* Effect.gen(function*() {
      yield* Store.act(createNote, "note-3", "Birthday")
      yield* Store.act(archiveNote, "note-1")
      yield* Store.configure((current) => Settings.setNetwork(current, "notes", "slow"))

      return yield* Store.read<World>()
    }).pipe(load(storage))

    const after = yield* Effect.gen(function*() {
      const { state } = yield* Store.Store
      const current = yield* SubscriptionRef.get(state)

      return { world: current.world, revision: current.revision, settings: yield* Store.settings }
    }).pipe(load(storage))

    assert.deepStrictEqual(after.world, before)
    assert.strictEqual(after.revision, 2)
    assert.deepStrictEqual(after.settings.network, { notes: "slow" })
  }))

it.effect("keeps a failed action out of the log and fails with its declared error", () =>
  Effect.gen(function*() {
    const storage = yield* tab

    const error = yield* Effect.flip(Store.act(archiveNote, "note-404")).pipe(load(storage))
    const revision = yield* Store.Store.use((current) => SubscriptionRef.get(current.state)).pipe(
      Effect.map((state) => state.revision),
      load(storage)
    )

    assert.strictEqual(error._tag, "Missing")
    assert.strictEqual(revision, 0)
  }))

it.effect("drops a saved action the app no longer defines", () =>
  Effect.gen(function*() {
    const storage = yield* tab

    yield* Effect.all([Store.act(createNote, "note-3", "Birthday"), Store.act(archiveNote, "note-3")]).pipe(
      load(storage)
    )
    const replayed = yield* Store.Store.use((current) => SubscriptionRef.get(current.state)).pipe(
      load(storage, { actions: [createNote] })
    )

    assert.deepStrictEqual(replayed.log.map((entry) => entry.name), ["notes.create"])
  }))

it.effect("starts fresh when the saved log cannot be read", () =>
  Effect.gen(function*() {
    const storage = yield* tab
    const kv = Context.get(yield* Layer.build(storage), KeyValueStore.KeyValueStore)
    yield* kv.set(Store.storagePrefix("example") + "typical:actions", "not json")

    const world = yield* Store.read<World>().pipe(load(storage))

    assert.strictEqual(world.notes.length, 2)
  }))

it.effect("logs entries the panel dispatches by name", () =>
  Effect.gen(function*() {
    const storage = yield* tab

    const { log } = yield* Effect.gen(function*() {
      const current = yield* Store.Store
      yield* current.dispatch(createNote("note-3", "Birthday"))

      return yield* SubscriptionRef.get(current.state)
    }).pipe(load(storage))

    assert.deepStrictEqual(log, [{ name: "notes.create", args: ["note-3", "Birthday"] }])
    assert.isTrue(Schema.is(Store.Entry)(log[0]))
  }))
