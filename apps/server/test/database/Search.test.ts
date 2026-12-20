import { NodeHttpServer, NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { ReadCache } from "@envoyos/cache/ReadCache"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Database } from "@envoyos/database/Database"
import { families, sessions } from "@envoyos/identity/Schema"
import { appCookie, proof } from "@envoyos/identity/Sessions"
import { search, upsert } from "@envoyos/search/Documents"
import { externalStatus, pendingBatch, pendingRemoval } from "@envoyos/search/External"
import { write } from "@envoyos/search/Indexing"
import type { Provider, RecordInput, Viewer } from "@envoyos/search/Providers"
import { activate, diagnostics, rebuild } from "@envoyos/search/Rebuild"
import { documents, embeddings, models } from "@envoyos/search/Schema"
import { expectFailure } from "@envoyos/testing/Failures"
import { eq, sql } from "drizzle-orm"
import { Cause, Clock, ConfigProvider, Deferred, Effect, Fiber, Layer, Option, Predicate } from "effect"
import { HttpClient, HttpClientRequest, HttpRouter, HttpServer } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"
import { isSqlError } from "effect/sql/SqlError"
import { randomUUID } from "node:crypto"
import { createServer } from "node:http"

import { operations } from "../../src/modules/workspace/http.ts"
import { freshSignIn, ownerSession } from "../../src/platform/http/Security.ts"
import { Postgres } from "../setup/Postgres.ts"

// The SQLSTATE PostgreSQL raised under a failed Drizzle query.
const sqlState = (failure: { readonly cause?: unknown }) => {
  const error = Cause.isCause(failure.cause) ? Option.getOrUndefined(Cause.findErrorOption(failure.cause)) : undefined

  return isSqlError(error) && Predicate.hasProperty(error.reason.cause, "code") ? error.reason.cause.code : undefined
}

const viewer: Viewer = { owner: "owner", audience: "owner", environment: "test", grantRevision: "1" }
const local = ReadCache.layer.pipe(
  Layer.provide([NodeServices.layer, ConfigProvider.layer(ConfigProvider.fromUnknown({}))])
)
const provider = (app: string, rows: Array<RecordInput>, granted: () => boolean = () => true): Provider => ({
  app,
  kind: "file",
  route: "/" + app + "/files",
  enumerate: (cursor, limit) => Effect.sync(() => rows.filter((row) => row.id > (cursor ?? "")).slice(0, limit)),
  resolve: (_, id) => Effect.sync(() => granted() ? rows.find((row) => row.id === id) : undefined)
})
const file = (id: string, title: string, owner = "owner"): RecordInput => ({
  id,
  owner,
  title,
  revision: 1,
  text: title + " record"
})

type Delivered = { id: string; scope: string; title: string; body: string }

// Accepts Meilisearch document and deletion batches and reports every task as finished. Setting `hold.next` keeps
// the next batch waiting: the server calls `hold.arrived` and answers when the test calls `hold.release`.
const meilisearch = Effect.gen(function*() {
  const batches: Array<Array<Delivered>> = []
  const deletions: Array<Array<string>> = []
  const hold = { next: false, arrived: (): unknown => undefined, release: () => {} }
  const server = createServer((request, response) => {
    const parts: Array<Buffer> = []

    request.on("data", (part: Buffer) => parts.push(part))
    request.on("end", () => {
      const held = request.method === "POST" && hold.next

      if (request.method === "POST") {
        const body = JSON.parse(Buffer.concat(parts).toString())
        if (request.url?.endsWith("/documents/delete-batch")) deletions.push(body)
        else batches.push(body)
      }

      const respond = () => {
        response.writeHead(200, { "content-type": "application/json" })
        response.end(JSON.stringify(request.method === "POST" ? { taskUid: 1 } : { status: "succeeded" }))
      }

      if (!held) return respond()

      hold.next = false
      hold.release = respond
      hold.arrived()
    })
  })

  yield* Effect.acquireRelease(
    Effect.callback<void>((resume) => {
      server.listen(0, "127.0.0.1", () => resume(Effect.void))
    }),
    () => Effect.sync(() => {
      server.closeAllConnections()
      server.close()
    })
  )

  const address = server.address()
  const port = typeof address === "object" && address ? address.port : 0
  const settings = ConfigProvider.layer(ConfigProvider.fromUnknown({
    SEARCH_PROVIDER: "meilisearch",
    SEARCH_URL: "http://127.0.0.1:" + port,
    SEARCH_KEY: "test",
    SEARCH_INDEX: "documents"
  }))
  return { batches, deletions, hold, settings }
})

