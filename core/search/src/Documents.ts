/**
 * Candidate ranking and live authorization before exposing search metadata.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { ReadCache } from "@envoyos/cache/ReadCache"
import { Database } from "@envoyos/database/Database"
import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm"
import { Effect, Schema } from "effect"

import { dimension, embed } from "./Embeddings.ts"
import { externalCandidates } from "./External.ts"
import { fingerprint, type Provider, RecordInput, registered, SearchError, type Viewer } from "./Providers.ts"
import { documents, embeddings, generations, models } from "./Schema.ts"

/**
 * Applies one provider revision to the search index.
 *
 * @stability unstable
 * @category re-exports
 * @since 0.0.1
 */
export { upsert } from "./Indexing.ts"

const candidates = Schema.Array(
  Schema.Struct({ id: RecordInput.fields.id, revision: Schema.Int, digest: Schema.String, rank: Schema.Number })
)
const page = Schema.Struct({
  limit: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 50 })),
  offset: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 200 }))
})
const queryText = Schema.String.check(Schema.isMaxLength(256), Schema.makeFilter((q) => !q.includes("\0")))

const rankCandidates = Effect.fnUntraced(
  function*(
    provider: Provider,
    viewer: Viewer,
    query: string,
    words: ReadonlyArray<string>,
    model: string | undefined,
    window: number,
    external?: Options["vector"]
  ) {
    const db = yield* Database
    const terms = sql`to_tsvector('english', ${documents.title} || ' ' || ${documents.body})`
    const search = sql`to_tsquery('english', ${words.join(" | ")})`
    const matches = sql`${terms} @@ ${search}`
    const title = ilike(documents.title, "%" + query.replace(/[\\%_]/g, "\\$&") + "%")
    const similar = sql`${documents.title} % ${query}`
    const matched = sql.join(words.map((word) => sql`(${terms} @@ plainto_tsquery('english', ${word}))::int`), sql` + `)
    const lexical = sql`(case when lower(${documents.title}) = lower(${query}) then 4 when ${title} then 2 else 0 end
    + (${matched})::float / ${words.length}
    + ts_rank_cd(${terms}, ${search}, 32)
    + similarity(${documents.title}, ${query}))`
    const vector = external?.values ?? (model ? embed(model, query) : [])
    const useVector = Boolean(model && vector.some((v) => v !== 0))
    const semantic = useVector ?
      sql`case when ${embeddings.model} = ${model} and vector_dims(${embeddings.embedding}) = ${vector.length}
     and vector_norm(${embeddings.embedding}) > 0 then 1 - (${embeddings.embedding} <=> ${
       JSON.stringify(vector)
     }::vector) else 0 end` :
      sql`0`
    const rank = sql<number>`(${external?.only ? sql`0` : lexical} + ${semantic})`.mapWith(Number)
    const select = db.select({ id: documents.id, revision: documents.revision, digest: documents.digest, rank }).from(
      documents
    )
    const source = useVector ?
      select.leftJoin(
        embeddings,
        and(
          eq(embeddings.app, documents.app),
          eq(embeddings.kind, documents.kind),
          eq(embeddings.id, documents.id),
          eq(embeddings.model, model!),
          eq(embeddings.dimension, vector.length),
          eq(embeddings.digest, documents.digest)
        )
      ) :
      select
    if (!external?.only) {
      const remote = yield* externalCandidates(provider, viewer, query, window).pipe(
        Effect.catch((error) =>
          Effect.logWarning("Search provider unavailable, using PostgreSQL", error).pipe(Effect.as(undefined))
        )
      )
      if (remote?.length) {
        const seen = new Set<string>()
        const local = yield* localRows()
        return [...remote, ...local].filter((row) => {
          const key = JSON.stringify([row.id, row.revision, row.digest])
          if (seen.has(key)) return false
          seen.add(key)
          return true
        })
      }
    }
    return yield* localRows()
    function localRows() {
      return source.where(and(
        eq(documents.owner, viewer.owner),
        eq(documents.app, provider.app),
        eq(documents.kind, provider.kind),
        eq(documents.deleted, false),
        external?.only
          ? sql`${semantic} >= 0.5`
          : or(matches, title, similar, useVector ? sql`${semantic} >= 0.5` : undefined)
      )).orderBy(desc(rank), documents.id).limit(window)
    }
  }
)

