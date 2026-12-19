/**
 * Revision guards for out-of-order updates and deletions.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database, type Transaction } from "@envoyos/database/Database"
import { and, eq, sql } from "drizzle-orm"
import { Clock, Effect, Schema } from "effect"

import { embed, initialModel } from "./Embeddings.ts"
import { fingerprint, normalizeRecord, type Provider, RecordInput, registered, SearchError } from "./Providers.ts"
import { documents, embeddings, rebuilds, state } from "./Schema.ts"

/**
 * Lists every model a write must embed: the active model and each model with a saved rebuild. A failed rebuild
 * stays tracked because it resumes from its cursor, and rows behind that cursor must keep their vectors.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const trackedModels = Effect.fnUntraced(function*(tx: Transaction, active: string) {
  const rows = yield* tx.select({ model: rebuilds.model }).from(rebuilds)
  return Array.from(new Set([active, ...rows.map((row) => row.model)]))
})

/**
 * Initializes and locks the index state for the caller's transaction, and reads the models its writes embed.
 *
 * @stability unstable
 * @category resource management
 * @since 0.0.1
 */
export const lockIndex = Effect.fnUntraced(function*(tx: Transaction) {
  yield* tx.insert(state).values({ id: 1, active: initialModel, generation: 0 }).onConflictDoNothing()
  const [current] = yield* tx.select().from(state).where(eq(state.id, 1)).for("update")
  const models = yield* trackedModels(tx, current.active)

  return { ...current, models }
})

/**
 * Updates the active model and increments the generation used to invalidate cached searches.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const advance = Effect.fnUntraced(function*(tx: Transaction, active: string) {
  yield* tx.update(state).set({ active, generation: sql`${state.generation}+1` }).where(eq(state.id, 1))
})

/**
 * Applies a record under the index lock and preserves deletion markers against older revisions. Content is
 * normalized first, so only an invalid `id`, `owner` or `revision` fails `InvalidRecord`, before any SQL runs.
 * Every write embeds each model in `models`, so a live change never drops the vectors a running rebuild already
 * wrote. An unchanged record only fills in missing vectors.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const write = Effect.fnUntraced(
  function*(
    tx: Transaction,
    provider: Pick<Provider, "app" | "kind">,
    input: RecordInput,
    models: ReadonlyArray<string>,
    local?: { path: string; semantic: boolean }
  ) {
    const row = normalizeRecord(input)
    if (!Schema.is(RecordInput)(row)) return yield* new SearchError({ reason: "InvalidRecord" })

    const key = { app: provider.app, kind: provider.kind, id: row.id }
    const deleted = row.deleted ?? false
    const incoming = {
      ...key,
      localPath: local?.path ?? null,
      semantic: local?.semantic ?? true,
      owner: row.owner,
      revision: row.revision,
      title: deleted ? "" : row.title,
      body: deleted ? "" : row.text,
      deleted,
      digest: deleted ? "" : fingerprint(row),
      deliveredTo: null,
      indexedAt: yield* Clock.currentTimeMillis
    }
    const [stored] = yield* tx.select().from(documents).where(
      and(eq(documents.app, key.app), eq(documents.kind, key.kind), eq(documents.id, key.id))
    )
    const changed = !stored || incoming.revision > stored.revision ||
      (incoming.revision === stored.revision && (
        (deleted && !stored.deleted) ||
        (local !== undefined && stored.localPath === "withdrawn")
      ))
    const current = changed ? incoming : stored

    if (changed) {
      yield* tx.insert(documents).values(incoming).onConflictDoUpdate({
        target: [documents.app, documents.kind, documents.id],
        set: incoming
      })
      yield* tx.delete(embeddings).where(
        and(eq(embeddings.app, key.app), eq(embeddings.kind, key.kind), eq(embeddings.id, key.id))
      )
    }
    if (!current.deleted && current.semantic) {
      // A change deletes every vector above, so any vector left belongs to the current digest.
      for (const model of models) {
        const embedding = embed(model, current.title + " " + current.body)
        const values = { ...key, model, digest: current.digest, dimension: embedding.length, embedding }
        yield* tx.insert(embeddings).values(values).onConflictDoNothing()
      }
    }
    return changed
  }
)

/**
 * Applies one provider update and advances the index generation when the record changes.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const upsert = Effect.fn("Search.upsert")(function*(provider: Provider, row: RecordInput) {
  if (!registered([provider])) return yield* new SearchError({ reason: "InvalidProvider" })
  const db = yield* Database
  return yield* db.transaction((tx) => Effect.gen(function*() {
    const { active, models } = yield* lockIndex(tx)
    const changed = yield* write(tx, provider, row, models)
    if (changed) yield* advance(tx, active)
    return changed
  }))
})
