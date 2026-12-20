/**
 * Checkpointed provider scans and coverage checks before model activation.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database, type Transaction } from "@envoyos/database/Database"
import { and, count, eq, inArray, max, ne, sql, sum } from "drizzle-orm"
import { Clock, Effect } from "effect"

import { dimension, embed, initialModel } from "./Embeddings.ts"
import { write } from "./Indexing.ts"
import { digest, type Provider, type RecordInput, registered, SearchError } from "./Providers.ts"
import { documents, embeddingQueue, embeddings, generations, models, rebuilds } from "./Schema.ts"

type Job = typeof rebuilds.$inferSelect
// The projection job has no model of its own. It reports the model it last registered: the building one, else the
// active one.
const progress = (model: string) => ({ phase, processed, failed, updatedAt }: Job) => ({
  model,
  phase,
  processed,
  failed,
  updatedAt
})
const fixtureModels = [initialModel, "fixture-v2"]
const coverage = Effect.fnUntraced(function*(tx: Transaction, model: string) {
  const [result] = yield* tx.select({
    documents: count(),
    covered: sql<number>`count(*) filter (where ${embeddings.id} is not null or not ${documents.semantic})`.mapWith(
      Number
    ),
    at: max(documents.indexedAt)
  })
    .from(documents).leftJoin(
      embeddings,
      and(
        eq(embeddings.app, documents.app),
        eq(embeddings.kind, documents.kind),
        eq(embeddings.id, documents.id),
        eq(embeddings.digest, documents.digest),
        eq(embeddings.model, model)
      )
    ).where(eq(documents.deleted, false))
  return result
})

const activeModel = (tx: Transaction) =>
  tx.select().from(models).where(and(eq(models.purpose, "search"), eq(models.state, "active")))

// Until the search.embed task lands, a rebuild step embeds queued documents of the fixture models itself, with the
// regex fixture, inside its transaction.
const embedFixtures = Effect.fnUntraced(function*(tx: Transaction) {
  const queued = yield* tx.select({
    model: embeddingQueue.model,
    app: embeddingQueue.app,
    kind: embeddingQueue.kind,
    id: embeddingQueue.id,
    digest: embeddingQueue.digest,
    dimension: models.dimension,
    title: documents.title,
    body: documents.body
  }).from(embeddingQueue).innerJoin(models, eq(models.key, embeddingQueue.model)).innerJoin(
    documents,
    and(
      eq(documents.app, embeddingQueue.app),
      eq(documents.kind, embeddingQueue.kind),
      eq(documents.id, embeddingQueue.id),
      eq(documents.digest, embeddingQueue.digest)
    )
  ).where(inArray(embeddingQueue.model, fixtureModels))

  for (const row of queued) {
    const { model, app, kind, id, digest } = row
    const embedding = embed(model, row.title + " " + row.body)

    yield* tx.insert(embeddings).values({ model, app, kind, id, digest, dimension: row.dimension, embedding })
      .onConflictDoUpdate({
        target: [embeddings.model, embeddings.app, embeddings.kind, embeddings.id],
        set: { digest, dimension: row.dimension, embedding }
      })
    yield* tx.delete(embeddingQueue).where(
      and(
        eq(embeddingQueue.model, model),
        eq(embeddingQueue.app, app),
        eq(embeddingQueue.kind, kind),
        eq(embeddingQueue.id, id),
        eq(embeddingQueue.digest, digest)
      )
    )
  }

  // New vectors change semantic ranks, so cached searches of their apps must miss.
  const apps = [...new Set(queued.map((row) => row.app))]
  if (apps.length) {
    yield* tx.update(generations).set({ generation: sql`${generations.generation} + 1` }).where(
      inArray(generations.app, apps)
    )
  }
})

// Registers a fixture model and queues every current semantic document for it. With no active model it becomes
// active, as the first fixture model always was. Otherwise it becomes the one building model. A new row starts as
// retiring, so the one-building index never sees two building rows.
const register = Effect.fnUntraced(function*(tx: Transaction, model: string) {
  const size = dimension(model)!
  const now = yield* Clock.currentTimeMillis
  const [active] = yield* activeModel(tx)

  if (active?.key === model) return

  yield* tx.insert(models).values({
    key: model,
    purpose: "search",
    profile: "fixture",
    provider: "fixture",
    model,
    dimension: size,
    privacy: "confidential",
    state: "retiring",
    created: now
  }).onConflictDoNothing()

  const [current] = yield* tx.select().from(models).where(eq(models.key, model)).for("update")

  if (current.state === "building") return

  if (active) {
    yield* tx.update(models).set({ state: "retiring" }).where(
      and(eq(models.purpose, "search"), eq(models.state, "building"))
    )
    yield* tx.update(models).set({ state: "building" }).where(eq(models.key, model))
  } else {
    yield* tx.update(models).set({ state: "active", activated: now }).where(eq(models.key, model))
  }

  yield* tx.insert(embeddingQueue).select(
    tx.select({
      model: sql`${model}`.as("model"),
      app: documents.app,
      kind: documents.kind,
      id: documents.id,
      digest: documents.digest,
      due: sql`${now}::bigint`.as("due"),
      attempts: sql`0`.as("attempts"),
      reason: sql`null::text`.as("reason")
    }).from(documents).where(and(eq(documents.deleted, false), eq(documents.semantic, true)))
  ).onConflictDoNothing()
})

/**
 * Reports active model coverage, index age and the projection rebuild progress. `generation` is the sum of every
 * app's search cache generation.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const diagnostics = Effect.fn("Search.diagnostics")(function*() {
  const db = yield* Database
  return yield* db.transaction((tx) => Effect.gen(function*() {
    const [current] = yield* activeModel(tx)
    const [building] = yield* tx.select({ key: models.key }).from(models).where(
      and(eq(models.purpose, "search"), eq(models.state, "building"))
    )
    const [{ generation }] = yield* tx.select({ generation: sum(generations.generation).mapWith(Number) }).from(
      generations
    )
    const rows = yield* tx.select().from(rebuilds)
    const { documents, covered, at } = yield* coverage(tx, current?.key ?? "")
    const checked = rows.find((row) => row.phase === "complete")?.updatedAt
    const indexedAt = checked === undefined ? at : Math.max(checked, at ?? 0)
    const now = yield* Clock.currentTimeMillis

    return {
      activeModel: current?.key ?? "",
      dimension: current?.dimension ?? 0,
      generation: generation ?? 0,
      documents,
      covered,
      indexAgeMs: indexedAt === null ? null : Math.max(0, now - indexedAt),
      failed: rows.reduce((n, r) => n + r.failed, 0),
      rebuilds: rows.map(progress(building?.key ?? current?.key ?? ""))
    }
  }))
})

/**
 * Switches models only after a completed projection rebuild, when the model covers all current documents. The
 * previous model starts retiring, and every app's cache generation advances.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const activate = Effect.fn("Search.activate")(function*(model: string) {
  if (!dimension(model)) return yield* new SearchError({ reason: "UnknownModel" })
  const db = yield* Database
  yield* db.transaction((tx) => Effect.gen(function*() {
    const [target] = yield* tx.select().from(models).where(eq(models.key, model)).for("update")
    const [job] = yield* tx.select().from(rebuilds)
    const { documents, covered } = yield* coverage(tx, model)
    if (!target || job?.phase !== "complete" || covered !== documents) {
      return yield* new SearchError({ reason: "Incomplete" })
    }
    if (target.state === "active") return

    yield* tx.update(models).set({ state: "retiring" }).where(
      and(eq(models.purpose, "search"), eq(models.state, "active"), ne(models.key, model))
    )
    yield* tx.update(models).set({ state: "active", activated: yield* Clock.currentTimeMillis }).where(
      eq(models.key, model)
    )
    yield* tx.update(generations).set({ generation: sql`${generations.generation} + 1` })
  }))
  return yield* diagnostics()
})

const start = Effect.fnUntraced(function*(model: string, registry: string, restart: boolean) {
  const db = yield* Database
  return yield* db.transaction((tx) => Effect.gen(function*() {
    yield* tx.execute(sql`select pg_advisory_xact_lock(hashtextextended('search:rebuild', 0))`)
    yield* register(tx, model)

    const [job] = yield* tx.select().from(rebuilds)
    if (!restart && job && job.phase !== "complete") {
      if (job.registry !== registry) return yield* new SearchError({ reason: "RegistryChanged" })
      return job
    }
    const next: Job = {
      id: 1,
      registry,
      phase: "running",
      provider: 0,
      cursor: null,
      processed: 0,
      failed: 0,
      updatedAt: yield* Clock.currentTimeMillis
    }
    yield* tx.insert(rebuilds).values(next).onConflictDoUpdate({ target: rebuilds.id, set: next })
    return next
  }))
})

const checkpoint = (job: Job) =>
  and(
    eq(rebuilds.id, job.id),
    eq(rebuilds.registry, job.registry),
    eq(rebuilds.provider, job.provider),
    eq(rebuilds.processed, job.processed),
    eq(rebuilds.updatedAt, job.updatedAt)
  )

const step = Effect.fnUntraced(function*(providers: ReadonlyArray<Provider>, job: Job, batch: number) {
  const db = yield* Database
  const provider = providers[job.provider]

  // Merge two bounded pages so a missing source row becomes a permanent deletion marker. The index page is read
  // first, so a document a live write adds before the provider page is read cannot become a marker.
  const stored = provider ?
    yield* db.select({ id: documents.id, revision: documents.revision, owner: documents.owner }).from(documents).where(
      and(
        eq(documents.app, provider.app),
        eq(documents.kind, provider.kind),
        eq(documents.deleted, false),
        sql`${documents.id} collate "C" > ${job.cursor ?? ""}`
      )
    ).orderBy(sql`${documents.id} collate "C"`).limit(batch) :
    []
  const source = provider ? yield* provider.enumerate(job.cursor ?? undefined, batch) : []
  if (source.length > batch || source.some((r, i) => r.id <= (i ? source[i - 1].id : job.cursor ?? ""))) {
    return yield* new SearchError({ reason: "InvalidPage" })
  }

  const merged = new Map<string, RecordInput>()
  for (const previous of stored) merged.set(previous.id, { ...previous, title: "", text: "", deleted: true })
  for (const row of source) merged.set(row.id, row)
  const keys = Array.from(merged.keys()).sort().slice(0, batch)
  const rows = keys.map((id) => merged.get(id)!)
  return yield* db.transaction((tx) => Effect.gen(function*() {
    // The checkpoint predicate fences concurrent steps. The revision guard in `write` keeps rows read before the
    // transaction from overwriting newer documents.
    // A record with an invalid key fails before any SQL, so skipping it leaves the transaction usable.
    let skipped = 0
    for (const row of rows) {
      yield* write(tx, provider, row).pipe(Effect.catchTag("SearchError", (error) => {
        if (error.reason !== "InvalidRecord") return Effect.fail(error)

        skipped++
        return Effect.logWarning("Skipped an invalid search record", {
          app: provider.app,
          kind: provider.kind,
          id: row.id
        })
      }))
    }

    const index = job.provider + Number(rows.length < batch)
    const next: Job = {
      ...job,
      provider: index,
      cursor: index === job.provider ? rows.at(-1)?.id ?? null : null,
      phase: index >= providers.length ? "complete" : "running",
      failed: job.failed + skipped,
      processed: job.processed + rows.length,
      updatedAt: yield* Clock.currentTimeMillis
    }
    const [won] = yield* tx.update(rebuilds).set(next).where(checkpoint(job)).returning({ id: rebuilds.id })
    if (!won) return yield* new SearchError({ reason: "Busy" })
    yield* embedFixtures(tx)

    return next
  }))
})

/**
 * Processes bounded batches from the saved provider cursor, after registering `model`. Restarting discards the
 * cursor.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const rebuild = Effect.fn("Search.rebuild")(
  function*(providers: ReadonlyArray<Provider>, model = initialModel, batch = 50, steps = 1, restart = false) {
    if (!dimension(model)) return yield* new SearchError({ reason: "UnknownModel" })
    if (!registered(providers)) return yield* new SearchError({ reason: "InvalidProvider" })
    if (
      !Number.isInteger(batch) || batch < 1 || batch > 500 || !Number.isInteger(steps) || steps < 1 || steps > 10000
    ) return yield* new SearchError({ reason: "InvalidPage" })
    const db = yield* Database
    let job = yield* start(model, digest(providers.map((p) => [p.app, p.kind, p.route, p.suffix, p.listOnly])), restart)
    for (let index = 0; index < steps && job.phase !== "complete"; index++) {
      job = yield* step(providers, job, batch).pipe(Effect.tapError((error) => Effect.gen(function*() {
        if (error instanceof SearchError && error.reason === "Busy") return
        yield* db.update(rebuilds).set({ phase: "failed", updatedAt: yield* Clock.currentTimeMillis }).where(
          checkpoint(job)
        )
      })))
    }
    return progress(model)(job)
  }
)
