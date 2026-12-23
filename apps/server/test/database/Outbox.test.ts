import { NodeServices } from "@effect/platform-node"
import * as PgClient from "@effect/sql-pg/PgClient"
import { assert, layer } from "@effect/vitest"
import { secretHex } from "@envoyos/crypto/Random"
import { databaseName, provision } from "@envoyos/host/AppDatabase"
import { migrate } from "@envoyos/runtime/Database"
import * as Outbox from "@envoyos/runtime/Outbox"
import { OwnerId } from "@envoyos/sdk/Identifiers"
import { expectFailure } from "@envoyos/testing/Failures"
import { Clock, Deferred, Effect, Fiber, Layer, Redacted, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { TestFailure } from "../fixtures/TestFailure.ts"
import { workerCluster } from "../setup/Postgres.ts"

const database = Layer.unwrap(Effect.gen(function*() {
  const { address, container } = yield* workerCluster
  const id = randomUUID()
  const name = databaseName(id)
  const password = secretHex()
  const migrator = secretHex()
  yield* provision(container, id, password, migrator, undefined, "workspace")

  const pool = (role: string, secret: string) => PgClient.layer({
    url: Redacted.make("postgresql://" + role + ":" + secret + "@" + address + "/" + name),
    maxConnections: 2
  })
  yield* migrate("journal", [
    { version: 1, sql: "CREATE TABLE notes (title text)" },
    { version: 2, sql: Outbox.migration }
  ]).pipe(Effect.provide(pool(name + "_m", migrator)))

  return pool(name, password)
})).pipe(Layer.provide(NodeServices.layer))

const intent = (): Outbox.Intent => ({
  installation: randomUUID(),
  owner: OwnerId.make(randomUUID()),
  revision: 1,
  request: { job: "note.index", version: 1, key: "note:1", input: { noteId: "1" } }
})

layer(database, { timeout: "90 seconds" })("Installed app outbox", (it) => {
  it.effect("commits an intent with its domain row and recovers an acknowledgment lost after acceptance", () =>
    Effect.gen(function*() {
      const sql = yield* SqlClient.SqlClient
      const [permissions] = yield* sql`SELECT
        has_database_privilege('workspace','CONNECT') AS core,
        has_schema_privilege('public','CREATE') AS ddl`
      assert.deepStrictEqual(permissions, { core: false, ddl: false })

      const item = intent()
      const save = Effect.gen(function*() {
        yield* sql`INSERT INTO notes VALUES ('draft')`
        yield* Outbox.enqueue(item)
      })
      const rollback = new TestFailure({ reason: "rollback" })
      assert.strictEqual(
        yield* Effect.flip(sql.withTransaction(save.pipe(Effect.andThen(Effect.fail(rollback))))),
        rollback
      )
      assert.isNull(yield* Outbox.inspect(item))
      assert.isEmpty(yield* sql`SELECT * FROM notes WHERE title='draft'`)
      yield* Outbox.enqueue(item).pipe(expectFailure({ _tag: "OutboxError", reason: "Invalid" }))

      yield* sql.withTransaction(save)
      assert.strictEqual(yield* Outbox.dispatch(randomUUID(), () => Effect.die("wrong app")), 0)
      const run = randomUUID()
      // The forked handler only records the request, so a wrong one fails in this fiber instead of hanging it.
      const accepted = yield* Deferred.make<unknown>()
      const worker = yield* Outbox.dispatch(
        item.installation,
        (request) => Deferred.succeed(accepted, request).pipe(Effect.andThen(Effect.never))
      ).pipe(Effect.forkChild)

      assert.deepStrictEqual(yield* Deferred.await(accepted), item)
      yield* Fiber.interrupt(worker)
      const redeliver = Outbox.dispatch(item.installation, (request) => {
        assert.deepStrictEqual(request, item)
        return Effect.succeed(run)
      })
      assert.strictEqual(yield* redeliver, 0)
      yield* TestClock.adjust("30 seconds")
      assert.strictEqual(yield* redeliver, 1)
      assert.strictEqual(yield* redeliver, 0)
      assert.containsSubset(yield* Outbox.inspect(item), { status: "acknowledged", attempts: 2, run })
      assert.lengthOf(yield* sql`SELECT * FROM notes WHERE title='draft'`, 1)

      yield* sql.withTransaction(Outbox.enqueue(item))
      const different = { ...item, request: { ...item.request, input: { noteId: "2" } } }
      yield* sql.withTransaction(Outbox.enqueue(different)).pipe(
        expectFailure({ _tag: "OutboxError", reason: "Conflict" })
      )
    }))

  it.effect("waits after a transient failure and preserves a refusal until an explicit retry", () =>
    Effect.gen(function*() {
      const sql = yield* SqlClient.SqlClient
      const item = intent()
      yield* sql.withTransaction(Outbox.enqueue(item))

      yield* Outbox.dispatch(item.installation, () => Effect.fail(new Outbox.OutboxError({ reason: "Limited" })))
      const refused = Outbox.dispatch(
        item.installation,
        () => Effect.fail(new Outbox.OutboxError({ reason: "Denied" }))
      )
      assert.strictEqual(yield* refused, 0)
      yield* TestClock.adjust("1 second")
      assert.strictEqual(yield* refused, 1)
      yield* TestClock.adjust("31 days")
      yield* Outbox.prune()
      assert.strictEqual(yield* refused, 0)
      assert.containsSubset(yield* Outbox.inspect(item), { status: "refused", reason: "Denied" })

      yield* Outbox.retry(item)
      yield* Outbox.prune()
      const ack = Outbox.dispatch(item.installation, () => Effect.succeed(randomUUID()))
      assert.strictEqual(yield* ack, 1)
      assert.containsSubset(yield* Outbox.inspect(item), { status: "acknowledged" })
      yield* Outbox.retry(item).pipe(expectFailure({ _tag: "OutboxError", reason: "Conflict" }))

      yield* TestClock.adjust("31 days")
      yield* Outbox.prune()
      assert.isNull(yield* Outbox.inspect(item))
    }))

  it.effect("replays a committed local result once across competing workers and refuses changed input", () =>
    Effect.gen(function*() {
      const sql = yield* SqlClient.SqlClient
      const now = yield* Clock.currentTimeMillis
      const key = { run: randomUUID(), step: "batch", digest: "original", deadline: now + 60000 }
      const write = sql`INSERT INTO notes VALUES ('batch')`.pipe(Effect.as("done"))
      const apply = Outbox.once(key, Schema.String, write)

      const rollback = new TestFailure({ reason: "rollback" })
      assert.strictEqual(
        yield* Effect.flip(sql.withTransaction(apply.pipe(Effect.andThen(Effect.fail(rollback))))),
        rollback
      )
      assert.isEmpty(yield* sql`SELECT * FROM notes WHERE title='batch'`)
      assert.deepStrictEqual(yield* Effect.all([apply, apply], { concurrency: 2 }), ["done", "done"])
      yield* Outbox.once({ ...key, digest: "changed" }, Schema.String, write).pipe(
        expectFailure({ _tag: "OutboxError", reason: "Conflict" })
      )
      yield* Outbox.prune()
      assert.strictEqual(yield* apply, "done")
      yield* TestClock.adjust("1 minute")
      yield* apply.pipe(expectFailure({ _tag: "OutboxError", reason: "Denied" }))
      assert.lengthOf(yield* sql`SELECT * FROM notes WHERE title='batch'`, 1)
    }))
})
