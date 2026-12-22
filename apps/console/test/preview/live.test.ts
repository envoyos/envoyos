/** Simulated live events refresh the reads they name. */
import { assert, it } from "@effect/vitest"
import { queryKeys } from "@envoyos/client/QueryKeys"
import * as Live from "@envoyos/preview/Live"
import * as Store from "@envoyos/preview/Store"
import { Deferred, Effect, Fiber, Layer, Stream } from "effect"
import { KeyValueStore } from "effect/persistence"

import { hintKeys } from "../../src/lib/liveKeys.ts"
import { advanceUpload } from "../../src/preview/actions/data.ts"
import { advanceRun, requestApproval } from "../../src/preview/actions/execution.ts"
import { previewId } from "../../src/preview/ids.ts"
import { storeLayer } from "../../src/preview/install.ts"

const now = Date.UTC(2026, 11, 22, 9)

const tab = storeLayer("household", now).pipe(Layer.provide(KeyValueStore.layerMemory))

// Collect the keys the next `count` hints invalidate, after the stream reports connected.
const invalidated = Effect.fnUntraced(function*(count: number, act: Effect.Effect<unknown, unknown, Store.Store>) {
  const store = yield* Store.Store
  const ready = yield* Deferred.make<void>()
  const messages = yield* Live.subscribe(store, {
    baseUrl: "http://preview.invalid/system",
    app: "system",
    onStatus: (status) => {
      if (status === "connected") Deferred.doneUnsafe(ready, Effect.void)
    }
  }).pipe(Stream.drop(1), Stream.take(count), Stream.runCollect, Effect.forkChild)

  yield* Deferred.await(ready)
  yield* act

  return (yield* Fiber.join(messages)).flatMap((message) => "revoked" in message ? [] : hintKeys(message))
})

it.effect("a progressing run refreshes the run and the runs list", () =>
  Effect.gen(function*() {
    const run = previewId("run", 0)
    const keys = yield* invalidated(1, Store.act(advanceRun, run))

    assert.includeMembers(keys, [...queryKeys.runs.changed(run)])
  }).pipe(Effect.provide(tab)))

it.effect("an arriving approval refreshes approvals, runs and the inbox", () =>
  Effect.gen(function*() {
    const keys = yield* invalidated(3, Store.act(requestApproval))

    assert.includeMembers(keys, [
      ...queryKeys.approvals.changed(previewId("approval", 1_000_003)),
      ...queryKeys.runs.list,
      ...queryKeys.notifications.invalidate
    ])
  }).pipe(Effect.provide(tab)))

it.effect("a progressing upload refreshes uploads and storage", () =>
  Effect.gen(function*() {
    const upload = previewId("upload", 2)
    const keys = yield* invalidated(1, Store.act(advanceUpload, upload))

    assert.includeMembers(keys, [...queryKeys.uploads.changed(upload), ...queryKeys.storage.invalidate])
  }).pipe(Effect.provide(tab)))
