/**
 * Sync against PostgreSQL: receipt replays, incremental pulls and the fence around revoked or foreign devices.
 */
import { assert, layer } from "@effect/vitest"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect, Layer } from "effect"
import { randomUUID } from "node:crypto"

import { migrate } from "../../src/Database.ts"
import * as Sync from "../../src/Sync.ts"
import { database } from "../fixtures/Database.ts"

const migrated = Layer.effectDiscard(migrate("notes", [{ version: 1, sql: Sync.migration }])).pipe(
  Layer.provideMerge(database)
)

// Each test writes to its own stream, so tests share one database.
const enrolled = Effect.gen(function*() {
  const stream = "notes:" + randomUUID()
  const device = randomUUID()
  yield* Sync.enroll(stream, "owner", device)

  const write = (id: string, base: number, title: string) =>
    Sync.push(stream, "owner", { device, operation: randomUUID(), id, base, value: { title } })

  return { stream, device, write }
})

layer(migrated, { timeout: "90 seconds" })("Sync", (it) => {
  it.effect("replays an accepted operation with its original revision and writes nothing new", () =>
    Effect.gen(function*() {
      const { stream, device } = yield* enrolled
      const mutation = { device, operation: randomUUID(), id: randomUUID(), base: 0, value: { title: "First" } }

      const accepted = yield* Sync.push(stream, "owner", mutation)
      const replayed = yield* Sync.push(stream, "owner", mutation)
      const changes = yield* Sync.pull(stream, "owner", { device, cursor: null })

      assert.deepStrictEqual(accepted, { _tag: "Accepted", operation: mutation.operation, revision: 1 })
      assert.deepStrictEqual(replayed, accepted)
      assert.strictEqual(changes.cursor.offset, 1)
      assert.lengthOf(changes.documents, 1)
    }))

  it.effect("sends a current cursor only later revisions and an old cursor a full replacement", () =>
    Effect.gen(function*() {
      const { stream, device, write } = yield* enrolled
      const first = randomUUID()
      const second = randomUUID()
      yield* write(randomUUID(), 0, "Unchanged")
      yield* write(first, 0, "One")
      const { cursor } = yield* Sync.pull(stream, "owner", { device, cursor: null })
      yield* write(second, 0, "Two")
      yield* write(first, 2, "One, edited")

      const current = yield* Sync.pull(stream, "owner", { device, cursor })
      const old = yield* Sync.pull(stream, "owner", { device, cursor }, { window: 1 })
      const foreign = yield* Sync.pull(stream, "owner", { device, cursor: { ...cursor, generation: randomUUID() } })

      assert.deepStrictEqual(
        [current.reset, current.documents.map(({ id, revision }) => [id, revision])],
        [false, [[second, 3], [first, 4]]]
      )
      assert.deepStrictEqual([old.reset, old.documents.length], [true, 3])
      assert.deepStrictEqual([foreign.reset, foreign.documents.length], [true, 3])
    }))

  it.effect("refuses to create a record by deleting it", () =>
    Effect.gen(function*() {
      const { stream, device } = yield* enrolled

      yield* Sync.push(stream, "owner", { device, operation: randomUUID(), id: randomUUID(), base: 0, value: null })
        .pipe(expectFailure({ _tag: "SyncRejected", reason: "InvalidDocument" }))
    }))

  it.effect("fences a revoked device's pushes, pulls and receipt replays", () =>
    Effect.gen(function*() {
      const { stream, device } = yield* enrolled
      const mutation = { device, operation: randomUUID(), id: randomUUID(), base: 0, value: { title: "First" } }
      yield* Sync.push(stream, "owner", mutation)

      yield* Sync.revoke(stream, "owner", device)

      yield* Sync.push(stream, "owner", mutation).pipe(expectFailure({ _tag: "SyncRejected", reason: "Revoked" }))
      yield* Sync.push(stream, "owner", { ...mutation, operation: randomUUID(), id: randomUUID() }).pipe(
        expectFailure({ _tag: "SyncRejected", reason: "Revoked" })
      )
      yield* Sync.pull(stream, "owner", { device, cursor: null }).pipe(
        expectFailure({ _tag: "SyncRejected", reason: "Revoked" })
      )
      yield* Sync.enroll(stream, "owner", device).pipe(expectFailure({ _tag: "SyncRejected", reason: "Revoked" }))
      assert.deepStrictEqual(
        (yield* Sync.devices(stream, "owner")).map(({ revoked }) => revoked),
        [true]
      )
    }))

  it.effect("treats a device another principal enrolled as unknown", () =>
    Effect.gen(function*() {
      const { stream, device } = yield* enrolled
      const mutation = { device, operation: randomUUID(), id: randomUUID(), base: 0, value: { title: "Guest" } }

      yield* Sync.push(stream, "guest", mutation).pipe(
        expectFailure({ _tag: "SyncRejected", reason: "UnknownDevice" })
      )
      yield* Sync.pull(stream, "guest", { device, cursor: null }).pipe(
        expectFailure({ _tag: "SyncRejected", reason: "UnknownDevice" })
      )
      yield* Sync.revoke(stream, "guest", device).pipe(
        expectFailure({ _tag: "SyncRejected", reason: "UnknownDevice" })
      )
      assert.isEmpty(yield* Sync.devices(stream, "guest"))
      assert.deepStrictEqual((yield* Sync.devices(stream, "owner")).map(({ revoked }) => revoked), [false])
    }))
})
