/**
 * Per-document index writes: revision guards for out-of-order updates and deletions, links, embedding queue entries
 * and per-app cache generations.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { inLiterals } from "@envoyos/database/Columns"
import { Database, type Transaction } from "@envoyos/database/Database"
import { and, eq, sql } from "drizzle-orm"
import { Clock, Effect, Schema } from "effect"

import { fingerprint, normalizeRecord, type Provider, RecordInput, registered, SearchError } from "./Providers.ts"
import { documents, embeddingQueue, embeddings, generations, links, models } from "./Schema.ts"

/**
 * Applies a record and preserves deletion markers against older revisions. Content is normalized first, so only an
 * invalid `id`, `owner`, `revision` or link fails `InvalidRecord`, before any SQL runs. A changed write replaces the
 * document's links with the record's, and a deletion removes them.
 *
 * The write locks its app's cache generation row and then its own document, with a transaction advisory lock, so
 * writers in different apps never wait on each other. The revision guard, not a global lock, stops a stale row from
 * bringing back a deleted one. A changed semantic document is queued once for every `building` or `active` search
 * model, and the `search.embed` task embeds it later outside any transaction. A deletion, or a document that is no
 * longer semantic, deletes its stored vectors, since a vector can give back much of its text. Otherwise a vector whose
 * digest no longer matches its document stays out of results until it is overwritten. A changed write
 * bumps its app's cache generation. One transaction must write documents of one app only, or two writers could lock
 * the generation rows in opposite orders.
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
    local?: { path: string; semantic: boolean }
  ) {
    const row = normalizeRecord(input)
    if (!Schema.is(RecordInput)(row)) return yield* new SearchError({ reason: "InvalidRecord" })

    const key = { app: provider.app, kind: provider.kind, id: row.id }
    const deleted = row.deleted ?? false
    const now = yield* Clock.currentTimeMillis
    const incoming = {
      ...key,
      localPath: local?.path ?? null,
      semantic: local?.semantic ?? true,
      owner: row.owner,
      revision: row.revision,
      title: deleted ? "" : row.title,
      body: deleted ? "" : row.text,
      deleted,
      withdrawn: false,
      digest: deleted ? "" : fingerprint(row),
      deliveredTo: null,
      indexedAt: now
    }

    // The generation row is locked before the document, in every writer, so a transaction that writes many documents
    // of one app cannot deadlock with a single write of one of them.
    yield* tx.insert(generations).values({ app: key.app, generation: 0 }).onConflictDoUpdate({
      target: generations.app,
      set: { generation: sql`${generations.generation}` }
    })
    yield* tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${"search:" + key.app + ":" + key.kind + ":" + key.id}, 0))`
    )

    const document = and(eq(documents.app, key.app), eq(documents.kind, key.kind), eq(documents.id, key.id))
    const [stored] = yield* tx.select().from(documents).where(document)
    const changed = !stored || incoming.revision > stored.revision ||
      (incoming.revision === stored.revision && (
        (deleted && !stored.deleted) ||
        (local !== undefined && stored.withdrawn)
      ))

    if (!changed) return false

    yield* tx.insert(documents).values(incoming).onConflictDoUpdate({
      target: [documents.app, documents.kind, documents.id],
      set: incoming
    })

    // The links belong to the revision just stored, so an older revision that lost the guard cannot bring one back.
    yield* tx.delete(links).where(and(eq(links.app, key.app), eq(links.kind, key.kind), eq(links.id, key.id)))
    const targets = deleted ? [] : row.links ?? []
    if (targets.length) {
      yield* tx.insert(links).values(targets.map(({ relation, target }) => ({
        ...key,
        relation,
        targetApp: target.app,
        targetKind: target.kind,
        targetId: target.id,
        owner: row.owner
      }))).onConflictDoNothing()
    }

    const queued = and(
      eq(embeddingQueue.app, key.app),
      eq(embeddingQueue.kind, key.kind),
      eq(embeddingQueue.id, key.id)
    )

    if (incoming.deleted || !incoming.semantic) {
      yield* tx.delete(embeddingQueue).where(queued)
      yield* tx.delete(embeddings).where(
        and(eq(embeddings.app, key.app), eq(embeddings.kind, key.kind), eq(embeddings.id, key.id))
      )
    } else {
      yield* tx.insert(embeddingQueue).select(
        tx.select({
          model: models.key,
          app: sql`${key.app}`.as("app"),
          kind: sql`${key.kind}`.as("kind"),
          id: sql`${key.id}`.as("id"),
          digest: sql`${incoming.digest}`.as("digest"),
          due: sql`${now}::bigint`.as("due"),
          attempts: sql`0`.as("attempts"),
          reason: sql`null::text`.as("reason")
        }).from(models).where(and(eq(models.purpose, "search"), inLiterals(models.state, ["building", "active"])))
      ).onConflictDoUpdate({
        target: [embeddingQueue.model, embeddingQueue.app, embeddingQueue.kind, embeddingQueue.id],
        set: { digest: incoming.digest, due: now, attempts: 0, reason: null }
      })
    }

    yield* tx.update(generations).set({ generation: sql`${generations.generation} + 1` }).where(
      eq(generations.app, key.app)
    )

    return true
  }
)

/**
 * Applies one provider update in its own transaction.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const upsert = Effect.fn("Search.upsert")(function*(provider: Provider, row: RecordInput) {
  if (!registered([provider])) return yield* new SearchError({ reason: "InvalidProvider" })

  const db = yield* Database

  return yield* db.transaction((tx) => write(tx, provider, row))
})
