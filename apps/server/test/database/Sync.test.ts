import { NodeServices } from "@effect/platform-node"
import * as PgClient from "@effect/sql-pg/PgClient"
import { assert, layer } from "@effect/vitest"
import { secretHex } from "@envoyos/crypto/Random"
import { migrate } from "@envoyos/runtime/Database"
import * as Sync from "@envoyos/runtime/Sync"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect, Layer, Redacted } from "effect"
import { SqlClient } from "effect/sql"
import { randomUUID } from "node:crypto"

import { databaseName, provision } from "../../../../scripts/host/AppOperator.ts"
import { workerCluster } from "../setup/Postgres.ts"

const database = Layer.unwrap(Effect.gen(function*() {
  const { address, container } = yield* workerCluster
  const id = randomUUID()
  const name = databaseName(id)
  const password = secretHex()
  const migrator = secretHex()
  yield* provision(container, id, password, migrator, undefined, "workspace")

  const pool = (role: string, secret: string) =>
    PgClient.layer({
      url: Redacted.make("postgresql://" + role + ":" + secret + "@" + address + "/" + name),
      maxConnections: 2
    })
  yield* migrate("notes", [{ version: 1, sql: Sync.migration }]).pipe(Effect.provide(pool(name + "_m", migrator)))

  return pool(name, password)
})).pipe(Layer.provide(NodeServices.layer))

layer(database, { timeout: "90 seconds" })("Installed app sync", (it) => {
  it.effect("pages a reset in revision order and lands on the stream cursor", () =>
    Effect.gen(function*() {
      const sql = yield* SqlClient.SqlClient
      const stream = "notes:" + randomUUID()
      const device = randomUUID()
      yield* Sync.enroll(stream, "owner", device)
      yield* sql`UPDATE sync_streams SET cursor=1200 WHERE stream=${stream}`
      yield* sql`
        INSERT INTO sync_heads(stream,id,revision,value)
        SELECT ${stream}, gen_random_uuid(), revision, jsonb_build_object('title', revision::text)
        FROM generate_series(1, 1200) AS revision`

      const first = yield* Sync.pull(stream, "owner", { device, cursor: null })
      const page = (after: number) =>
        Sync.pull(stream, "owner", { device, cursor: null, page: { generation: first.cursor.generation, after } })
      const second = yield* page(500)
      const third = yield* page(1000)

      assert.deepStrictEqual(
        [first, second, third].map(({ documents, next, reset }) => [documents.length, next, reset]),
        [[500, 500, true], [500, 1000, false], [200, null, false]]
      )
      assert.deepStrictEqual(third.documents.at(-1)?.revision, 1200)
      assert.deepStrictEqual(third.cursor.offset, 1200)

      const moved = yield* Sync.pull(stream, "owner", {
        device,
        cursor: null,
        page: { generation: randomUUID(), after: 500 }
      })
      assert.deepStrictEqual([moved.reset, moved.documents[0]?.revision], [true, 1])
    }))

  it.effect("replays a conflicting operation as a conflict and refuses its ID with another base", () =>
    Effect.gen(function*() {
      const stream = "notes:" + randomUUID()
      const device = randomUUID()
      const id = randomUUID()
      yield* Sync.enroll(stream, "owner", device)

      const created = yield* Sync.push(stream, "owner", {
        device,
        operation: randomUUID(),
        id,
        base: 0,
        value: { title: "First" }
      })
      assert.deepStrictEqual(created._tag === "Accepted" && created.revision, 1)

      const stale = { device, operation: randomUUID(), id, base: 0, value: { title: "Stale" } }
      const conflict = yield* Sync.push(stream, "owner", stale)
      const replay = yield* Sync.push(stream, "owner", stale)

      assert.deepStrictEqual(conflict, {
        _tag: "Conflict",
        attempted: stale,
        current: { id, revision: 1, value: { title: "First" } }
      })
      assert.deepStrictEqual(replay, conflict)
      yield* Sync.push(stream, "owner", { ...stale, base: 1 }).pipe(
        expectFailure({ _tag: "SyncRejected", reason: "ReusedOperation" })
      )
    }))
})
