import { NodeHttpServer, NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import * as Models from "@envoyos/ai/Models"
import { ReadCache } from "@envoyos/cache/ReadCache"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Database } from "@envoyos/database/Database"
import * as Scheduler from "@envoyos/database/Scheduler"
import { Credentials } from "@envoyos/identity/Credentials"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { families, sessions } from "@envoyos/identity/Schema"
import { appCookie, proof } from "@envoyos/identity/Sessions"
import type * as Profiles from "@envoyos/protocol/ai/Profiles"
import { rankStatement, search } from "@envoyos/search/Documents"
import { Embedder, EmbeddingError } from "@envoyos/search/Embedder"
import { embedPass } from "@envoyos/search/Embedding"
import { externalStatus, pendingBatch, pendingRemoval } from "@envoyos/search/External"
import { upsert, write } from "@envoyos/search/Indexing"
import { activate, add, coverage, retry } from "@envoyos/search/Models"
import type { Provider, RecordInput, Viewer } from "@envoyos/search/Providers"
import { diagnostics, rebuild } from "@envoyos/search/Rebuild"
import { documents, embeddingQueue, embeddings, links, models } from "@envoyos/search/Schema"
import { expectFailure } from "@envoyos/testing/Failures"
import { and, eq, sql } from "drizzle-orm"
import { Cause, Clock, ConfigProvider, Deferred, Effect, Fiber, Layer, Option, Predicate } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest, HttpRouter, HttpServer } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"
import { isSqlError } from "effect/sql/SqlError"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"
import { createServer } from "node:http"

import { searchEmbedder } from "../../src/modules/ai/SearchEmbedder.ts"
import { operations } from "../../src/modules/workspace/http.ts"
import { freshSignIn, ownerSession } from "../../src/platform/http/security/Sessions.ts"
import { asMigrator } from "../fixtures/Migrator.ts"
import { fixtureVector, receiver } from "../fixtures/Model.ts"
import { configured, serverServices } from "../fixtures/ServerServices.ts"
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
  resolveMany: (_, ids) =>
    Effect.sync(() => new Map(granted() ? rows.filter((row) => ids.includes(row.id)).map((row) => [row.id, row]) : []))
})
const file = (id: string, title: string, owner = "owner"): RecordInput => ({
  id,
  owner,
  title,
  revision: 1,
  text: title + " record"
})

// Makes `key` the active search model until the test's scope closes, then restores the model it replaced.
const activeModel = (key: string) =>
  Effect.acquireRelease(
    Effect.gen(function*() {
      const db = yield* Database

      return yield* db.transaction((tx) =>
        Effect.gen(function*() {
          const active = and(eq(models.purpose, "search"), eq(models.state, "active"))
          const [previous] = yield* tx.update(models).set({ state: "retiring" }).where(active).returning({
            key: models.key
          })

          yield* tx.insert(models).values({
            key,
            purpose: "search",
            profile: "search-embedding",
            provider: "fixture",
            model: "fixture-embed",
            dimension: 384,
            privacy: "confidential",
            state: "active",
            created: 1,
            activated: 1
          })

          return previous
        })
      )
    }),
    (previous) =>
      Effect.gen(function*() {
        const db = yield* Database

        yield* db.transaction((tx) =>
          Effect.gen(function*() {
            yield* tx.update(models).set({ state: "retiring" }).where(eq(models.key, key))
            if (previous) yield* tx.update(models).set({ state: "active" }).where(eq(models.key, previous.key))
          })
        )
      }).pipe(Effect.orDie)
  )

// Answers like the fixture model receiver: word-hash vectors where "vehicle" and "car" share a bucket.
const fixtureEmbedder = Layer.succeed(
  Embedder,
  Embedder.of({
    embed: (request) =>
      Effect.succeed({
        vectors: request.inputs.map((input) => fixtureVector(input, 384)),
        dimension: 384,
        profile: "search-embedding",
        provider: "fixture",
        model: "fixture-embed"
      })
  })
)
const failingEmbedder = Layer.succeed(
  Embedder,
  Embedder.of({ embed: () => Effect.fail(new EmbeddingError({ reason: "Unavailable" })) })
)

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
  const settings = configured({
    SEARCH_PROVIDER: "meilisearch",
    SEARCH_URL: "http://127.0.0.1:" + port,
    SEARCH_KEY: "test",
    SEARCH_INDEX: "documents"
  })
  return { batches, deletions, hold, settings }
})

