/**
 * Checkpointed provider scans that rebuild the document projection, and index diagnostics.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { and, count, eq, max, sql, sum } from "drizzle-orm"
import { Clock, Effect } from "effect"

import { write } from "./Indexing.ts"
import { digest, type Provider, type RecordInput, registered, SearchError } from "./Providers.ts"
import { documents, generations, rebuilds } from "./Schema.ts"

type Job = typeof rebuilds.$inferSelect

const progress = ({ phase, processed, failed, updatedAt }: Job) => ({ phase, processed, failed, updatedAt })

/**
 * Reports the document count, index age and the projection rebuild progress. `generation` is the sum of every app's
 * search cache generation. Embedding model coverage is `Models.coverage`.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const diagnostics = Effect.fn("Search.diagnostics")(function*() {
  const db = yield* Database
  return yield* db.transaction((tx) => Effect.gen(function*() {
    const [{ generation }] = yield* tx.select({ generation: sum(generations.generation).mapWith(Number) }).from(
      generations
    )
    const [{ documents: total, at }] = yield* tx.select({ documents: count(), at: max(documents.indexedAt) })
      .from(documents).where(eq(documents.deleted, false))
    const rows = yield* tx.select().from(rebuilds)
    const checked = rows.find((row) => row.phase === "complete")?.updatedAt
    const indexedAt = checked === undefined ? at : Math.max(checked, at ?? 0)
    const now = yield* Clock.currentTimeMillis

    return {
      generation: generation ?? 0,
      documents: total,
      indexAgeMs: indexedAt === null ? null : Math.max(0, now - indexedAt),
      failed: rows.reduce((n, r) => n + r.failed, 0),
      rebuilds: rows.map(progress)
    }
  }))
})

const start = Effect.fnUntraced(function*(registry: string, restart: boolean) {
  const db = yield* Database
  return yield* db.transaction((tx) => Effect.gen(function*() {
    yield* tx.execute(sql`select pg_advisory_xact_lock(hashtextextended('search:rebuild', 0))`)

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

    return next
  }))
})

/**
 * Processes bounded batches of the document projection from the saved provider cursor. Restarting discards the
 * cursor. Changed documents are queued for every building or active embedding model as they are written.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const rebuild = Effect.fn("Search.rebuild")(
  function*(providers: ReadonlyArray<Provider>, batch = 50, steps = 1, restart = false) {
    if (!registered(providers)) return yield* new SearchError({ reason: "InvalidProvider" })
    if (
      !Number.isInteger(batch) || batch < 1 || batch > 500 || !Number.isInteger(steps) || steps < 1 || steps > 10000
    ) return yield* new SearchError({ reason: "InvalidPage" })
    const db = yield* Database
    let job = yield* start(digest(providers.map((p) => [p.app, p.kind, p.route, p.suffix, p.listOnly])), restart)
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
