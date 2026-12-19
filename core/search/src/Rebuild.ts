/**
 * Checkpointed provider scans and coverage checks before model activation.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database, type Transaction } from "@envoyos/database/Database"
import { and, count, eq, max, sql } from "drizzle-orm"
import { Clock, Effect } from "effect"

import { dimension, initialModel } from "./Embeddings.ts"
import { advance, lockIndex, write } from "./Indexing.ts"
import { digest, type Provider, type RecordInput, registered, SearchError } from "./Providers.ts"
import { documents, embeddings, rebuilds, state } from "./Schema.ts"

type Job = typeof rebuilds.$inferSelect
const progress = ({ model, phase, processed, failed, updatedAt }: Job) => ({
  model,
  phase,
  processed,
  failed,
  updatedAt
})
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
        eq(embeddings.model, model),
        eq(embeddings.dimension, dimension(model) ?? 0),
        sql`vector_dims(${embeddings.embedding}) = ${dimension(model) ?? 0}`
      )
    ).where(eq(documents.deleted, false))
  return result
})

/**
 * Reports active model coverage, index age and saved rebuild progress.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const diagnostics = Effect.fn("Search.diagnostics")(function*() {
  const db = yield* Database
  return yield* db.transaction((tx) => Effect.gen(function*() {
    const [current] = yield* tx.select().from(state).where(eq(state.id, 1))
    const activeModel = current?.active ?? initialModel
    const rows = yield* tx.select().from(rebuilds).orderBy(rebuilds.model)
    const { documents, covered, at } = yield* coverage(tx, activeModel)
    const checked = rows.find((row) => row.model === activeModel && row.phase === "complete")?.updatedAt
    const indexedAt = checked === undefined ? at : Math.max(checked, at ?? 0)
    const now = yield* Clock.currentTimeMillis

    return {
      activeModel,
      dimension: dimension(activeModel) ?? 0,
      generation: current?.generation ?? 0,
      documents,
      covered,
      indexAgeMs: indexedAt === null ? null : Math.max(0, now - indexedAt),
      failed: rows.reduce((n, r) => n + r.failed, 0),
      rebuilds: rows.map(progress)
    }
  }))
})

/**
 * Switches models only after a completed rebuild covers all current documents.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const activate = Effect.fn("Search.activate")(function*(model: string) {
  if (!dimension(model)) return yield* new SearchError({ reason: "UnknownModel" })
  const db = yield* Database
  yield* db.transaction((tx) => Effect.gen(function*() {
    const { active } = yield* lockIndex(tx)
    const [job] = yield* tx.select().from(rebuilds).where(eq(rebuilds.model, model))
    const { documents, covered } = yield* coverage(tx, model)
    if (job?.phase !== "complete" || covered !== documents) return yield* new SearchError({ reason: "Incomplete" })
    if (active !== model) yield* advance(tx, model)
  }))
  return yield* diagnostics()
})

const start = Effect.fnUntraced(function*(model: string, registry: string, restart: boolean) {
  const db = yield* Database
  return yield* db.transaction((tx) => Effect.gen(function*() {
    yield* lockIndex(tx)
    const [job] = yield* tx.select().from(rebuilds).where(eq(rebuilds.model, model))
    if (!restart && job && job.phase !== "complete") {
      if (job.registry !== registry) return yield* new SearchError({ reason: "RegistryChanged" })
      return job
    }
    const next: Job = {
      model,
      registry,
      phase: "running",
      provider: 0,
      cursor: null,
      processed: 0,
      failed: 0,
      updatedAt: yield* Clock.currentTimeMillis
    }
    yield* tx.insert(rebuilds).values(next).onConflictDoUpdate({ target: rebuilds.model, set: next })
    return next
  }))
})

const checkpoint = (job: Job) =>
  and(
    eq(rebuilds.model, job.model),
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
    // lock from overwriting newer documents.
    const { active, models } = yield* lockIndex(tx)

    // A record with an invalid key fails before any SQL, so skipping it leaves the transaction usable.
    let skipped = 0
    for (const row of rows) {
      yield* write(tx, provider, row, models).pipe(Effect.catchTag("SearchError", (error) => {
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
    const [won] = yield* tx.update(rebuilds).set(next).where(checkpoint(job)).returning({ model: rebuilds.model })
    if (!won) return yield* new SearchError({ reason: "Busy" })
    if (rows.length) yield* advance(tx, active)

    return next
  }))
})

/**
 * Processes bounded batches from the saved provider cursor. Restarting discards that model's cursor.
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
    return progress(job)
  }
)