layer(Postgres.layer, { timeout: "90 seconds" })("Search", (it) => {
  it.effect("resumes model coverage without mixing distances and excludes unrelated documents", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        const corpus = provider("library", [
          file("1", "Invoice"),
          file("2", "Bill"),
          file("3", "Garden"),
          file("4", "Novel")
        ])
        yield* rebuild([corpus])
        const titles = (term: string, semantic = true) =>
          search([corpus], viewer, term, { semantic }).pipe(Effect.map((r) => r.items.map((item) => item.title)))
        assert.deepStrictEqual(yield* titles("Invoice", false), ["Invoice"])
        assert.deepStrictEqual(yield* titles("Invoice"), ["Invoice", "Bill"])
        assert.deepStrictEqual(yield* titles("invo", false), ["Invoice"])
        assert.deepStrictEqual(yield* titles("invoicce", false), ["Invoice"])
        assert.deepStrictEqual(yield* titles("book"), [])
        const first = yield* rebuild([corpus], "fixture-v2", 2, 1)
        assert.strictEqual(first.processed, 2)
        assert.strictEqual((yield* Effect.flip(activate("fixture-v2")))._tag, "SearchError")
        assert.strictEqual((yield* diagnostics()).activeModel, "fixture-v1")
        const invalid = { ...corpus, enumerate: () => Effect.succeed([file("4", "Novel"), file("3", "Garden")]) }
        yield* rebuild([invalid], "fixture-v2", 2).pipe(expectFailure({ _tag: "SearchError", reason: "InvalidPage" }))
        assert.strictEqual((yield* diagnostics()).rebuilds[0]?.phase, "failed")
        const finished = yield* rebuild([corpus], "fixture-v2", 2, 2)
        assert.strictEqual(finished.processed, 4)
        assert.strictEqual(finished.phase, "complete")
        const active = yield* activate("fixture-v2")
        assert.strictEqual(active.dimension, 768)
        assert.strictEqual(active.failed, 0)
        assert.strictEqual(active.covered, active.documents)
        assert.deepStrictEqual(yield* titles("book"), ["Novel"])
        assert.deepStrictEqual((yield* search([corpus], viewer, "book", { semanticApps: [] })).items, [])
        assert.deepStrictEqual(yield* titles("Invoice"), ["Invoice", "Bill"])
        assert.strictEqual((yield* activate("fixture-v1")).activeModel, "fixture-v1")
        const stale = Array.from({ length: 45 }, (_, index) => file(String(100 + index), "Archived"))
        const source = provider("archive", stale)
        yield* rebuild([source])
        stale.splice(0, 44)
        assert.strictEqual((yield* search([source], viewer, "Archived", { limit: 1 })).items[0]?.id, "144")
      }).pipe(Effect.provide([runtime, local]))
    }))

  it.effect("answers a repair for a model the registry does not know with Invalid", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const routes = operations([])
      const server = HttpRouter.serve(
        HttpApiBuilder.layer(HttpApi.make("workspace").add(routes.group)).pipe(
          Layer.provide(routes.layer),
          Layer.provide([ownerSession([]), freshSignIn])
        ),
        { disableListenLog: true, disableLogger: true }
      ).pipe(Layer.provideMerge(NodeHttpServer.layerTest), Layer.provideMerge(Layer.merge(runtime, local)))

      yield* Effect.gen(function*() {
        const db = yield* Database
        const client = yield* HttpClient.HttpClient
        const host = new URL(HttpServer.formatAddress((yield* HttpServer.HttpServer).address)).host
        const now = yield* Clock.currentTimeMillis
        const token = randomUUID()
        const [family] = yield* db.insert(families).values({
          subject: randomUUID(),
          digest: randomUUID(),
          kind: "owner",
          verified: now,
          expires: now + 600000
        }).returning()
        yield* db.insert(sessions).values({ host, app: "system", digest: sha256Base64Url(token), family: family.id })

        const response = yield* client.execute(
          HttpClientRequest.post("/system/search/rebuild", {
            headers: {
              cookie: appCookie("system") + "=" + token,
              origin: "https://console.example.test",
              "x-csrf": proof(token, "system")
            }
          }).pipe(HttpClientRequest.bodyJsonUnsafe({ model: "unknown-model" }))
        )

        assert.strictEqual(response.status, 400)
        assert.deepStrictEqual(yield* response.json, { _tag: "Invalid" })
      }).pipe(Effect.provide(server))
    }))

  it.effect("checks each grant on cache hits and keeps deleted IDs isolated by app", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres
    yield* Effect.gen(function*() {
      let granted = true
      const rows = [file("same", "Private receipt"), file("visitor", "Visitor receipt", "guest")]
      const alpha = provider("alpha", rows, () => granted)
      const beta = provider("beta", [file("same", "Other receipt")])
      const guest: Viewer = { ...viewer, owner: "guest", audience: "guest" }
      yield* rebuild([alpha, beta], "fixture-v1", 2, 5)
      const lookup = (who: Viewer) => search([alpha], who, "invoice")
      assert.strictEqual((yield* lookup(viewer)).items[0]?.title, "Private receipt")
      assert.strictEqual((yield* lookup(guest)).items[0]?.title, "Visitor receipt")

      granted = false
      assert.deepStrictEqual(yield* lookup(viewer), { items: [], count: 0 })
      assert.deepStrictEqual(yield* lookup(guest), { items: [], count: 0 })
      const cache = yield* ReadCache
      assert.isAtLeast((yield* cache.stats).hits, 2)
      granted = true

      const [removed] = rows.splice(0, 1)
      yield* rebuild([alpha, beta], "fixture-v1", 1, 8)
      assert.isFalse(yield* upsert(alpha, removed))
      rows.unshift(removed)
      assert.deepStrictEqual(yield* lookup(viewer), { items: [], count: 0 })
      assert.strictEqual((yield* search([alpha, beta], viewer, "receipt")).items[0]?.link, "/beta/files/same")
      assert.isTrue(yield* upsert(alpha, { ...removed, revision: 3, deleted: true }))
      assert.isFalse(yield* upsert(alpha, { ...removed, revision: 2 }))
      assert.isFalse(yield* upsert(alpha, { ...removed, revision: 3 }))
    }).pipe(Effect.provide([runtime, local]))
  }))

  it.effect("keeps a rebuild target's vectors when a live write lands behind its cursor", () =>
    Effect.gen(function*() {
      const { backup, runtime } = yield* Postgres
      // Rebuild runs are never deleted at runtime, so the migrator clears earlier ones.
      yield* Effect.gen(function*() {
        const db = yield* Database
        yield* db.execute(sql`delete from search.documents`)
        yield* db.execute(sql`delete from search.rebuilds`)
      }).pipe(Effect.provide(Layer.fresh(backup)))

      yield* Effect.gen(function*() {
        const corpus = provider("ledger", [file("1", "Invoice"), file("2", "Bill"), file("3", "Novel")])
        yield* rebuild([corpus])

        yield* rebuild([corpus], "fixture-v2", 1, 1, true)
        assert.isTrue(yield* upsert(corpus, { ...file("1", "Invoice paid"), revision: 2 }))
        const finished = yield* rebuild([corpus], "fixture-v2", 1, 10)
        assert.strictEqual(finished.phase, "complete")

        const active = yield* activate("fixture-v2")
        assert.strictEqual(active.activeModel, "fixture-v2")
        assert.strictEqual(active.covered, active.documents)

        yield* activate("fixture-v1")
      }).pipe(Effect.provide([runtime, local]))
    }))

  it.effect("cuts oversized content and skips records with invalid keys during a rebuild", () =>
    Effect.gen(function*() {
      const { backup, runtime } = yield* Postgres
      // Rebuild runs are never deleted at runtime, so the migrator clears earlier ones.
      yield* Effect.gen(function*() {
        const db = yield* Database
        yield* db.execute(sql`delete from search.documents`)
        yield* db.execute(sql`delete from search.rebuilds`)
      }).pipe(Effect.provide(Layer.fresh(backup)))

      yield* Effect.gen(function*() {
        const db = yield* Database

        const corpus = provider("drafts", [
          { ...file("bad id", "Bill"), id: "bad id" },
          file("long", "Invoice " + "x".repeat(1992)),
          file("short", "Bill\0 paid")
        ])
        const finished = yield* rebuild([corpus], "fixture-v1", 2, 5, true)
        assert.strictEqual(finished.phase, "complete")
        assert.strictEqual((yield* diagnostics()).failed, 1)

        const rows = yield* db.select({ id: documents.id, title: documents.title }).from(documents).where(
          eq(documents.app, "drafts")
        ).orderBy(documents.id)
        assert.deepStrictEqual(rows.map((row) => [row.id, row.title.length]), [["long", 1024], ["short", 9]])
      }).pipe(Effect.provide([runtime, local]))
    }))

  it.effect("replaces an externally delivered document when its app loses search grants", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { batches, deletions, hold, settings } = yield* meilisearch
      yield* Effect.gen(function*() {
        const db = yield* Database
        const app = randomUUID()
        const deliver = pendingBatch.pipe(
          Effect.flatMap((batch) => batch ?? Effect.die("Expected a configured search provider")),
          Effect.repeat({ until: (result) => result?.submitted === 0 }),
          Effect.provide(settings)
        )

        yield* db.execute(
          sql`insert into core.installations (id, slug, origin, publisher, digest, release, revision, status, grants)
          values (${app}, 'withdrawn', 'https://withdrawn.example', 'test', 'digest',
            '{"manifest":{"resources":[]}}', 1, 'active', '["search.index","search.content"]')`
        )
        yield* db.execute(
          sql`insert into search.documents (app, kind, id, owner, revision, title, body, digest, deleted, indexed_at)
          values (${app}, 'note', 'n1', 'owner', 1, 'Secret title', 'Secret body', 'x', false, 1)`
        )

        // No transaction stays open while the index answers.
        const arrived = yield* Deferred.make<void>()

        hold.arrived = () => Deferred.doneUnsafe(arrived, Effect.void)
        hold.next = true
        const first = yield* Effect.forkChild(deliver)

        yield* Deferred.await(arrived)

        const { rows: [{ open }] } = yield* db.execute<{ open: number }>(sql`select count(*)::int as open
          from pg_stat_activity where datname = current_database() and state like 'idle in transaction%'`)

        assert.strictEqual(open, 0)

        hold.release()
        yield* Fiber.join(first)

        const pending = db.transaction((tx) => pendingRemoval(tx, app)).pipe(Effect.provide(settings))
        const delivered = batches.flat().find((item) => item.title === "Secret title")
        assert.isDefined(delivered)

        yield* db.execute(sql`update core.installations set grants = '[]', revision = 2 where id = ${app}`)
        assert.isTrue(yield* pending)
        assert.strictEqual(yield* externalStatus.pipe(Effect.provide(settings)), "1 changes pending")
        batches.length = 0
        yield* deliver
        assert.isFalse(yield* pending)
        assert.isUndefined(batches.flat().find((item) => item.id === delivered!.id))
        assert.deepStrictEqual(deletions, [[delivered!.id]])

        batches.length = 0
        deletions.length = 0
        yield* deliver
        assert.isUndefined(batches.flat().find((item) => item.id === delivered!.id))
        assert.deepStrictEqual(deletions, [])
        assert.strictEqual(yield* externalStatus.pipe(Effect.provide(settings)), "0 changes pending")

        const notes = provider(app, [])
        yield* db.execute(
          sql`update core.installations set grants = '["search.index"]', revision = 3 where id = ${app}`
        )
        assert.isTrue(yield* upsert(notes, file("n2", "Draft")))
        yield* deliver
        const draft = batches.flat().find((item) => item.title === "Draft")
        assert.isDefined(draft)

        batches.length = 0
        assert.isTrue(yield* upsert(notes, { ...file("n2", "Draft"), revision: 2, deleted: true }))
        yield* deliver
        assert.isUndefined(batches.flat().find((item) => item.id === draft!.id))
        assert.deepStrictEqual(deletions, [[draft!.id]])
      }).pipe(Effect.provide(runtime))
    }))

  // A write locks only its document and its app's cache generation, so an open index transaction in one app,
  // waiting on a source load, never holds back a write in another app.
  it.effect("indexes one document while another app's transaction waits on a source load", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database
        const waiting = provider("parallel-a", [])
        const source = provider("parallel-b", [file("b", "Beta ledger")])
        const loaded = yield* Deferred.make<void>()
        const started = yield* Deferred.make<void>()

        const pending = yield* Effect.forkChild(db.transaction((tx) =>
          Effect.gen(function*() {
            yield* write(tx, waiting, file("a", "Alpha ledger"))
            yield* Deferred.succeed(started, undefined)
            yield* Deferred.await(loaded)
          })
        ))

        yield* Deferred.await(started)

        assert.isTrue(yield* upsert(source, file("b", "Beta ledger")).pipe(Effect.timeout("5 seconds")))
        assert.deepStrictEqual(
          (yield* search([source], viewer, "ledger", { semantic: false })).items.map((item) => item.id),
          ["b"]
        )

        yield* Deferred.succeed(loaded, undefined)
        yield* Fiber.join(pending)
      }).pipe(Effect.provide([runtime, local]))
    }))

  it.effect("keeps another app's cached search", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const cache = yield* ReadCache
        const rows = [file("1", "Harbor map")]
        const alpha = provider("cached-alpha", rows)
        const beta = provider("cached-beta", [file("2", "Harbor chart")])
        const find = search([alpha], viewer, "harbor", { semantic: false })

        yield* upsert(alpha, file("1", "Harbor map"))

        const before = (yield* cache.stats).loads
        const first = yield* find
        yield* upsert(beta, file("2", "Harbor chart"))
        const second = yield* find

        assert.deepStrictEqual(second, first)
        assert.strictEqual((yield* cache.stats).loads - before, 1)

        rows[0] = { ...rows[0], revision: 2 }
        yield* upsert(alpha, rows[0])
        yield* find

        assert.strictEqual((yield* cache.stats).loads - before, 2)
      }).pipe(Effect.provide([runtime, local]))
    }))

  it.effect("rejects a vector whose length differs from its model", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      const state = yield* Effect.gen(function*() {
        const db = yield* Database

        yield* db.insert(models).values({
          key: "sized-384",
          purpose: "search",
          profile: "fixture",
          provider: "fixture",
          model: "sized",
          dimension: 384,
          privacy: "confidential",
          state: "retiring",
          created: 1
        })
        yield* upsert(provider("sized", []), file("long", "Long vector"))

        const failure = yield* Effect.flip(
          db.insert(embeddings).values({
            app: "sized",
            kind: "file",
            id: "long",
            model: "sized-384",
            dimension: 384,
            digest: "x",
            embedding: Array<number>(768).fill(1)
          })
        )

        return sqlState(failure)
      }).pipe(Effect.provide(runtime))

      assert.strictEqual(state, "23514")
    }))

  it.effect("ranks 384-dimension vectors through their HNSW index", () =>
    Effect.gen(function*() {
      const { backup, runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database

        yield* db.execute(sql`insert into search.models (key, purpose, profile, provider, model, dimension, privacy,
          state, created) values ('hnsw-384', 'search', 'fixture', 'fixture', 'hnsw', 384, 'confidential', 'retiring', 1)`)
        yield* db.execute(
          sql`insert into search.documents (app, kind, id, owner, revision, title, body, digest, deleted,
          indexed_at) select 'hnsw', 'file', n::text, 'owner', 1, 'Row', 'Row', 'd', false, 1
          from generate_series(1, 2000) n`
        )
        yield* db.execute(sql`insert into search.embeddings (app, kind, id, model, dimension, digest, embedding)
          select 'hnsw', 'file', n::text, 'hnsw-384', 384, 'd',
            (select array_agg(random())::vector from generate_series(1, 384) where n > 0)
          from generate_series(1, 2000) n`)
        yield* db.execute(sql`analyze search.documents, search.embeddings`)
      }).pipe(Effect.provide(Layer.fresh(backup)))

      const plan = yield* Effect.gen(function*() {
        const db = yield* Database
        const query = JSON.stringify(Array.from({ length: 384 }, (_, index) => index % 7))

        return yield* db.transaction((tx) => Effect.gen(function*() {
          yield* tx.execute(sql`set local hnsw.iterative_scan = relaxed_order`)

          const { rows: [row] } = yield* tx.execute<{ "QUERY PLAN": unknown }>(sql`explain (format json)
            select e.app, e.kind, e.id from search.embeddings e
            join search.documents d using (app, kind, id)
            where e.dimension = 384 and e.model = 'hnsw-384' and e.digest = d.digest
              and d.owner = 'owner' and not d.deleted
            order by e.embedding::vector(384) <=> ${query}::vector(384)
            limit 50`)

          return JSON.stringify(row["QUERY PLAN"])
        }))
      }).pipe(Effect.provide(runtime))

      assert.include(plan, "\"Index Name\":\"embeddings_hnsw_384\"")
      assert.include(plan, "\"Node Type\":\"Index Scan\"")
    }))
})