// A local embedding profile at 384 dimensions, bound to the system search role.
const embeddingProfile = (model: string) => ({
  name: "search-" + model,
  provider: "ollama",
  model,
  apps: [],
  aliases: [],
  roles: [{ app: "system", role: "search-embedding" }],
  enabled: true,
  modes: ["embedding"],
  privacy: ["internal", "confidential", "private"],
  context: 4096,
  maxTokens: 100,
  streaming: false,
  tools: false,
  pricing: { revision: 1, input: 1000000, output: 1000000 },
  dimension: 384
} as const satisfies typeof Profiles.Profile.Type)

// Starts an embedding scenario on an empty index: the fixture receiver, an installation owner it charges, and the
// search embedder backed by Core AI.
const embedding = Effect.gen(function*() {
  const { backup, runtime } = yield* Postgres
  const fixture = yield* receiver

  yield* Effect.gen(function*() {
    const db = yield* Database

    yield* db.execute(sql`delete from search.models`)
    yield* db.execute(sql`delete from search.documents`)
    yield* db.insert(owner).values({ id: fixture.actor.owner }).onConflictDoUpdate({
      target: owner.singleton,
      set: { id: fixture.actor.owner }
    })
  }).pipe(Effect.provide(Layer.fresh(backup)))

  const services = searchEmbedder.pipe(Layer.provideMerge(Layer.mergeAll(runtime, fixture.services, local)))

  return { ...fixture, actor: { ...fixture.actor, apps: ["system"] }, services }
})

// Runs the embed task until it reports no due work.
const drain = Effect.gen(function*() {
  for (let pass = 0; pass < 10; pass++) {
    const outcome = yield* embedPass

    if (outcome._tag === "Idle") return outcome
  }

  return yield* Effect.die("The embed task never went idle")
})

// Searches, rebuilds and external deliveries read every document and model, and rebuild runs are never deleted at
// runtime, so a case that reads them starts from an empty index cleared by the migrator.
const emptyIndex = asMigrator(Effect.gen(function*() {
  const db = yield* Database
  yield* db.execute(sql`delete from search.models`)
  yield* db.execute(sql`delete from search.documents`)
  yield* db.execute(sql`delete from search.rebuilds`)
}))

