import { NodeServices } from "@effect/platform-node"
import * as PgClient from "@effect/sql-pg/PgClient"
import { assert, layer } from "@effect/vitest"
import { secretHex } from "@envoyos/crypto/Random"
import { Clock, Deferred, Effect, Fiber, Layer, Redacted, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { migrate } from "../../../../packages/runtime/src/Database.ts"
import * as Outbox from "../../../../packages/runtime/src/Outbox.ts"
import { databaseName, docker, provision } from "../../../../scripts/host/AppOperator.ts"

const database = Layer.unwrap(Effect.gen(function*() {
  const pg = yield* Effect.acquireRelease(
    docker([
      "run",
      "--rm",
      "-d",
      "-p",
      "127.0.0.1::5432",
      "-e",
      "POSTGRES_PASSWORD=" + secretHex(),
      "pgvector/pgvector:1.0.0-pg19-trixie"
    ]),
    (id) => docker(["rm", "-fv", id]).pipe(Effect.orDie)
  )
  yield* docker([
    "exec",
    pg,
    "sh",
    "-ec",
    "for i in $(seq 1 40); do pg_isready -h 127.0.0.1 -U postgres && exit 0; sleep 1; done; exit 1"
  ])
  yield* docker(
    [
      "exec",
      "-i",
      pg,
      "psql",
      "-XwqAt",
      "-v",
      "ON_ERROR_STOP=1",
      "-U",
      "postgres"
    ],
    `CREATE DATABASE workspace;
      REVOKE CONNECT ON DATABASE workspace, postgres, template1 FROM PUBLIC;`
  )

  const id = randomUUID()
  const name = databaseName(id)
  const password = secretHex()
  const migrator = secretHex()
  yield* provision(pg, id, password, migrator)
  const address = yield* docker(["port", pg, "5432"])
  if (!/^127\.0\.0\.1:\d+$/.test(address)) return yield* Effect.fail("Expected a loopback database")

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
  owner: randomUUID(),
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
      yield* Effect.flip(sql.withTransaction(save.pipe(Effect.andThen(Effect.fail("rollback")))))
      assert.isNull(yield* Outbox.inspect(item))
      assert.isEmpty(yield* sql`SELECT * FROM notes WHERE title='draft'`)
      assert.containsSubset(yield* Effect.flip(Outbox.enqueue(item)), { reason: "Invalid" })

      yield* sql.withTransaction(save)
      assert.strictEqual(yield* Outbox.dispatch(randomUUID(), () => Effect.die("wrong app")), 0)
      const run = randomUUID()
      const accepted = yield* Deferred.make<void>()
      const worker = yield* Outbox.dispatch(item.installation, (request) => Effect.gen(function*() {
        assert.deepStrictEqual(request, item)
        yield* Deferred.succeed(accepted, undefined)
        return yield* Effect.never
      })).pipe(Effect.forkChild)

      yield* Deferred.await(accepted)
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
      assert.containsSubset(yield* Effect.flip(sql.withTransaction(Outbox.enqueue(different))), { reason: "Conflict" })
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
      assert.containsSubset(yield* Effect.flip(Outbox.retry(item)), { reason: "Conflict" })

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

      yield* Effect.flip(sql.withTransaction(apply.pipe(Effect.andThen(Effect.fail("rollback")))))
      assert.isEmpty(yield* sql`SELECT * FROM notes WHERE title='batch'`)
      assert.deepStrictEqual(yield* Effect.all([apply, apply], { concurrency: 2 }), ["done", "done"])
      assert.containsSubset(
        yield* Effect.flip(Outbox.once({ ...key, digest: "changed" }, Schema.String, write)),
        { reason: "Conflict" }
      )
      yield* Outbox.prune()
      assert.strictEqual(yield* apply, "done")
      yield* TestClock.adjust("1 minute")
      assert.containsSubset(yield* Effect.flip(apply), { reason: "Denied" })
      assert.lengthOf(yield* sql`SELECT * FROM notes WHERE title='batch'`, 1)
    }))
})
