/**
 * Hybrid candidate ranking and live authorization before exposing search metadata.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { ReadCache } from "@envoyos/cache/ReadCache"
import { Database } from "@envoyos/database/Database"
import { EmbeddingDimension, type Privacy } from "@envoyos/protocol/ai/Profiles"
import { type SQL, sql } from "drizzle-orm"
import { Effect, Option, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { Embedder, EmbeddingError } from "./Embedder.ts"
import { externalCandidates } from "./External.ts"
import {
  fingerprint,
  type Provider,
  RecordInput,
  registered,
  type Resolved,
  SearchError,
  type Viewer
} from "./Providers.ts"

// The standard reciprocal rank fusion constant: a list position p adds 1 / (60 + p) to a candidate's rank.
const fusionConstant = 60

// Cosine distance above which a vector neighbor is not a match. It suits normalized vectors. Change it only with
// measured recall.
const semanticCutoff = 0.5

const candidates = Schema.Array(Schema.Struct({
  app: Schema.String,
  kind: Schema.String,
  id: RecordInput.fields.id,
  revision: Schema.Number,
  digest: Schema.String,
  rank: Schema.Number
}))
const page = Schema.Struct({
  limit: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 50 })),
  offset: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 200 }))
})
const queryText = Schema.String.check(Schema.isMaxLength(256), Schema.makeFilter((q) => !q.includes("\0")))
const queryVector = Schema.Array(Schema.Finite)

type ActiveModel = {
  readonly key: string
  readonly dimension: typeof EmbeddingDimension.Type
  readonly privacy: typeof Privacy.Type
  readonly provider: string
  readonly model: string
}

type Semantic = {
  readonly model: string
  readonly dimension: typeof EmbeddingDimension.Type
  readonly values: ReadonlyArray<number>
  readonly providers: ReadonlyArray<Provider>
}

type Options = {
  readonly limit?: number
  readonly offset?: number
  readonly vector?: { readonly model: string; readonly values: ReadonlyArray<number>; readonly only: boolean }
  readonly semantic?: boolean
  readonly semanticApps?: ReadonlyArray<string>
}

// Characters of body text a hit shows, around its first matched word.
const snippetLength = 220

// The window of `text` around the first query word it contains, or its start. Cuts fall on code point boundaries.
const snippet = (text: string, words: ReadonlyArray<string>) => {
  const lower = text.toLowerCase()
  const found = words.map((word) => lower.indexOf(word)).filter((index) => index >= 0)
  const first = found.length ? Math.min(...found) : 0
  let start = Math.max(0, Math.min(first - snippetLength / 2, text.length - snippetLength))
  let end = Math.min(text.length, start + snippetLength)

  if (/[\uDC00-\uDFFF]/.test(text[start] ?? "")) start++
  if (/[\uD800-\uDBFF]/.test(text[end - 1] ?? "")) end--

  return text.slice(start, end)
}

const providerKey = (app: string, kind: string) => JSON.stringify([app, kind])
const candidateKey = (app: string, kind: string, id: string) => JSON.stringify([app, kind, id])

const scope = (providers: ReadonlyArray<Provider>) =>
  sql`(d.app, d.kind) in (${sql.join(providers.map(({ app, kind }) => sql`(${app}, ${kind})`), sql`, `)})`

/**
 * One statement per pass: a lexical list, an external list and a k-NN list, each ranked by position and fused by
 * reciprocal rank. `semantic.dimension` comes from the `embeddingDimension` literals, so it is safe to inline, and
 * it must be a literal for the planner to pick the partial `embeddings_hnsw_<N>` index. Exported so tests can explain
 * the plan of the statement that actually runs.
 *
 * @internal
 */
