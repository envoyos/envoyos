import { NodeServices } from "@effect/platform-node"
import * as PgClient from "@effect/sql-pg/PgClient"
import { assert, layer } from "@effect/vitest"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { Database, type Transaction } from "@envoyos/database/Database"
import { databaseReason } from "@envoyos/database/DatabaseError"
import { TransactionHeld } from "@envoyos/database/Isolation"
import { checkSchema } from "@envoyos/database/migrations/Runner"
import { pruneIdempotency } from "@envoyos/database/Retention"
import { idempotency } from "@envoyos/database/schema/Idempotency"
import { deliveryPolicy } from "@envoyos/events/Events"
import { lifecycle } from "@envoyos/events/Lifecycle"
import { routes, subscribers } from "@envoyos/events/Schema"
import { devices } from "@envoyos/identity/access/Schema"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { DeviceId, OwnerId } from "@envoyos/sdk/Identifiers"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { waterfall } from "@envoyos/telemetry/tracing/Waterfall"
import { history, runs } from "@envoyos/workflows/Schema"
import { cosineDistance, eq } from "drizzle-orm"
import { getTableConfig } from "drizzle-orm/pg-core"
import { Cause, Clock, Effect, Exit, Layer, Tracer } from "effect"
import { HttpBody, HttpServerRequest } from "effect/http"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { consumers } from "../../src/modules/events/Dispatch.ts"
import { Items } from "../../src/modules/fixtures/Items.ts"
import { alphaItems, betaItems, demoItems } from "../../src/modules/fixtures/Schema.ts"
import { fixtureSources } from "../../src/modules/fixtures/Sources.ts"
import { providers } from "../../src/modules/workspace/Providers.ts"
import { runOnce } from "../../src/platform/http/Idempotency.ts"
import { subscriberTasks } from "../../src/roles/Scheduler.ts"
import { domain } from "../fixtures/Applications.ts"
import { closedColumnNames, installationUuids, openColumns, unindexedForeignKeys } from "../fixtures/Constraints.ts"
import { runtimeGrants } from "../fixtures/Grants.ts"
import { http } from "../setup/Http.ts"
import { Postgres } from "../setup/Postgres.ts"

const grant = Effect.fnUntraced(function*(app: string) {
  const db = yield* Database
  const token = opaqueToken()
  const id = DeviceId.make(randomUUID())
  yield* db.insert(devices).values({
    id,
    app,
    tokenDigest: sha256Base64Url(token),
    label: "test",
    kind: "device",
    actions: ["create"],
    nextPoll: 0,
    pairUntil: 0,
    owner: OwnerId.make(randomUUID()),
    expires: Number.MAX_SAFE_INTEGER
  })
  const headers = { authorization: "Bearer " + token }
  return {
    headers,
    id,
    request: HttpServerRequest.fromWeb(new Request("https://api." + domain, { method: "POST", headers }))
  }
})

