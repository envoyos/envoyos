/**
 * The lifecycle of search embedding models: add the model the `system/search-embedding` role resolves to, follow
 * its coverage, activate it, and retire the model it replaced.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database, type Transaction } from "@envoyos/database/Database"
import * as Scheduler from "@envoyos/database/Scheduler"
import { submissionTrace } from "@envoyos/database/TraceContext"
import type { EmbeddingDimension, Privacy } from "@envoyos/protocol/ai/Profiles"
import { and, eq, sql } from "drizzle-orm"
import { Clock, Effect } from "effect"
import { randomUUID } from "node:crypto"

import { Embedder, EmbeddingError } from "./Embedder.ts"
import { SearchError } from "./Providers.ts"
import { documents, embeddingQueue, embeddings, generations, models } from "./Schema.ts"

/**
 * How long a replaced model keeps its vectors after the activation that retired it, in milliseconds, so the owner can
 * still compare results before the rows go.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const retireAfter = 86400000

// Embedding rows one retirement pass deletes, so no pass holds a long transaction.
const retireBatch = 5000

// Adding and activating models take this lock, so a check and the write that depends on it see the same states.
const lockModels = (tx: Transaction) =>
  tx.execute(sql`select pg_advisory_xact_lock(hashtextextended('search:models', 0))`)

/**
 * One search model with its build progress. `documents` counts every semantic, non-deleted document, `covered` those
 * with a vector of their current digest, `pending` the queued rows still below 5 attempts, and `failures` up to 20 of
 * the rows that reached 5 attempts, with the reason of the last one.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Coverage {
  readonly key: string
  readonly state: typeof models.$inferSelect.state
  readonly profile: string
  readonly provider: string
  readonly model: string
  readonly dimension: typeof EmbeddingDimension.Type
  readonly privacy: typeof models.$inferSelect.privacy
  readonly created: number
  readonly activated: number | null
  readonly documents: number
  readonly covered: number
  readonly pending: number
  readonly failed: number
  readonly failures: ReadonlyArray<
    { readonly app: string; readonly kind: string; readonly id: string; readonly reason: string | null }
  >
}

/**
 * Lists every search model, oldest first, with its coverage, in one query.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const coverage = Effect.fn("Search.coverage")(function*() {
  const db = yield* Database
  const { rows } = yield* db.execute<{
    key: string
    state: Coverage["state"]
    profile: string
    provider: string
    model: string
    // The models_dimension CHECK keeps it a supported size.
    dimension: Coverage["dimension"]
    privacy: Coverage["privacy"]
    created: string
    activated: string | null
    documents: string
    covered: string
    pending: string
    failed: string
    failures: Coverage["failures"]
  }>(sql`select m.key, m.state, m.profile, m.provider, m.model, m.dimension, m.privacy, m.created, m.activated,
      total.documents,
      (select count(*) from search.embeddings e join search.documents d using (app, kind, id)
        where e.model = m.key and e.digest = d.digest and d.semantic and not d.deleted) as covered,
      (select count(*) from search.embedding_queue q where q.model = m.key and q.attempts < 5) as pending,
      (select count(*) from search.embedding_queue q where q.model = m.key and q.attempts >= 5) as failed,
      (select coalesce(json_agg(f), '[]') from (select q.app, q.kind, q.id, q.reason from search.embedding_queue q
        where q.model = m.key and q.attempts >= 5 order by q.app, q.kind, q.id limit 20) f) as failures
    from search.models m
    cross join (select count(*) as documents from search.documents where semantic and not deleted) total
    where m.purpose = 'search'
    order by m.created, m.key`)

  return rows.map((row): Coverage => ({
    ...row,
    created: Number(row.created),
    activated: row.activated === null ? null : Number(row.activated),
    documents: Number(row.documents),
    covered: Number(row.covered),
    pending: Number(row.pending),
    failed: Number(row.failed)
  }))
})

/**
 * Starts building the model the `system/search-embedding` role resolves to. One probe input goes through the
 * {@link Embedder}, outside any transaction, and must return one vector of the size the role reports. The model
 * key is `<provider>/<model>/<dimension>`.
 *
 * The new `building` model gets a queue row for every semantic, non-deleted document without a current vector of
 * that key, and the `search.embed` task embeds them. Adding the model that is already building or active changes
 * nothing. Adding a retiring model builds it again from the vectors it kept. Fails `Incomplete` while another model
 * is building, and with the probe's {@link EmbeddingError} when the role cannot embed.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const add = Effect.fn("Search.addModel")(function*(privacyClass: typeof Privacy.Type) {
  const db = yield* Database
  const embedder = yield* Embedder

  const [building] = yield* db.select({ key: models.key }).from(models).where(
    and(eq(models.purpose, "search"), eq(models.state, "building"))
  )

  // Checked before the probe as well, so a refused add costs no embedding call.
  if (building) return yield* new SearchError({ reason: "Incomplete" })

  const probe = yield* embedder.embed({
    privacy: privacyClass,
    inputs: ["EnvoyOS search model probe"],
    key: "search.probe:" + randomUUID(),
    trace: (yield* submissionTrace) ?? randomUUID()
  })

  if (probe.vectors.length !== 1 || probe.vectors[0].length !== probe.dimension) {
    return yield* new EmbeddingError({ reason: "Malformed" })
  }

  const key = probe.provider + "/" + probe.model + "/" + probe.dimension

  yield* db.transaction((tx) =>
    Effect.gen(function*() {
      yield* lockModels(tx)

      const now = yield* Clock.currentTimeMillis
      const [current] = yield* tx.select().from(models).where(eq(models.key, key))

      if (current?.state === "building" || current?.state === "active") return

      const [other] = yield* tx.select({ key: models.key }).from(models).where(
        and(eq(models.purpose, "search"), eq(models.state, "building"))
      )

      if (other) return yield* new SearchError({ reason: "Incomplete" })

      const row = {
        key,
        purpose: "search" as const,
        profile: probe.profile,
        provider: probe.provider,
        model: probe.model,
        dimension: probe.dimension,
        privacy: privacyClass,
        state: "building" as const,
        created: now,
        activated: null
      }

      yield* tx.insert(models).values(row).onConflictDoUpdate({ target: models.key, set: row })

      yield* tx.insert(embeddingQueue).select(
        tx.select({
          model: sql`${key}`.as("model"),
          app: documents.app,
          kind: documents.kind,
          id: documents.id,
          digest: documents.digest,
          due: sql`${now}::bigint`.as("due"),
          attempts: sql`0`.as("attempts"),
          reason: sql`null::text`.as("reason")
        }).from(documents).where(and(
          eq(documents.deleted, false),
          eq(documents.semantic, true),
          sql`not exists (select 1 from ${embeddings} where ${embeddings.model} = ${key}
            and ${embeddings.app} = ${documents.app} and ${embeddings.kind} = ${documents.kind}
            and ${embeddings.id} = ${documents.id} and ${embeddings.digest} = ${documents.digest})`
        ))
      ).onConflictDoUpdate({
        target: [embeddingQueue.model, embeddingQueue.app, embeddingQueue.kind, embeddingQueue.id],
        set: { digest: sql`excluded.digest`, due: now, attempts: 0, reason: null }
      })
    })
  )

  return yield* coverage()
})

/**
 * Makes a building model answer semantic queries. Allowed only when its queue holds no row below 5 attempts: rows
 * that reached 5 stay visible as failures and do not block. One transaction retires the active model, activates this
 * one and bumps every app's cache generation. Activating the active model changes nothing. Fails `UnknownModel` for a
 * key that names no search model, and `Incomplete` for a retiring model or a build with work left.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const activate = Effect.fn("Search.activateModel")(function*(key: string) {
  const db = yield* Database

  yield* db.transaction((tx) =>
    Effect.gen(function*() {
      yield* lockModels(tx)

      const [target] = yield* tx.select().from(models).where(and(eq(models.key, key), eq(models.purpose, "search")))

      if (!target) return yield* new SearchError({ reason: "UnknownModel" })
      if (target.state === "active") return
      if (target.state !== "building") return yield* new SearchError({ reason: "Incomplete" })

      const [pending] = yield* tx.select({ id: embeddingQueue.id }).from(embeddingQueue).where(
        and(eq(embeddingQueue.model, key), sql`${embeddingQueue.attempts} < 5`)
      ).limit(1)

      if (pending) return yield* new SearchError({ reason: "Incomplete" })

      yield* tx.update(models).set({ state: "retiring" }).where(
        and(eq(models.purpose, "search"), eq(models.state, "active"))
      )
      yield* tx.update(models).set({ state: "active", activated: yield* Clock.currentTimeMillis }).where(
        eq(models.key, key)
      )
      yield* tx.update(generations).set({ generation: sql`${generations.generation} + 1` })
    })
  )

  return yield* coverage()
})

/**
 * Queues the failed rows of a building or active search model again: rows at 5 attempts start over at 0 attempts and
 * are due now, so the `search.embed` task retries them after a provider outage. Fails `UnknownModel` for a key that
 * names no search model, and `Incomplete` for a retiring one.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const retry = Effect.fn("Search.retryModel")(function*(key: string) {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis

  yield* db.transaction((tx) =>
    Effect.gen(function*() {
      yield* lockModels(tx)

      const [target] = yield* tx.select({ state: models.state }).from(models).where(
        and(eq(models.key, key), eq(models.purpose, "search"))
      )

      if (!target) return yield* new SearchError({ reason: "UnknownModel" })
      if (target.state === "retiring") return yield* new SearchError({ reason: "Incomplete" })

      yield* tx.update(embeddingQueue).set({ attempts: 0, reason: null, due: now }).where(
        and(eq(embeddingQueue.model, key), sql`${embeddingQueue.attempts} >= 5`)
      )
      yield* tx.execute(sql`select pg_notify('envoyos_work', 'search.embed')`)
    })
  )

  return yield* coverage()
})

/**
 * One pass of the `Search.retire` task. A retiring search model keeps its vectors until {@link retireAfter} has
 * passed since the active model's activation. Each pass then deletes up to 5,000 of its embedding rows, and the pass
 * that finds fewer deletes the model row, whose queue rows cascade. Knowledge models never retire here: a knowledge
 * index keeps the vectors of its earlier configurations so a rebuild can roll back to them.
 *
 * Returns `Worked` while rows remain, otherwise `Idle` with the time the next retiring model becomes due.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const retire = Effect.gen(function*() {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis

  return yield* db.transaction((tx) =>
    Effect.gen(function*() {
      const [active] = yield* tx.select({ activated: models.activated }).from(models).where(
        and(eq(models.purpose, "search"), eq(models.state, "active"))
      )
      const [retiring] = yield* tx.select({ key: models.key }).from(models).where(
        and(eq(models.purpose, "search"), eq(models.state, "retiring"))
      ).orderBy(models.created, models.key).limit(1).for("update", { skipLocked: true })

      if (!retiring) return Scheduler.Outcome.Idle({ next: undefined })

      const due = (active?.activated ?? 0) + retireAfter

      if (due > now) return Scheduler.Outcome.Idle({ next: due })

      const { rows } = yield* tx.execute<{ deleted: string }>(sql`with removed as (
          delete from ${embeddings} where ctid in (
            select ctid from ${embeddings} where ${embeddings.model} = ${retiring.key} limit ${retireBatch}
          ) returning 1
        ) select count(*) as deleted from removed`)

      if (Number(rows[0]?.deleted ?? 0) < retireBatch) {
        yield* tx.delete(models).where(and(eq(models.key, retiring.key), eq(models.state, "retiring")))
      }

      return Scheduler.Outcome.Worked()
    })
  )
})