layer(Postgres.layer, { timeout: "90 seconds" })("Search", (it) => {
  it.effect("resumes a failed projection rebuild and excludes unrelated documents", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        const corpus = provider("library", [
          file("1", "Invoice"),
          file("2", "Bill"),
          file("3", "Garden"),
          file("4", "Novel")
        ])
        const titles = (term: string) =>
          search([corpus], viewer, term, { semantic: false }).pipe(Effect.map((r) => r.items.map((item) => item.title)))

        const first = yield* rebuild([corpus], 2, 1)
        assert.strictEqual(first.processed, 2)

        const invalid = { ...corpus, enumerate: () => Effect.succeed([file("4", "Novel"), file("3", "Garden")]) }
        yield* rebuild([invalid], 2).pipe(expectFailure({ _tag: "SearchError", reason: "InvalidPage" }))
        assert.strictEqual((yield* diagnostics()).rebuilds[0]?.phase, "failed")

        const finished = yield* rebuild([corpus], 2, 2)
        assert.strictEqual(finished.processed, 4)
        assert.strictEqual(finished.phase, "complete")
        assert.deepStrictEqual(yield* titles("Invoice"), ["Invoice"])
        assert.deepStrictEqual(yield* titles("invo"), ["Invoice"])
        assert.deepStrictEqual(yield* titles("invoicce"), ["Invoice"])
        assert.deepStrictEqual(yield* titles("book"), [])

        const stale = Array.from({ length: 45 }, (_, index) => file(String(100 + index), "Archived"))
        const source = provider("archive", stale)
        yield* rebuild([source], 50, 1, true)
        stale.splice(0, 44)
        assert.strictEqual((yield* search([source], viewer, "Archived", { limit: 1 })).items[0]?.id, "144")
      }).pipe(Effect.provide([runtime, local]))
    }))

  it.effect("answers the activation of a model key that names no model with Invalid", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const routes = operations([])
      const server = HttpRouter.serve(
        HttpApiBuilder.layer(HttpApi.make("workspace").add(routes.group)).pipe(
          Layer.provide(routes.layer),
          Layer.provide([ownerSession([]), freshSignIn])
        ),
        { disableListenLog: true, disableLogger: true }
      ).pipe(
        Layer.provide(searchEmbedder),
        Layer.provide(serverServices),
        Layer.provide(Credentials.optionalLayer.pipe(Layer.provide([NodeServices.layer, FetchHttpClient.layer]))),
        Layer.provideMerge(NodeHttpServer.layerTest),
        Layer.provideMerge(Layer.merge(runtime, local))
      )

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
          HttpClientRequest.post("/system/search/models/activate", {
            headers: {
              cookie: appCookie("system") + "=" + token,
              origin: "https://console.example.test",
              "x-csrf": proof(token, "system")
            }
          }).pipe(HttpClientRequest.bodyJsonUnsafe({ key: "ollama/unknown/384" }))
        )

        assert.strictEqual(response.status, 400)
        assert.deepStrictEqual(yield* response.json, { _tag: "Invalid" })
      }).pipe(Effect.provide(server))
    }))

  it.effect("checks each grant on cache hits and keeps deleted IDs isolated by app", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres
    yield* emptyIndex
    yield* Effect.gen(function*() {
      let granted = true
      const rows = [file("same", "Private receipt"), file("visitor", "Visitor receipt", "guest")]
      const alpha = provider("alpha", rows, () => granted)
      const beta = provider("beta", [file("same", "Other receipt")])
      const guest: Viewer = { ...viewer, owner: "guest", audience: "guest" }
      yield* rebuild([alpha, beta], 2, 5, true)
      const lookup = (who: Viewer) => search([alpha], who, "receipt")
      assert.strictEqual((yield* lookup(viewer)).items[0]?.title, "Private receipt")
      assert.strictEqual((yield* lookup(guest)).items[0]?.title, "Visitor receipt")

      granted = false
      assert.deepStrictEqual(yield* lookup(viewer), { items: [] })
      assert.deepStrictEqual(yield* lookup(guest), { items: [] })
      const cache = yield* ReadCache
      assert.isAtLeast((yield* cache.stats).hits, 2)
      granted = true

      const [removed] = rows.splice(0, 1)
      yield* rebuild([alpha, beta], 1, 8, true)
      assert.isFalse(yield* upsert(alpha, removed))
      rows.unshift(removed)
      assert.deepStrictEqual(yield* lookup(viewer), { items: [] })
      assert.strictEqual((yield* search([alpha, beta], viewer, "receipt")).items[0]?.link, "/beta/files/same")
      assert.isTrue(yield* upsert(alpha, { ...removed, revision: 3, deleted: true }))
      assert.isFalse(yield* upsert(alpha, { ...removed, revision: 2 }))
      assert.isFalse(yield* upsert(alpha, { ...removed, revision: 3 }))
    }).pipe(Effect.provide([runtime, local]))
  }))

  it.effect("cuts oversized content and skips records with invalid keys during a rebuild", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      yield* emptyIndex

      yield* Effect.gen(function*() {
        const db = yield* Database

        const corpus = provider("drafts", [
          // A record id may hold any character but a control character.
          { ...file("bad id", "Bill"), id: "bad\nid" },
          file("long", "Invoice " + "x".repeat(1992)),
          file("short", "Bill\0 paid")
        ])
        const finished = yield* rebuild([corpus], 2, 5, true)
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
      yield* emptyIndex
      const { batches, deletions, hold, settings } = yield* meilisearch
      yield* Effect.gen(function*() {
        const db = yield* Database
        const app = randomUUID()
        const deliver = pendingBatch.pipe(
          Effect.flatMap((batch) => batch ?? Effect.die("Expected a configured search provider")),
          Effect.repeat({ until: (result) => result?.submitted === 0, times: 20 }),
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
        const [withdrawn] = yield* db.select().from(documents).where(eq(documents.app, app))
        assert.containsSubset(withdrawn, { deleted: true, withdrawn: true, localPath: null, title: "" })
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

  it.effect("plans the rank statement on its HNSW, full-text and trigram indexes", () =>
    Effect.gen(function*() {
      const { backup, runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database

        yield* db.execute(sql`insert into search.models (key, purpose, profile, provider, model, dimension, privacy,
          state, created) values ('hnsw-384', 'search', 'fixture', 'fixture', 'hnsw', 384, 'confidential', 'retiring', 1)`)
        yield* db.execute(
          sql`insert into search.documents (app, kind, id, owner, revision, title, body, digest, deleted,
          indexed_at) select 'hnsw', 'file', n::text, 'owner', 1, 'Row ' || n, 'Row body ' || n, 'd', false, 1
          from generate_series(1, 2000) n`
        )
        yield* db.execute(sql`insert into search.embeddings (app, kind, id, model, dimension, digest, embedding)
          select 'hnsw', 'file', n::text, 'hnsw-384', 384, 'd',
            (select array_agg(random())::vector from generate_series(1, 384) where n > 0)
          from generate_series(1, 2000) n`)
        yield* db.execute(sql`analyze search.documents, search.embeddings`)
      }).pipe(Effect.provide(Layer.fresh(backup)))

      const plan = Effect.fnUntraced(
        function*(semantic: boolean) {
          const db = yield* Database
          const providers = [provider("hnsw", [])]
          const statement = rankStatement({
            owner: "owner",
            query: "invoice",
            words: ["invoice"],
            window: 50,
            lexical: semantic ? [] : providers,
            remote: [],
            semantic: semantic
              ? {
                model: "hnsw-384",
                dimension: 384,
                values: Array.from({ length: 384 }, (_, index) => index % 7),
                providers
              }
              : undefined
          })

          return yield* db.transaction((tx) =>
            Effect.gen(function*() {
              yield* tx.execute(sql`set local hnsw.iterative_scan = relaxed_order`)

              const { rows: [row] } = yield* tx.execute<{ "QUERY PLAN": unknown }>(
                sql`explain (format json) ${statement}`
              )

              return JSON.stringify(row["QUERY PLAN"])
            })
          )
        },
        Effect.provide(runtime)
      )

      const semantic = yield* plan(true)
      assert.include(semantic, "\"Index Name\":\"embeddings_hnsw_384\"")
      assert.include(semantic, "\"Node Type\":\"Index Scan\"")

      const lexical = yield* plan(false)
      assert.include(lexical, "\"Node Type\":\"Bitmap Index Scan\"")
      assert.include(lexical, "\"Index Name\":\"search_terms\"")
      assert.include(lexical, "\"Index Name\":\"search_title\"")
    }), 30000)

  it.effect("builds and activates a real model", () =>
    Effect.gen(function*() {
      const { actor, embeddings: calls, services } = yield* embedding

      yield* Effect.gen(function*() {
        const rows = [
          file("car", "Car service"),
          ...Array.from({ length: 39 }, (_, index) => file("note-" + String(index).padStart(2, "0"), "Garden note"))
        ]
        const fleet = provider("fleet", rows)

        yield* Models.configure(actor, embeddingProfile("test"))
        for (const row of rows) yield* upsert(fleet, row)

        const [building] = yield* add("confidential")
        assert.strictEqual(building.key, "ollama/test/384")
        assert.strictEqual(building.state, "building")

        const probes = calls.length
        yield* drain

        assert.deepStrictEqual(calls.slice(probes).map((call) => call.inputs.length), [32, 8])

        const [built] = yield* coverage()
        assert.deepStrictEqual(
          { documents: built.documents, covered: built.covered, pending: built.pending, failed: built.failed },
          { documents: 40, covered: 40, pending: 0, failed: 0 }
        )

        const [active] = yield* activate("ollama/test/384")
        assert.strictEqual(active.state, "active")

        const { items, semantic } = yield* search([fleet], viewer, "vehicle")
        assert.strictEqual(items[0]?.id, "car")
        assert.isUndefined(semantic)

        // The cached query vector expires after 10 minutes. Embedding the same query again must not reuse its key.
        yield* TestClock.adjust("11 minutes")
        const repeated = yield* search([fleet], viewer, "vehicle")
        assert.strictEqual(repeated.items[0]?.id, "car")
        assert.isUndefined(repeated.semantic)
      }).pipe(Effect.provide(services))
    }))

  it.effect("embeds a document edited during the call on the next pass", () =>
    Effect.gen(function*() {
      const { actor, services } = yield* embedding
      const notes = provider("edited", [])
      const original = file("draft", "First draft")
      const edited = { ...file("draft", "Second draft"), revision: 2 }

      // Edits the document after the claim, while the embedding call runs outside any transaction.
      const editing = Layer.effect(
        Embedder,
        Effect.gen(function*() {
          const real = yield* Embedder
          const context = yield* Effect.context<Database>()

          return Embedder.of({
            embed: (request) =>
              upsert(notes, edited).pipe(Effect.orDie, Effect.andThen(real.embed(request)), Effect.provide(context))
          })
        })
      ).pipe(Layer.provide(searchEmbedder))

      yield* Effect.gen(function*() {
        const db = yield* Database
        const stored = db.select({ digest: embeddings.digest }).from(embeddings).where(eq(embeddings.id, "draft"))
        const queued = db.select({ digest: embeddingQueue.digest }).from(embeddingQueue).where(
          eq(embeddingQueue.id, "draft")
        )
        const current = db.select({ digest: documents.digest }).from(documents).where(eq(documents.id, "draft"))

        yield* Models.configure(actor, embeddingProfile("test"))
        yield* upsert(notes, original)
        yield* add("confidential")

        yield* embedPass.pipe(Effect.provide(editing))

        const [document] = yield* current
        assert.deepStrictEqual(yield* queued, [{ digest: document.digest }])
        assert.deepStrictEqual(yield* stored, [])

        yield* embedPass

        assert.deepStrictEqual(yield* stored, [{ digest: document.digest }])
        assert.deepStrictEqual(yield* queued, [])
      }).pipe(Effect.provide(services))
    }))

  it.effect("backs off a rate-limited batch without counting an attempt", () =>
    Effect.gen(function*() {
      const { actor, services } = yield* embedding

      yield* Effect.gen(function*() {
        const db = yield* Database

        // The probe would hit the limit too, so the building model is registered directly.
        yield* db.insert(models).values({
          key: "ollama/busy/384",
          purpose: "search",
          profile: "search-busy",
          provider: "ollama",
          model: "busy",
          dimension: 384,
          privacy: "confidential",
          state: "building",
          created: 0
        })
        yield* Models.configure(actor, embeddingProfile("busy"))
        yield* upsert(provider("limited", []), file("waiting", "Waiting note"))

        const now = yield* Clock.currentTimeMillis
        const outcome = yield* embedPass
        const [row] = yield* db.select({
          attempts: embeddingQueue.attempts,
          due: embeddingQueue.due,
          reason: embeddingQueue.reason
        })
          .from(embeddingQueue).where(eq(embeddingQueue.id, "waiting"))

        // The first backoff is due 30 seconds later.
        assert.deepStrictEqual(row, { attempts: 0, due: now + 30000, reason: null })
        assert.deepStrictEqual(outcome, Scheduler.Outcome.Idle({ next: now + 30000 }))
      }).pipe(Effect.provide(services))
    }))

  it.effect("resolves each candidate once", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const rows = Array.from({ length: 300 }, (_, index) => file(String(index).padStart(3, "0"), "Ledger entry"))
        const calls: Array<ReadonlyArray<string>> = []
        const source: Provider = {
          ...provider("batched", rows),
          resolveMany: (_, ids) =>
            Effect.sync(() => {
              calls.push(ids)

              return new Map(rows.filter((row) => ids.includes(row.id)).map((row) => [row.id, row]))
            })
        }

        yield* Effect.forEach(rows, (row) => upsert(source, row), { discard: true })

        // The first 30 candidates changed after indexing, so the first window comes up short and the search widens.
        rows.splice(0, 30, ...rows.slice(0, 30).map((row) => ({ ...row, revision: 2 })))

        const result = yield* search([source], viewer, "ledger", { offset: 200, limit: 20, semantic: false })
        const sent = calls.flat()

        assert.strictEqual(result.items.length, 20)
        assert.strictEqual(result.items[0]?.id, "230")
        assert.strictEqual(result.items[19]?.id, "249")
        assert.isAtMost(calls.length, 2)
        assert.strictEqual(new Set(sent).size, sent.length)
      }).pipe(Effect.provide([runtime, local]))
    }))

  it.effect("falls back to lexical when embedding fails", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const source = provider("fallback", [file("car", "Car insurance"), file("garden", "Garden plan")])

        yield* upsert(source, file("car", "Car insurance"))
        yield* upsert(source, file("garden", "Garden plan"))
        yield* activeModel("fixture/fixture-embed/384/fallback")

        const lexical = yield* search([source], viewer, "insurance", { semantic: false })
        const fallback = yield* search([source], viewer, "insurance")

        assert.deepStrictEqual(lexical.items.map((item) => item.id), ["car"])
        assert.deepStrictEqual(fallback.items, lexical.items)
        assert.strictEqual(fallback.semantic, "unavailable")
        assert.isUndefined(lexical.semantic)
      }).pipe(Effect.scoped, Effect.provide([runtime, local, failingEmbedder]))
    }))

  it.effect("ranks a synonym match through the active model's vectors", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database
        const key = "fixture/fixture-embed/384/synonyms"
        const records = [file("car", "Car service"), file("garden", "Garden plan"), file("kitchen", "Kitchen notes")]
        const source = provider("synonyms", records)

        yield* Effect.forEach(records, (row) => upsert(source, row), { discard: true })
        yield* activeModel(key)

        const stored = yield* db.select().from(documents).where(eq(documents.app, "synonyms"))
        yield* db.insert(embeddings).values(stored.map((row) => ({
          app: row.app,
          kind: row.kind,
          id: row.id,
          model: key,
          dimension: 384,
          digest: row.digest,
          embedding: fixtureVector(row.title + " " + row.body, 384)
        })))

        const lexical = yield* search([source], viewer, "vehicle", { semantic: false })
        const hybrid = yield* search([source], viewer, "vehicle")

        assert.deepStrictEqual(lexical.items, [])
        assert.strictEqual(hybrid.items[0]?.title, "Car service")
        assert.isUndefined(hybrid.semantic)

        // A vector embedded from earlier content no longer ranks its document.
        records[0] = { ...file("car", "Shed repairs"), revision: 2 }
        yield* upsert(source, records[0])

        assert.deepStrictEqual((yield* search([source], viewer, "vehicle")).items, [])
      }).pipe(Effect.scoped, Effect.provide([runtime, local, fixtureEmbedder]))
    }))

  it.effect("clears the links, vectors and queued embeddings of a deleted or withdrawn document", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      yield* emptyIndex

      yield* Effect.gen(function*() {
        const db = yield* Database
        const app = randomUUID()
        const kinds = (kind: string) => ({ ...provider(app, []), kind })
        const target = { app: "tide", kind: "task", id: "1" }
        const linked = (id: string, title: string) => ({
          ...file(id, title),
          links: [{ relation: "mentions", target }]
        })
        const left = Effect.fnUntraced(function*(id: string) {
          const key = (table: typeof links | typeof embeddings | typeof embeddingQueue) =>
            and(eq(table.app, app), eq(table.id, id))
          const counts = [
            yield* db.select({ id: links.id }).from(links).where(key(links)),
            yield* db.select({ id: embeddings.id }).from(embeddings).where(key(embeddings)),
            yield* db.select({ id: embeddingQueue.id }).from(embeddingQueue).where(key(embeddingQueue))
          ]

          return counts.map((rows) => rows.length)
        })
        const vector = (kind: string, id: string) =>
          db.insert(embeddings).values({
            app,
            kind,
            id,
            model: "fixture/fixture-embed/384/clear",
            dimension: 384,
            digest: "x",
            embedding: fixtureVector(id, 384)
          })

        yield* db.insert(models).values({
          key: "fixture/fixture-embed/384/clear",
          purpose: "search",
          profile: "search-embedding",
          provider: "fixture",
          model: "fixture-embed",
          dimension: 384,
          privacy: "confidential",
          state: "building",
          created: 1
        })
        yield* db.execute(
          sql`insert into core.installations (id, slug, origin, publisher, digest, release, revision, status, grants)
          values (${app}, 'cleared', 'https://cleared.example', 'test', 'digest',
            '{"manifest":{"resources":[{"name":"note"},{"name":"task"}]}}', 1, 'active', '["search.index"]')`
        )

        for (const [kind, id] of [["note", "deleted"], ["note", "kept"], ["task", "dropped"]] as const) {
          yield* upsert(kinds(kind), linked(id, "Linked " + id))
          yield* vector(kind, id)
          assert.deepStrictEqual(yield* left(id), [1, 1, 1])
        }

        yield* upsert(kinds("note"), { ...file("deleted", "Linked deleted"), revision: 2, deleted: true })
        assert.deepStrictEqual(yield* left("deleted"), [0, 0, 0])

        // A release that drops the task kind withdraws only its documents.
        yield* db.execute(sql`update core.installations set revision = 2,
          release = '{"manifest":{"resources":[{"name":"note"}]}}' where id = ${app}`)
        assert.deepStrictEqual(yield* left("dropped"), [0, 0, 0])
        assert.deepStrictEqual(yield* left("kept"), [1, 1, 1])

        const [dropped] = yield* db.select().from(documents).where(
          and(eq(documents.app, app), eq(documents.id, "dropped"))
        )
        assert.containsSubset(dropped, { withdrawn: true, title: "" })

        yield* db.execute(sql`update core.installations set grants = '[]', revision = 3 where id = ${app}`)
        assert.deepStrictEqual(yield* left("kept"), [0, 0, 0])
      }).pipe(Effect.provide([runtime, local]))
    }))

  it.effect("embeds the rest of a batch when one document fails, and retries the failure on request", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      yield* emptyIndex

      const calls: Array<number> = []
      const poisoned = Layer.succeed(
        Embedder,
        Embedder.of({
          embed: (request) =>
            Effect.suspend(() => {
              calls.push(request.inputs.length)

              return request.inputs.some((input) => input.includes("Poison"))
                ? Effect.fail(new EmbeddingError({ reason: "Invalid" }))
                : Effect.succeed({
                  vectors: request.inputs.map((input) => fixtureVector(input, 384)),
                  dimension: 384,
                  profile: "search-embedding",
                  provider: "fixture",
                  model: "fixture-embed"
                })
            })
        })
      )

      yield* Effect.gen(function*() {
        const db = yield* Database
        const source = provider("poisoned", [])

        yield* db.insert(models).values({
          key: "fixture/fixture-embed/384/poison",
          purpose: "search",
          profile: "search-embedding",
          provider: "fixture",
          model: "fixture-embed",
          dimension: 384,
          privacy: "confidential",
          state: "building",
          created: 1
        })
        for (const index of [0, 1, 2, 3, 4, 5, 6, 7]) {
          yield* upsert(source, file(String(index), index === 5 ? "Poison note" : "Plain note " + index))
        }

        yield* embedPass

        const queued = yield* db.select({ id: embeddingQueue.id, attempts: embeddingQueue.attempts }).from(
          embeddingQueue
        )
        const stored = yield* db.select({ id: embeddings.id }).from(embeddings).where(eq(embeddings.app, "poisoned"))

        assert.deepStrictEqual(queued, [{ id: "5", attempts: 1 }])
        assert.strictEqual(stored.length, 7)
        assert.isAtMost(calls.length, 7)

        // The owner queues a permanent failure again once its cause is fixed.
        yield* db.update(embeddingQueue).set({ attempts: 5 })
        yield* retry("fixture/fixture-embed/384/poison")
        const [retried] = yield* db.select({ attempts: embeddingQueue.attempts, reason: embeddingQueue.reason }).from(
          embeddingQueue
        )
        assert.deepStrictEqual(retried, { attempts: 0, reason: null })
        yield* retry("missing").pipe(expectFailure({ _tag: "SearchError", reason: "UnknownModel" }))
      }).pipe(Effect.provide([runtime, local, poisoned]))
    }))

  it.effect("waits without counting an attempt while a model's prices are out of date", () =>
    Effect.gen(function*() {
      const { actor, services } = yield* embedding

      yield* Effect.gen(function*() {
        const db = yield* Database
        const expired = embeddingProfile("expired")

        yield* db.insert(models).values({
          key: "ollama/expired/384",
          purpose: "search",
          profile: "search-expired",
          provider: "ollama",
          model: "expired",
          dimension: 384,
          privacy: "confidential",
          state: "building",
          created: 0
        })
        // The price expired before the test clock's current time.
        yield* Models.configure(actor, { ...expired, pricing: { ...expired.pricing, expiresAt: 0 } })
        yield* upsert(provider("unpriced", []), file("waiting", "Waiting note"))

        yield* embedPass
        const [row] = yield* db.select({ attempts: embeddingQueue.attempts, reason: embeddingQueue.reason })
          .from(embeddingQueue).where(eq(embeddingQueue.id, "waiting"))

        assert.deepStrictEqual(row, { attempts: 0, reason: null })
      }).pipe(Effect.provide(services))
    }))

  it.effect("shows the part of the body around the first matched word", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const record = { ...file("long", "Trip notes"), text: "Packing list. ".repeat(40) + "The harbor opens at six." }
        const source = provider("snippets", [record])

        yield* upsert(source, record)
        const [hit] = (yield* search([source], viewer, "harbor", { semantic: false })).items

        assert.include(hit?.snippet, "The harbor opens at six.")
        assert.isAtMost(hit?.snippet.length ?? 0, 220)
      }).pipe(Effect.provide([runtime, local]))
    }))
})