type Options = {
  readonly limit?: number
  readonly offset?: number
  readonly vector?: { readonly model: string; readonly values: ReadonlyArray<number>; readonly only: boolean }
  readonly semantic?: boolean
  readonly semanticApps?: ReadonlyArray<string>
}
const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0

/**
 * Ranks indexed candidates and resolves each against current access and content before returning the page.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const search = Effect.fn("Search.query")(
  function*(providers: ReadonlyArray<Provider>, viewer: Viewer, input: string, options: Options = {}) {
    if (!registered(providers)) return yield* new SearchError({ reason: "InvalidProvider" })
    const { offset = 0, limit = 20 } = options
    if (!Schema.is(page)({ offset, limit }) || !Schema.is(queryText)(input)) {
      return yield* new SearchError({ reason: "InvalidPage" })
    }
    const query = input.trim().toLowerCase()
    const words = [...new Set(query.match(/[\p{L}\p{N}]+/gu) ?? [])].slice(0, 16)
    if (!words.length) return { items: [], count: 0 }

    const db = yield* Database
    const cache = yield* ReadCache
    const [current] = yield* db.select({ key: models.key }).from(models).where(
      and(eq(models.purpose, "search"), eq(models.state, "active"))
    )
    const active = options.vector?.model ?? current?.key
    const semantic = options.semantic !== false && active !== undefined && (options.vector || dimension(active))
    // Each app's generation versions its cached ranks, so a write in one app keeps every other app's cache.
    const versions = new Map(
      (yield* db.select().from(generations).where(inArray(generations.app, providers.map((item) => item.app))))
        .map((row) => [row.app, row.generation])
    )
    const window = offset + limit + 20
    for (let size = window;; size = Math.min(4096, size * 2)) {
      const selections = yield* Effect.forEach(
        providers,
        Effect.fnUntraced(function*(provider) {
          const model = semantic && (options.semanticApps === undefined || options.semanticApps.includes(provider.app))
            ? active
            : undefined
          const rank = rankCandidates(provider, viewer, query, words, model, size, options.vector)

          const rows = options.vector ? yield* rank : yield* cache.read(
            {
              operation: "search",
              app: provider.app,
              audience: JSON.stringify([
                viewer.environment,
                viewer.audience,
                viewer.owner,
                viewer.grantRevision,
                viewer.connectionId,
                viewer.targetId
              ]),
              revision: versions.get(provider.app) ?? 0,
              args: [provider.kind, model ?? null, query, size]
            },
            candidates,
            rank
          )
          return rows.map((row) => ({ ...row, provider }))
        }),
        { concurrency: 4 }
      )

      const ordered = selections.flat().sort((a, b) =>
        b.rank - a.rank || compare(a.provider.app, b.provider.app) || compare(a.provider.kind, b.provider.kind) ||
        compare(a.id, b.id)
      )
      const items = []
      let allowed = 0
      for (const candidate of ordered) {
        const { provider, id } = candidate
        const current = yield* provider.resolve(viewer, id)
        if (
          !current || current.deleted || current.id !== id || current.owner !== viewer.owner ||
          current.revision !== candidate.revision || fingerprint(current) !== candidate.digest
        ) continue
        if (allowed++ < offset) continue
        items.push({
          app: provider.app,
          kind: provider.kind,
          id,
          title: current.title,
          snippet: current.text.slice(0, 220),
          link: current.link ?? (provider.listOnly
            ? provider.route
            : provider.route + "/" + encodeURIComponent(id) + (provider.suffix ?? ""))
        })
        if (items.length === limit) break
      }
      if (items.length === limit || size >= 4096 || selections.every((rows) => rows.length < size)) {
        return { items, count: items.length }
      }
    }
  }
)
