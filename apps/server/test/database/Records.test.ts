import { NodeServices } from "@effect/platform-node"
import * as PgClient from "@effect/sql-pg/PgClient"
import { assert, layer } from "@effect/vitest"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { Database, type Transaction } from "@envoyos/database/Database"
import { checkSchema } from "@envoyos/database/migrations/Runner"
import { pruneIdempotency } from "@envoyos/database/Retention"
import { idempotency } from "@envoyos/database/schema/Idempotency"
import { devices } from "@envoyos/identity/access/Schema"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { DeviceId } from "@envoyos/sdk/Identifiers"
import { waterfall } from "@envoyos/telemetry/tracing/Waterfall"
import { cosineDistance, eq } from "drizzle-orm"
import { Clock, Effect, Layer, Tracer } from "effect"
import { HttpBody, HttpServerRequest } from "effect/http"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { Items } from "../../src/modules/fixtures/Items.ts"
import { alphaItems, betaItems } from "../../src/modules/fixtures/Schema.ts"
import { providers } from "../../src/modules/workspace/Providers.ts"
import { runOnce } from "../../src/platform/http/Idempotency.ts"
import { domain } from "../fixtures/Applications.ts"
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
    owner: randomUUID(),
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

      const [permissions] = yield* Effect.gen(function*() {
        const sql = yield* PgClient.PgClient

        return yield* sql`
          SELECT
            has_table_privilege('ai.connections', 'INSERT') AS register,
            has_table_privilege('ai.connections', 'UPDATE') AS rename,
            has_table_privilege('events.enabled_apps', 'UPDATE') AS rewrite,
            has_column_privilege('storage.events', 'published_at', 'UPDATE') AS publish,
            has_table_privilege('storage.events', 'UPDATE') AS overwrite,
            has_table_privilege('storage.recovery_pins', 'DELETE') AS unpin
        `
      }).pipe(Effect.provide(runtime))

      assert.deepStrictEqual(permissions, {
        register: true,
        rename: false,
        rewrite: false,
        publish: true,
        overwrite: false,
        unpin: false
      })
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
    assert.include(exported, "PostgreSQL SELECT")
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

        const viewer = { owner: randomUUID(), audience: "owner", environment: "test", grantRevision: "1" } as const
        yield* db.insert(owner).values({ id: viewer.owner })
        yield* db.update(alphaItems).set({ message: "updated" }).where(eq(alphaItems.id, id))
        const sources = providers(["alpha", "beta"]).filter((source) => source.kind === "item")
        const records = yield* Effect.forEach(sources, (source) => source.resolve(viewer, id))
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
})
