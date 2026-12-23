/**
 * The job outbox against PostgreSQL: delivery backoff, the attempt limit, claim batches and receipt cleanup.
 */
import { assert, layer } from "@effect/vitest"
import { OwnerId } from "@envoyos/sdk/Identifiers"
import { expectFailure } from "@envoyos/testing/Failures"
import { Clock, Deferred, Effect, Fiber, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { migrate } from "../../src/Database.ts"
import * as Outbox from "../../src/Outbox.ts"
import { database } from "../fixtures/Database.ts"

const migrated = Layer.effectDiscard(migrate("notes", [{ version: 1, sql: Outbox.migration }])).pipe(
  Layer.provideMerge(database)
)

// Each test uses its own installation, so tests share one database.
const intent = (installation: string, key = "note:1"): Outbox.Intent => ({
  installation,
  owner: OwnerId.make(randomUUID()),
  revision: 1,
  request: { job: "note.index", version: 1, key, input: { noteId: key } }
})

const enqueued = Effect.fnUntraced(function*(...keys: Array<string>) {
  const sql = yield* SqlClient.SqlClient
  const installation = randomUUID()
  const intents = keys.map((key) => intent(installation, key))
  yield* sql.withTransaction(Effect.forEach(intents, Outbox.enqueue, { discard: true }))

  return { installation, intents }
})

const unavailable = () => Effect.fail(new Outbox.OutboxError({ reason: "Unavailable" }))

layer(migrated, { timeout: "90 seconds" })("Outbox", (it) => {
  it.effect("doubles the wait after each transient failure and refuses the intent after eight attempts", () =>
    Effect.gen(function*() {
      const { installation, intents: [item] } = yield* enqueued("note:1")
      const waits = [1000, 2000, 4000, 8000, 16000, 32000, 64000]

      for (const [attempt, wait] of waits.entries()) {
        assert.strictEqual(yield* Outbox.dispatch(installation, unavailable), 1)
        const due = (yield* Clock.currentTimeMillis) + wait

        assert.containsSubset(yield* Outbox.inspect(item), { status: "pending", attempts: attempt + 1, due })
        yield* TestClock.adjust(wait - 1)
        assert.strictEqual(yield* Outbox.dispatch(installation, unavailable), 0)
        yield* TestClock.adjust(1)
      }
      assert.strictEqual(yield* Outbox.dispatch(installation, unavailable), 1)

      assert.containsSubset(yield* Outbox.inspect(item), {
        status: "refused",
        attempts: 8,
        reason: "Unavailable",
        due: null
      })
    }))

  it.effect("delivers an intent enqueued in the same process without waiting for the idle poll", () =>
    Effect.gen(function*() {
      const installation = randomUUID()
      const delivered = yield* Deferred.make<void>()
      const loop = yield* Outbox.run(
        installation,
        () => Deferred.succeed(delivered, undefined).pipe(Effect.as(randomUUID()))
      ).pipe(Effect.forkChild)

      // Idle long enough that the poll has backed off, then let the loop settle into its sleep. The test clock stands
      // still from here, so only a wake-up can deliver the intent.
      const settle = Effect.promise(() => new Promise((resolve) => setTimeout(resolve, 100)))
      for (let pass = 0; pass < 12; pass++) {
        yield* settle
        yield* TestClock.adjust("1 minute")
      }
      yield* settle
      const sql = yield* SqlClient.SqlClient
      yield* sql.withTransaction(Outbox.enqueue(intent(installation)))

      // The wake-up may come before the commit, so the loop looks again after its shortest wait.
      yield* TestClock.adjust("1 second")
      const settled = Effect.promise(() => new Promise((resolve) => setTimeout(resolve, 2000)))
      yield* Effect.raceFirst(Deferred.await(delivered), settled)

      assert.isTrue(yield* Deferred.isDone(delivered))
      yield* Fiber.interrupt(loop)
    }))

  it.effect("claims at most four due intents per call", () =>
    Effect.gen(function*() {
      const { installation } = yield* enqueued("a", "b", "c", "d", "e")
      const deliver = () => Effect.succeed(randomUUID())

      assert.strictEqual(yield* Outbox.dispatch(installation, deliver), 4)
      assert.strictEqual(yield* Outbox.dispatch(installation, deliver), 1)
      assert.strictEqual(yield* Outbox.dispatch(installation, deliver), 0)
    }))

  it.effect("keeps an intent pending when Core answers without a run ID", () =>
    Effect.gen(function*() {
      const { installation, intents: [item] } = yield* enqueued("note:1")

      yield* Outbox.dispatch(installation, () => Effect.succeed("accepted"))

      assert.containsSubset(yield* Outbox.inspect(item), { status: "pending", reason: "Unavailable", run: null })
    }))

  it.effect("refuses to dispatch inside a business transaction", () =>
    Effect.gen(function*() {
      const sql = yield* SqlClient.SqlClient
      const { installation } = yield* enqueued("note:1")

      yield* sql.withTransaction(Outbox.dispatch(installation, () => Effect.succeed(randomUUID()))).pipe(
        expectFailure({ _tag: "OutboxError", reason: "Invalid" })
      )
    }))

  // Advancing the test clock by a month takes several seconds against a live pool.
  it.effect("keeps a step receipt for 30 days after its deadline", () =>
    Effect.gen(function*() {
      const now = yield* Clock.currentTimeMillis
      const key = { run: randomUUID(), step: "batch", digest: "original", deadline: now + 60000 }
      yield* Outbox.once(key, Schema.String, Effect.succeed("done"))
      yield* TestClock.adjust(60000 + 30 * 86400000)

      assert.strictEqual((yield* Outbox.prune()).receipts, 0)
      yield* TestClock.adjust(1)
      assert.strictEqual((yield* Outbox.prune()).receipts, 1)
    }), 30000)
})