export const rankStatement = (input: {
  readonly owner: string
  readonly query: string
  readonly words: ReadonlyArray<string>
  readonly window: number
  readonly lexical: ReadonlyArray<Provider>
  readonly remote: ReadonlyArray<{ readonly app: string; readonly kind: string; readonly id: string }>
  readonly semantic: Semantic | undefined
}) => {
  const { owner, query, words, window, lexical, remote, semantic } = input
  const lists: Array<SQL> = []

  if (lexical.length) {
    // The match test repeats the `search_terms` index expression so the planner uses the index. Scoring reads `t.terms`,
    // parsed once per matched document: `offset 0` keeps the planner from inlining the parse into every reference.
    const parsed = sql`to_tsvector('english', d.title || ' ' || d.body)`
    const tsquery = sql`to_tsquery('english', ${words.join(" | ")})`
    const pattern = "%" + query.replace(/[\\%_]/g, "\\$&") + "%"
    const matched = sql.join(
      words.map((word) => sql`(t.terms @@ plainto_tsquery('english', ${word}))::int`),
      sql` + `
    )
    const score = sql`(case when lower(d.title) = lower(${query}) then 4 when d.title ilike ${pattern} then 2 else 0 end
      + (${matched})::float8 / ${words.length}::float8
      + ts_rank_cd(t.terms, ${tsquery}, 32)
      + similarity(d.title, ${query}))`

    lists.push(sql`select app, kind, id, null::text as digest,
        row_number() over (order by score desc, app, kind, id) as position
      from (
        select d.app, d.kind, d.id, ${score} as score
        from search.documents d
        cross join lateral (select ${parsed} as terms offset 0) t
        where d.owner = ${owner} and ${scope(lexical)} and not d.deleted
          and (${parsed} @@ ${tsquery} or d.title ilike ${pattern} or d.title % ${query})
        order by score desc, d.app, d.kind, d.id
        limit ${window}
      ) lexical`)
  }

  if (remote.length) {
    const ranked = JSON.stringify(remote.map(({ app, kind, id }, index) => ({ app, kind, id, position: index + 1 })))

    lists.push(sql`select app, kind, id, null::text as digest, position
      from jsonb_to_recordset(${ranked}::jsonb) as remote(app text, kind text, id text, position bigint)`)
  }

  if (semantic) {
    const size = sql.raw(String(semantic.dimension))
    const vector = sql`${JSON.stringify(semantic.values)}::vector(${size})`

    // The cutoff applies after the limit. Both follow distance order, so the result is the same, and a query with
    // no near neighbor does not make the iterative scan read the whole index. The digest check waits for the outer
    // join: as a join key here it makes the planner expect one row and trade the index for a sequential scan.
    lists.push(sql`select app, kind, id, digest, row_number() over (order by distance, app, kind, id) as position
      from (
        select e.app, e.kind, e.id, e.digest, e.embedding::vector(${size}) <=> ${vector} as distance
        from search.embeddings e
        join search.documents d using (app, kind, id)
        where e.dimension = ${size} and e.model = ${semantic.model}
          and d.owner = ${owner} and ${scope(semantic.providers)} and d.semantic and not d.deleted
        order by distance
        limit ${window}
      ) semantic
      where distance <= ${sql.raw(String(semanticCutoff))}`)
  }

  return sql`select d.app, d.kind, d.id, d.revision::float8 as revision, d.digest,
      sum(1.0 / (${sql.raw(String(fusionConstant))} + fused.position))::float8 as rank
    from (${sql.join(lists.map((list) => sql`(${list})`), sql` union all `)}) fused
    join search.documents d using (app, kind, id)
    where d.owner = ${owner} and not d.deleted and (fused.digest is null or fused.digest = d.digest)
    group by d.app, d.kind, d.id, d.revision, d.digest
    order by rank desc, d.app, d.kind, d.id
    limit ${window}`
}

const rank = Effect.fnUntraced(function*(input: Parameters<typeof rankStatement>[0]) {
  if (!input.lexical.length && !input.remote.length && !input.semantic) return []

  const db = yield* Database
  const statement = rankStatement(input)

  if (!input.semantic) return (yield* db.execute<typeof candidates.Type[number]>(statement)).rows

  // The transaction only scopes the settings. Owner and app filters drop most neighbors, so the k-NN scan must keep
  // reading past ef_search candidates.
  return yield* db.transaction((tx) =>
    Effect.gen(function*() {
      yield* tx.execute(
        sql`select set_config('hnsw.iterative_scan', 'relaxed_order', true), set_config('hnsw.ef_search', '100', true)`
      )

      return (yield* tx.execute<typeof candidates.Type[number]>(statement)).rows
    })
  )
})