layer(Postgres.layer, { timeout: "90 seconds" })("PostgreSQL", (it) => {
  it.effect("serializes competing Drizzle migrations and allows the runtime to verify both journals", () =>
    Effect.gen(function*() {
      const { reports, runtime } = yield* Postgres
      const [first, second] = reports
      assert.isTrue(first.applied.length === 0 || second.applied.length === 0)
      assert.isAtLeast(first.applied.length + second.applied.length, 2)
      yield* checkSchema(true).pipe(Effect.provide([runtime, NodeServices.layer]))
    }))

  it.effect("grants the runtime exactly the reviewed privileges on every Core table", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const fixtures = new Set([alphaItems, betaItems, demoItems].map((table) => {
        const config = getTableConfig(table)
        return config.schema + "." + config.name
      }))

      const { tables, granted, columns, audit } = yield* Effect.gen(function*() {
        const sql = yield* PgClient.PgClient

        // The metadata journals are granted by the migration runner, which the first case checks.
        const tables = yield* sql<{ name: string }>`
          SELECT n.nspname || '.' || c.relname AS name
          FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE c.relkind IN ('r', 'p') AND n.nspname NOT IN ('pg_catalog', 'information_schema', 'metadata')
        `
        const granted = yield* sql<{ name: string; privilege: string }>`
          SELECT table_schema || '.' || table_name AS name, privilege_type AS privilege
          FROM information_schema.role_table_grants WHERE grantee = 'runtime'
        `
        const columns = yield* sql<{ name: string; column: string; privilege: string }>`
          SELECT table_schema || '.' || table_name AS name, column_name AS column, privilege_type AS privilege
          FROM information_schema.column_privileges WHERE grantee = 'runtime'
        `

        // Audit rows are append-only for the runtime, so this function is its only way to prune them.
        const [audit] = yield* sql<{ allowed: boolean }>`
          SELECT has_function_privilege('runtime', 'core.prune_audit(bigint, integer)', 'EXECUTE') AS allowed
        `

        return { tables, granted, columns, audit }
      }).pipe(Effect.provide(runtime))

      const actual = new Map<string, Set<string>>()
      for (const row of granted) actual.set(row.name, (actual.get(row.name) ?? new Set()).add(row.privilege))

      // A table privilege shows up on every column as well, so keep only the column-only grants.
      const actualColumns = new Map<string, Map<string, Set<string>>>()
      for (const row of columns) {
        if (actual.get(row.name)?.has(row.privilege)) continue
        const table = actualColumns.get(row.name) ?? new Map<string, Set<string>>()
        actualColumns.set(row.name, table.set(row.column, (table.get(row.column) ?? new Set()).add(row.privilege)))
      }

      const problems: Array<string> = []
      const compare = (subject: string, expected: ReadonlyArray<string>, held: ReadonlySet<string>) => {
        for (const privilege of expected) if (!held.has(privilege)) problems.push(subject + ": missing " + privilege)
        for (const privilege of held) if (!expected.includes(privilege)) problems.push(subject + ": extra " + privilege)
      }

      const names = tables.map((row) => row.name).filter((name) => !fixtures.has(name)).sort()
      for (const name of names) {
        const grant = runtimeGrants[name]
        if (grant === undefined) {
          problems.push(name + ": no entry in fixtures/Grants.ts")
          continue
        }

        const table = "table" in grant ? grant.table : grant
        const expectedColumns: Record<string, ReadonlyArray<string>> = "table" in grant ? grant.columns : {}
        compare(name, table, actual.get(name) ?? new Set())

        const held = actualColumns.get(name) ?? new Map<string, Set<string>>()
        for (const column of new Set([...Object.keys(expectedColumns), ...held.keys()])) {
          compare(name + "." + column, expectedColumns[column] ?? [], held.get(column) ?? new Set())
        }
      }
      for (const name of Object.keys(runtimeGrants)) {
        if (!names.includes(name)) problems.push(name + ": entry for a table that does not exist")
      }

      assert.deepStrictEqual(problems, [])
      assert.isTrue(audit?.allowed)
    }))

  it.effect("lets the runtime delete a finished run and its history only through the cascade", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database
        const now = yield* Clock.currentTimeMillis
        const [run] = yield* db.insert(runs).values({
          app: "alpha",
          principal: OwnerId.make(randomUUID()),
          job: "demo.echo",
          status: "completed",
          key: randomUUID(),
          digest: "fixture",
          input: {},
          created: now,
          updated: now,
          due: now,
          deadline: now + 60000
        }).returning({ id: runs.id })
        const entry = { run: run.id, at: now, actor: "test", detail: "", progress: 0 }
        yield* db.insert(history).values([
          { ...entry, sequence: 1, state: "running" },
          { ...entry, sequence: 2, state: "completed" }
        ])

        const denied = yield* Effect.flip(db.delete(history).where(eq(history.run, run.id)))
        assert.strictEqual(databaseReason(denied), "AuthorizationError")

        yield* db.delete(runs).where(eq(runs.id, run.id))
        assert.deepStrictEqual(yield* db.select().from(history).where(eq(history.run, run.id)), [])
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("constrains every closed text column with a CHECK", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      const unchecked = yield* Effect.gen(function*() {
        const sql = yield* PgClient.PgClient

        return yield* sql<{ name: string }>`
          SELECT n.nspname || '.' || c.relname || '.' || a.attname AS name
          FROM pg_attribute a
          JOIN pg_class c ON c.oid = a.attrelid
          JOIN pg_namespace n ON n.oid = c.relnamespace
          LEFT JOIN pg_constraint k ON k.conrelid = c.oid AND k.contype = 'c' AND a.attnum = ANY (k.conkey)
          WHERE c.relkind IN ('r', 'p') AND a.attnum > 0 AND NOT a.attisdropped AND a.atttypid = 'text'::regtype
            AND n.nspname NOT IN ('pg_catalog', 'information_schema', 'metadata')
            AND a.attname IN ${sql.in(closedColumnNames)}
          GROUP BY 1 HAVING count(k.oid) = 0 ORDER BY 1
        `
      }).pipe(Effect.provide(runtime))

      assert.deepStrictEqual(unchecked.map((row) => row.name), Object.keys(openColumns).sort())
    }))

  it.effect("stores an app as text unless the column cascades from its installation", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      const uuids = yield* Effect.gen(function*() {
        const sql = yield* PgClient.PgClient

        return yield* sql<{ name: string }>`
          SELECT n.nspname || '.' || c.relname || '.' || a.attname AS name
          FROM pg_attribute a
          JOIN pg_class c ON c.oid = a.attrelid
          JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE c.relkind IN ('r', 'p') AND a.attnum > 0 AND NOT a.attisdropped AND a.atttypid = 'uuid'::regtype
            AND n.nspname NOT IN ('pg_catalog', 'information_schema', 'metadata')
            AND a.attname IN ('app', 'installation', 'caller', 'source', 'provider')
            AND NOT EXISTS (
              SELECT 1 FROM pg_constraint k WHERE k.conrelid = c.oid AND k.contype = 'f'
                AND k.confrelid = 'core.installations'::regclass AND a.attnum = ANY (k.conkey)
            )
          ORDER BY 1
        `
      }).pipe(Effect.provide(runtime))

      assert.deepStrictEqual(uuids.map((row) => row.name), Object.keys(installationUuids).sort())
    }))

  it.effect("indexes the columns of every foreign key", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      const unindexed = yield* Effect.gen(function*() {
        const sql = yield* PgClient.PgClient

        // An index serves a foreign key when the key's columns, in any order, are its leading columns.
        return yield* sql<{ name: string }>`
          SELECT n.nspname || '.' || c.relname || '.'
            || (SELECT string_agg(a.attname, ',' ORDER BY a.attname) FROM pg_attribute a
                WHERE a.attrelid = k.conrelid AND a.attnum = ANY (k.conkey)) AS name
          FROM pg_constraint k
          JOIN pg_class c ON c.oid = k.conrelid
          JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE k.contype = 'f' AND NOT EXISTS (
            SELECT 1 FROM pg_index i WHERE i.indrelid = k.conrelid AND i.indpred IS NULL
              AND (SELECT array_agg(x ORDER BY x) FROM unnest((i.indkey::int2[])[0:cardinality(k.conkey) - 1]) x)
                = (SELECT array_agg(x ORDER BY x) FROM unnest(k.conkey) x)
          )
          ORDER BY 1
        `
      }).pipe(Effect.provide(runtime))

      assert.deepStrictEqual(unindexed.map((row) => row.name), Object.keys(unindexedForeignKeys).sort())
    }))

  it.effect("event routes match the lifecycle catalogue", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const byName = (left: { name: string }, right: { name: string }) => left.name.localeCompare(right.name)

      const stored = yield* Effect.gen(function*() {
        const db = yield* Database

        return {
          routes: yield* db.select().from(routes),
          subscribers: yield* db.select({ id: subscribers.id }).from(subscribers)
        }
      }).pipe(Effect.provide(runtime))

      assert.deepStrictEqual(stored.routes.sort(byName), [...lifecycle].sort(byName))

      // The wake trigger announces `events:<subscriber>` for every delivery, so each subscriber needs a consumer task.
      const ids = stored.subscribers.map((row) => row.id).sort()

      assert.deepStrictEqual([...consumers([], { publish: () => Effect.void }).keys()].sort(), ids)
      assert.deepStrictEqual(Object.keys(subscriberTasks).sort(), ids)
      assert.isTrue(ids.every((id) => deliveryPolicy(id) !== undefined))
    }))

  it.effect("replays a concurrent HTTP write after reconnect and rejects changed input", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres
    const id = randomUUID()
    const device = yield* grant("alpha").pipe(Effect.provide(runtime))
    const headers = { ...device.headers, host: "api." + domain, "idempotency-key": randomUUID() }

    const request = Effect.gen(function*() {
      const client = yield* http("", yield* Items)
      const send = (message: string) =>
        client.post("/alpha/items", { headers, body: HttpBody.jsonUnsafe({ id, message }) })
      const responses = yield* Effect.all([send("first"), send("first")], { concurrency: 2 })

      assert.deepStrictEqual(yield* responses[0].json, { id })
      assert.deepStrictEqual(yield* responses[1].json, { id })
      assert.strictEqual((yield* send("changed")).status, 409)
    })

    const spans: Array<object> = []
    const tracer = waterfall({ sample: 1, slowMs: 60000, emit: (span) => spans.push(span) })

    yield* request.pipe(
      Effect.provide(Layer.fresh(runtime)),
      Effect.scoped,
      Effect.provideService(Tracer.Tracer, tracer)
    )

    const exported = JSON.stringify(spans)

    assert.include(exported, "POST /alpha/items")
    assert.include(exported, "FixtureItems.create")
    assert.include(exported, "db.query.count")
    assert.notInclude(exported, "sql.transaction")
    assert.notInclude(exported, "db.query.text")
    assert.notInclude(exported, "PostgreSQL SELECT")
    assert.notInclude(exported, headers.authorization)
    assert.notInclude(exported, id)

    yield* request.pipe(Effect.provide(Layer.fresh(runtime)), Effect.scoped)
    yield* Effect.gen(function*() {
      const db = yield* Database
      yield* db.update(devices).set({ revoked: true }).where(eq(devices.id, device.id))
      const client = yield* http("", yield* Items)
      const replay = yield* client.post("/alpha/items", {
        headers,
        body: HttpBody.jsonUnsafe({ id, message: "first" })
      })
      assert.strictEqual(replay.status, 401)
    }).pipe(Effect.provide(runtime), Effect.scoped)
  }))

  it.effect("rolls back the operation key on a failed item insert and keeps equal IDs in separate schemas", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const id = randomUUID()
      const key = randomUUID()

      yield* Effect.gen(function*() {
        const items = yield* Items
        const a = yield* grant("alpha")
        const b = yield* grant("beta")
        yield* items.create("alpha", key, { id, message: "one" }, a.request)
        yield* items.create("beta", key, { id, message: "two" }, b.request)

        const error = yield* Effect.flip(items.create("alpha", randomUUID(), { id, message: "duplicate" }, a.request))
        assert.deepInclude(error, { _tag: "Conflict", reason: "Duplicate" })
      }).pipe(Effect.provide(Layer.fresh(runtime)))

      yield* Effect.gen(function*() {
        const db = yield* Database
        const claims = yield* db.query.idempotency.findMany({ where: { resultId: id }, columns: { application: true } })
        assert.sameMembers(claims.map((row) => row.application), ["alpha", "beta"])

        const alpha = yield* db.select({ message: alphaItems.message }).from(alphaItems).where(eq(alphaItems.id, id))
        const beta = yield* db.select({ message: betaItems.message }).from(betaItems).where(eq(betaItems.id, id))
        assert.deepStrictEqual(alpha, [{ message: "one" }])
        assert.deepStrictEqual(beta, [{ message: "two" }])

        const viewer = {
          owner: OwnerId.make(randomUUID()),
          audience: "owner",
          environment: "test",
          grantRevision: "1"
        } as const
        yield* db.insert(owner).values({ id: viewer.owner })
        yield* db.update(alphaItems).set({ message: "updated" }).where(eq(alphaItems.id, id))
        const sources = (yield* providers(["alpha", "beta"]).pipe(Effect.provide(fixtureSources))).filter((source) =>
          source.kind === "item"
        )
        const records = yield* Effect.forEach(
          sources,
          (source) => Effect.map(source.resolveMany(viewer, [id]), (found) => found.get(id))
        )
        assert.include(records[0], { title: "updated", revision: 2 })
        assert.include(records[1], { title: "two", revision: 1 })
      }).pipe(Effect.provide(Layer.fresh(runtime)))
    }))

  it.effect("reuses a key after its lifetime", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const key = randomUUID()
      const first = randomUUID()
      const second = randomUUID()

      yield* Effect.gen(function*() {
        const items = yield* Items
        const device = yield* grant("alpha")
        yield* items.create("alpha", key, { id: first, message: "first" }, device.request)

        yield* TestClock.adjust(7 * 86_400_000 + 1)

        const renewed = yield* items.create("alpha", key, { id: second, message: "second" }, device.request)
        assert.deepStrictEqual(renewed, { id: second })

        const reused = yield* Effect.flip(
          items.create("alpha", key, { id: randomUUID(), message: "third" }, device.request)
        )
        assert.deepInclude(reused, { _tag: "Conflict", reason: "KeyReused" })
      }).pipe(Effect.provide(Layer.fresh(runtime)))
    }))

  it.effect("prunes idempotency keys past their lifetime and keeps fresh ones", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database
        const row = (keyDigest: string, createdAt: number) => ({
          principal: "prune",
          application: "alpha",
          operation: "POST /items",
          keyDigest,
          requestDigest: "request",
          resultId: randomUUID(),
          createdAt
        })

        yield* TestClock.adjust(30 * 86_400_000)
        const now = yield* Clock.currentTimeMillis
        yield* db.insert(idempotency).values([
          row("expired", now - 8 * 86_400_000),
          row("fresh", now - 6 * 86_400_000)
        ])

        // Keys written by other cases in this file share the table, so only this case's rows are asserted.
        assert.isAtLeast(yield* pruneIdempotency(Number.MAX_SAFE_INTEGER, 1000), 1)

        const kept = yield* db.select({ key: idempotency.keyDigest }).from(idempotency)
          .where(eq(idempotency.principal, "prune"))
        assert.deepStrictEqual(kept, [{ key: "fresh" }])
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("checks authority before returning a stored result and rolls back a partially written operation", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const id = randomUUID()
      const operation = {
        application: "alpha",
        operation: "fixture batch",
        authorize: () => Effect.succeed("fixture"),
        key: randomUUID(),
        canonicalRequest: JSON.stringify([id, "first"]),
        resultId: id
      }
      const write = (tx: Transaction) => tx.insert(alphaItems).values({ id, message: "first" })

      yield* Effect.gen(function*() {
        const db = yield* Database
        const failed = yield* Effect.flip(runOnce(db, {
          ...operation,
          write: (tx) => Effect.andThen(write(tx), write(tx))
        }))
        assert.strictEqual(failed._tag, "Conflict")
      }).pipe(Effect.provide(Layer.fresh(runtime)))

      yield* Effect.gen(function*() {
        const db = yield* Database
        assert.isUndefined(yield* db.query.idempotency.findFirst({ where: { resultId: id } }))
        assert.deepStrictEqual(
          yield* db.select({ id: alphaItems.id }).from(alphaItems).where(eq(alphaItems.id, id)),
          []
        )

        assert.deepStrictEqual(yield* runOnce(db, { ...operation, write }), { id })
        const denied = yield* Effect.flip(runOnce(db, {
          ...operation,
          write,
          authorize: () => Effect.fail({ _tag: "Unauthorized" } as const)
        }))
        assert.strictEqual(denied._tag, "Unauthorized")
      }).pipe(Effect.provide(Layer.fresh(runtime)))
    }))

  it.effect("ranks vectors in the owning schema without decoding binary vectors", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres

    yield* Effect.gen(function*() {
      const db = yield* Database
      const nearest = randomUUID()
      yield* db.insert(alphaItems).values([
        { id: randomUUID(), message: "far", embedding: [0, 1, 0] },
        { id: nearest, message: "near", embedding: [1, 0.1, 0] }
      ])
      yield* db.insert(betaItems).values({ id: randomUUID(), message: "other", embedding: [1, 0, 0] })

      const rows = yield* db.select({ id: alphaItems.id }).from(alphaItems)
        .orderBy(cosineDistance(alphaItems.embedding, [1, 0, 0])).limit(1)
      assert.deepStrictEqual(rows, [{ id: nearest }])
    }).pipe(Effect.provide(runtime))
  }))

  it.effect("rejects storage I/O inside a transaction", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database
        const storage = yield* StorageProvider
        const put = storage.put(storage.primary, "guard/object", new Uint8Array([1]))

        const inside = yield* Effect.exit(db.transaction(() => put))
        const defect = Exit.isFailure(inside) ? Cause.squash(inside.cause) : undefined
        assert.instanceOf(defect, TransactionHeld)
        assert.strictEqual(defect.operation, "storage.put")

        const outside = yield* Effect.exit(put)
        assert.isTrue(Exit.isFailure(outside) && !Cause.hasDies(outside.cause))
      }).pipe(Effect.provide(Layer.fresh(runtime)))
    }))
})
