/**
 * External lexical indexes supply candidates only. Every result still passes live authorization.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { gt, sql } from "drizzle-orm"
import { Config, Effect, Redacted, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"

import { digest, type Provider, RecordInput, SearchError, type Viewer } from "./Providers.ts"
import { documents } from "./Schema.ts"

const failure = () => new SearchError({ reason: "Incomplete" })
const settings = Effect.gen(function*() {
  const provider = yield* Config.Literals(["postgres", "meilisearch", "typesense"], "ENVOYOS_SEARCH_PROVIDER").pipe(
    Config.withDefault("postgres")
  )
  if (provider === "postgres") return
  const base = yield* Config.NonEmptyString("ENVOYOS_SEARCH_URL")
  const key = yield* Config.Redacted("ENVOYOS_SEARCH_KEY")
  const index = yield* Config.NonEmptyString("ENVOYOS_SEARCH_INDEX")
  if (!/^[\w-]+$/.test(index) || URL.parse(base)?.origin !== base) return yield* failure()
  const meili = provider === "meilisearch"
  const url = base + (meili ? "/indexes/" : "/collections/") + index
  const execute = (request: HttpClientRequest.HttpClientRequest) =>
    request.pipe(
      meili
        ? HttpClientRequest.bearerToken(key)
        : HttpClientRequest.setHeader("X-TYPESENSE-API-KEY", Redacted.value(key)),
      HttpClient.execute,
      Effect.flatMap(HttpClientResponse.filterStatusOk),
      Effect.provide(FetchHttpClient.layer),
      Effect.provideService(FetchHttpClient.RequestInit, { redirect: "error" }),
      Effect.provideService(HttpClient.TracerDisabledWhen, () => true)
    )
  return { meili, url, execute }
})

const hit = Schema.Struct({ record: RecordInput.fields.id, revision: Schema.Int, digest: Schema.String })

/**
 * Search an owner and source partition using an opaque filter.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const externalCandidates = Effect.fnUntraced(
  function*(source: Provider, viewer: Viewer, q: string, limit: number) {
    const backend = yield* settings
    if (!backend) return
    const { meili, url, execute } = backend
    const scope = digest([viewer.owner, source.app, source.kind])
    const request = meili
      ? HttpClientRequest.post(url + "/search").pipe(
        HttpClientRequest.bodyJsonUnsafe({
          q,
          limit,
          filter: "scope = " + scope,
          attributesToRetrieve: ["record", "revision", "digest"]
        })
      )
      : HttpClientRequest.get(url + "/documents/search").pipe(
        HttpClientRequest.setUrlParams({
          q,
          query_by: "title,body",
          filter_by: "scope:=" + scope,
          per_page: String(Math.min(limit, 250)),
          include_fields: "record,revision,digest"
        })
      )
    const response = yield* execute(request)
    const rows = meili
      ? (yield* HttpClientResponse.schemaBodyJson(Schema.Struct({ hits: Schema.Array(hit) }))(response)).hits
      : (yield* HttpClientResponse.schemaBodyJson(
        Schema.Struct({ hits: Schema.Array(Schema.Struct({ document: hit })) })
      )(
        response
      )).hits.map((x) => x.document)
    return rows.map(({ record, revision, digest }, i) => ({ id: record, revision, digest, rank: 1 - i / rows.length }))
  },
  Effect.timeout("3 seconds"),
  Effect.mapError(failure)
)

/**
 * Replay current projections and tombstones in bounded batches into a provisioned index.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const syncExternal = Effect.fnUntraced(function*() {
  const backend = yield* settings
  if (!backend) return yield* failure()
  const { url, meili, execute } = backend
  const db = yield* Database
  let count = 0
  let cursor = ""
  const id = sql<string>`jsonb_build_array(${documents.app},${documents.kind},${documents.id})::text`
  while (true) {
    const rows = yield* db.select({
      app: documents.app,
      kind: documents.kind,
      id: documents.id,
      owner: documents.owner,
      revision: documents.revision,
      digest: documents.digest,
      deleted: documents.deleted,
      title: documents.title,
      body: documents.body,
      cursor: id
    }).from(documents).where(gt(id, cursor)).orderBy(id).limit(50)
    if (!rows.length) return { submitted: count }
    const batch = rows.map((row) => ({
      id: digest([row.app, row.kind, row.id]),
      record: row.id,
      revision: row.revision,
      digest: row.digest,
      scope: row.deleted ? "deleted" : digest([row.owner, row.app, row.kind]),
      title: row.title,
      body: row.body
    }))
    const request = meili
      ? HttpClientRequest.post(url + "/documents?primaryKey=id").pipe(HttpClientRequest.bodyJsonUnsafe(batch))
      : HttpClientRequest.post(url + "/documents/import?action=upsert").pipe(
        HttpClientRequest.bodyText(batch.map((item) => JSON.stringify(item)).join("\n"))
      )
    const response = yield* execute(request).pipe(Effect.timeout("15 seconds"))
    const result = yield* response.text.pipe(Effect.timeout("5 seconds"))
    if (!meili) {
      const lines = result.trim().split("\n")
      const ok = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Struct({ success: Schema.Literal(true) })))
      if (lines.length !== rows.length || !lines.every((line) => ok(line)._tag === "Some")) return yield* failure()
    }
    count += rows.length
    const last = rows[rows.length - 1]
    cursor = last.cursor
  }
}, Effect.mapError(failure))