// The external engine replaces the PostgreSQL lexical list of the providers it indexes. `undefined` means no engine
// is configured or it failed, and PostgreSQL ranks every provider.
const externalList = Effect.fnUntraced(function*(
  providers: ReadonlyArray<Provider>,
  viewer: Viewer,
  query: string,
  window: number
) {
  const indexed = providers.filter((provider) => !provider.localOnly)
  if (!indexed.length) return

  const lists = yield* Effect.forEach(
    indexed,
    (provider) =>
      Effect.map(
        externalCandidates(provider, viewer, query, window),
        (rows) => rows?.map((row) => ({ ...row, app: provider.app, kind: provider.kind }))
      ),
    { concurrency: 4 }
  ).pipe(
    Effect.catch((error) =>
      Effect.logWarning("Search provider unavailable, using PostgreSQL", error).pipe(Effect.as(undefined))
    )
  )
  if (!lists || lists.some((rows) => rows === undefined)) return

  const rows = lists.flatMap((rows) => rows ?? []).sort((a, b) => b.rank - a.rank)

  return { indexed, rows: rows.slice(0, window) }
})

// Embeds the query once per model and query text. The vector depends on nothing else, so it is cached for every
// viewer. A result from another model or size lies in another vector space and is rejected. Callers that never embed,
// such as lexical tools, need not provide an `Embedder`.
const embedQuery = Effect.fnUntraced(function*(model: ActiveModel, query: string) {
  const cache = yield* ReadCache
  const embedder = yield* Effect.serviceOption(Embedder)
  if (Option.isNone(embedder)) return yield* new EmbeddingError({ reason: "Unavailable" })

  return yield* cache.read(
    { operation: "search.query-vector", app: "system", audience: "", revision: model.key, args: [query] },
    queryVector,
    Effect.gen(function*() {
      const span = yield* Effect.option(Effect.currentSpan)
      const result = yield* embedder.value.embed({
        privacy: model.privacy,
        inputs: [query],
        // A key starts one chain of gateway attempts and is never accepted twice. The cache above already deduplicates,
        // so a repeated query after the cache expires needs a new key.
        key: "search.query:" + randomUUID(),
        trace: Option.match(span, { onNone: () => randomUUID(), onSome: (span) => span.traceId })
      })
      const [values] = result.vectors

      if (
        result.provider !== model.provider || result.model !== model.model || result.dimension !== model.dimension ||
        values?.length !== model.dimension
      ) return yield* new EmbeddingError({ reason: "Invalid" })

      return values
    })
  )
})

/**
 * Ranks indexed candidates and resolves them against current access and content before returning the page.
 *
 * Each pass runs one rank statement for every provider: a lexical list and, with an active search model, a k-NN list
 * over its vectors, fused by reciprocal rank. The query vector comes from the `Embedder` outside any transaction and
 * is cached for 10 minutes per model and query. When embedding fails the search stays lexical and the result carries
 * `semantic: "unavailable"`, as it does without an `Embedder` in context. `options.vector` supplies a vector instead,
 * with its model key. Candidates are resolved in one `resolveMany` call per provider per pass, and a candidate checked
 * in an earlier pass is never sent again.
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
    if (!words.length || !providers.length) return { items: [] }

    const db = yield* Database
    const cache = yield* ReadCache
    const apps = [...new Set(providers.map((provider) => provider.app))].sort()

    // Each app's generation versions its cached ranks, so a write in one app keeps every other app's cache.
    const { rows: [current] } = yield* db.execute<{
      readonly model: ActiveModel | null
      readonly generations: Readonly<Record<string, number>>
    }>(sql`select
      (select json_build_object('key', key, 'dimension', dimension, 'privacy', privacy, 'provider', provider,
        'model', model) from search.models where purpose = 'search' and state = 'active') as model,
      (select coalesce(json_object_agg(app, generation), '{}'::json) from search.generations
        where app in (${sql.join(apps.map((app) => sql`${app}`), sql`, `)})) as generations`)

    const semanticProviders = options.semantic === false ?
      [] :
      providers.filter((provider) => options.semanticApps === undefined || options.semanticApps.includes(provider.app))
    let semantic: Omit<Semantic, "providers"> | undefined
    let unavailable = false

    if (options.vector) {
      const { model, values } = options.vector
      const dimension = values.length
      if (Schema.is(EmbeddingDimension)(dimension)) semantic = { model, dimension, values }
    } else if (current.model && semanticProviders.length) {
      const model = current.model
      const values = yield* embedQuery(model, query).pipe(
        Effect.catchTag(
          "EmbeddingError",
          (error) =>
            Effect.logWarning("Search embedding unavailable, using lexical search", error).pipe(Effect.as(undefined))
        )
      )

      if (values) semantic = { model: model.key, dimension: model.dimension, values }
      else unavailable = true
    }

    const vectors = semantic && semanticProviders.length ? { ...semantic, providers: semanticProviders } : undefined
    const lexical = options.vector?.only !== true
    const revision = JSON.stringify(apps.map((app) => current.generations[app] ?? 0))
    const byProvider = new Map(providers.map((provider) => [providerKey(provider.app, provider.kind), provider]))
    const checked = new Map<string, Resolved | undefined>()
    const window = offset + limit + 20

    for (let size = window;; size = Math.min(4096, size * 2)) {
      const load = Effect.gen(function*() {
        const external = lexical ? yield* externalList(providers, viewer, query, size) : undefined
        const indexed = new Set(external?.indexed)

        return yield* rank({
          owner: viewer.owner,
          query,
          words,
          window: size,
          lexical: lexical ? providers.filter((provider) => !indexed.has(provider)) : [],
          remote: external?.rows ?? [],
          semantic: vectors
        })
      })
      const ordered = options.vector ? yield* load : yield* cache.read(
        {
          operation: "search",
          app: apps.join(","),
          audience: JSON.stringify([
            viewer.environment,
            viewer.audience,
            viewer.owner,
            viewer.grantRevision,
            viewer.connectionId,
            viewer.targetId
          ]),
          revision,
          args: [
            JSON.stringify(providers.map((provider) => [provider.app, provider.kind])),
            JSON.stringify(vectors?.providers.map((provider) => [provider.app, provider.kind]) ?? []),
            vectors?.model ?? null,
            query,
            size
          ]
        },
        candidates,
        load
      )

      const unchecked = new Map<Provider, Array<string>>()
      for (const { app, kind, id } of ordered) {
        const provider = byProvider.get(providerKey(app, kind))
        if (!provider || checked.has(candidateKey(app, kind, id))) continue

        const ids = unchecked.get(provider)
        if (ids) ids.push(id)
        else unchecked.set(provider, [id])
      }

      yield* Effect.forEach(
        unchecked,
        ([provider, ids]) =>
          Effect.map(provider.resolveMany(viewer, ids), (found) => {
            for (const id of ids) checked.set(candidateKey(provider.app, provider.kind, id), found.get(id))
          }),
        { concurrency: 4, discard: true }
      )

      const items = []
      let allowed = 0
      for (const candidate of ordered) {
        const { app, kind, id } = candidate
        const provider = byProvider.get(providerKey(app, kind))
        const current = checked.get(candidateKey(app, kind, id))
        if (
          !provider || !current || current.deleted || current.id !== id || current.owner !== viewer.owner ||
          current.revision !== candidate.revision || fingerprint(current) !== candidate.digest
        ) continue
        if (allowed++ < offset) continue
        items.push({
          app,
          kind,
          id,
          title: current.title,
          snippet: snippet(current.text, words),
          link: current.link ?? (provider.listOnly
            ? provider.route
            : provider.route + "/" + encodeURIComponent(id) + (provider.suffix ?? ""))
        })
        if (items.length === limit) break
      }

      if (items.length === limit || size >= 4096 || ordered.length < size) {
        return { items, ...unavailable ? { semantic: "unavailable" as const } : {} }
      }
    }
  }
)
