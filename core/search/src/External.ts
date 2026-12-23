/**
 * External lexical indexes supply candidates only. Every result still passes live authorization.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database, type Transaction } from "@envoyos/database/Database"
import { outside } from "@envoyos/database/Isolation"
import { blockedCapabilities } from "@envoyos/database/schema/Workloads"
import { and, eq, gt, isNull, or, sql } from "drizzle-orm"
import { Clock, Effect, Redacted, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import { randomUUID } from "node:crypto"

import { digest, type Provider, RecordInput, SearchError, type Viewer } from "./Providers.ts"
import { deliveryLease, documents } from "./Schema.ts"
import { SearchConfig } from "./SearchConfig.ts"

const failure = () => new SearchError({ reason: "Incomplete" })

const settings = Effect.gen(function*() {
  const external = (yield* SearchConfig).external
  if (!external) return

  const { provider, url: base, key, index } = external
  if (!/^[\w-]+$/.test(index) || URL.parse(base)?.origin !== base) return yield* failure()

  const meilisearch = provider === "meilisearch"
  const url = base + (meilisearch ? "/indexes/" : "/collections/") + index
  const execute = (request: HttpClientRequest.HttpClientRequest) =>
    request.pipe(
      meilisearch
        ? HttpClientRequest.bearerToken(key)
        : HttpClientRequest.setHeader("X-TYPESENSE-API-KEY", Redacted.value(key)),
      HttpClient.execute,
      Effect.flatMap(HttpClientResponse.filterStatusOk),
      Effect.provideService(FetchHttpClient.RequestInit, { redirect: "error" }),
      Effect.provideService(HttpClient.TracerDisabledWhen, () => true),
      outside("search.request")
    )

  return { base, meilisearch, url, execute }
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
  function*(source: Provider, viewer: Viewer, query: string, limit: number) {
    if (source.localOnly) return

    const backend = yield* settings
    if (!backend) return

    const { meilisearch, url, execute } = backend
    const scope = digest([viewer.owner, source.app, source.kind])
    const request = meilisearch
      ? HttpClientRequest.post(url + "/search").pipe(
        HttpClientRequest.bodyJsonUnsafe({
          q: query,
          limit,
          filter: "scope = " + scope,
          attributesToRetrieve: ["record", "revision", "digest"]
        })
      )
      : HttpClientRequest.get(url + "/documents/search").pipe(
        HttpClientRequest.setUrlParams({
          q: query,
          query_by: "title,body",
          filter_by: "scope:=" + scope,
          per_page: String(Math.min(limit, 250)),
          include_fields: "record,revision,digest"
        })
      )

    const response = yield* execute(request)
    const rows = meilisearch
      ? (yield* HttpClientResponse.schemaBodyJson(Schema.Struct({ hits: Schema.Array(hit) }))(response)).hits
      : (yield* HttpClientResponse.schemaBodyJson(
        Schema.Struct({ hits: Schema.Array(Schema.Struct({ document: hit })) })
      )(
        response
      )).hits.map((x) => x.document)

    return rows.map(({ record, revision, digest }, i) => ({ id: record, revision, digest, rank: 1 - i / rows.length }))
  },
  Effect.timeout("3 seconds"),
  Effect.tapCause((cause) => Effect.logWarning("External search query failed", cause)),
  Effect.mapError(failure)
)

// Withdrawal blanks a row and marks it deleted but keeps its earlier delivery marker. A separate marker
// records that the external copy was replaced by a deletion.
const withdrawnTarget = (target: string) => digest([target, "withdrawn"])

const undelivered = (target: string) =>
  or(
    and(
      isNull(documents.localPath),
      eq(documents.withdrawn, false),
      sql`${documents.deliveredTo} is distinct from ${target}`
    ),
    and(eq(documents.withdrawn, true), sql`${documents.deliveredTo} is distinct from ${withdrawnTarget(target)}`)
  )

/**
 * Whether a record of `app`, or its withdrawal, has not reached the external index yet. Always `false` without an
 * external index.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const pendingRemoval = Effect.fnUntraced(function*(tx: Transaction, app: string) {
  const backend = yield* settings
  if (!backend) return false

  const [pending] = yield* tx.select({ id: documents.id }).from(documents)
    .where(and(eq(documents.app, app), undelivered(digest([backend.url])))).limit(1)

  return !!pending
})

const task = Schema.Struct({ taskUid: Schema.Int })
const progress = Schema.Struct({ status: Schema.String })

// Meilisearch queues every write. Wait for its task so a failed task stays eligible for retry.
const settle = Effect.fnUntraced(function*(
  base: string,
  execute: NonNullable<Effect.Success<typeof settings>>["execute"],
  response: HttpClientResponse.HttpClientResponse
) {
  const { taskUid } = yield* HttpClientResponse.schemaBodyJson(task)(response)
  while (true) {
    const status = yield* execute(HttpClientRequest.get(base + "/tasks/" + taskUid)).pipe(
      Effect.flatMap(HttpClientResponse.schemaBodyJson(progress)),
      Effect.map((item) => item.status)
    )
    if (status === "succeeded") return
    if (status !== "enqueued" && status !== "processing") return yield* failure()

    yield* Effect.sleep("250 millis")
  }
})

// Covers the 25 seconds a batch may take to send, with room for both transactions.
const leaseMs = 60000

// A 202 response only means the batch was queued. Failed tasks must remain eligible for retry.
const deliver = Effect.fnUntraced(
  function*(replay: boolean, batchSize: number) {
    const backend = yield* settings
    if (!backend) return yield* failure()
    const { base, url, meilisearch, execute } = backend
    const db = yield* Database
    const target = digest([url])
    const holder = randomUUID()
    const hidden = sql<
      boolean
    >`exists(select 1 from ${blockedCapabilities} where ${blockedCapabilities.app} = ${documents.app} and ${blockedCapabilities.capability} = 'search')`
    if (replay) yield* db.update(documents).set({ deliveredTo: null })
    let count = 0
    while (true) {
      // Claim the lease and read a batch, then commit before any remote call.
      const rows = yield* db.transaction((tx) =>
        Effect.gen(function*() {
          const now = yield* Clock.currentTimeMillis
          const [lease] = yield* tx.insert(deliveryLease).values({ id: 1, holder, until: now + leaseMs })
            .onConflictDoUpdate({
              target: deliveryLease.id,
              set: { holder, until: now + leaseMs },
              setWhere: sql`${deliveryLease.holder} = ${holder} or ${deliveryLease.until} <= ${now}`
            })
            .returning({ id: deliveryLease.id })
          if (!lease) return undefined

          return yield* tx.select({
            app: documents.app,
            kind: documents.kind,
            id: documents.id,
            owner: documents.owner,
            revision: documents.revision,
            digest: documents.digest,
            deleted: documents.deleted,
            hidden,
            withdrawn: documents.withdrawn,
            title: documents.title,
            body: documents.body
          }).from(documents).where(undelivered(target)).orderBy(
            documents.indexedAt,
            documents.app,
            documents.kind,
            documents.id
          ).limit(batchSize)
        })
      )

      // Another publisher holds the lease and delivers the same documents.
      if (!rows) return { submitted: count }

      const lease = and(eq(deliveryLease.id, 1), eq(deliveryLease.holder, holder))
      const size = yield* Effect.gen(function*() {
        if (!rows.length) {
          yield* db.update(deliveryLease).set({ until: 0 }).where(lease)

          return 0
        }

        // Deleted and hidden documents are removed by ID, so the external index keeps no tombstones.
        const removed = rows.filter((row) => row.deleted || row.hidden).map((row) =>
          digest([row.app, row.kind, row.id])
        )
        const batch = rows.filter((row) => !row.deleted && !row.hidden).map((row) => ({
          id: digest([row.app, row.kind, row.id]),
          record: row.id,
          revision: row.revision,
          digest: row.digest,
          scope: digest([row.owner, row.app, row.kind]),
          title: row.title,
          body: row.body
        }))

        yield* Effect.gen(function*() {
          if (batch.length) {
            const request = meilisearch
              ? HttpClientRequest.post(url + "/documents?primaryKey=id").pipe(HttpClientRequest.bodyJsonUnsafe(batch))
              : HttpClientRequest.post(url + "/documents/import?action=upsert").pipe(
                HttpClientRequest.bodyText(batch.map((item) => JSON.stringify(item)).join("\n"))
              )
            const response = yield* execute(request).pipe(Effect.timeout("15 seconds"))
            if (meilisearch) yield* settle(base, execute, response)
            else {
              const result = yield* response.text.pipe(Effect.timeout("5 seconds"))
              const lines = result.trim().split("\n")
              const ok = Schema.decodeUnknownOption(
                Schema.fromJsonString(Schema.Struct({ success: Schema.Literal(true) }))
              )
              if (lines.length !== batch.length || !lines.every((line) => ok(line)._tag === "Some")) {
                return yield* failure()
              }
            }
          }

          if (removed.length) {
            // Typesense answers a filtered delete synchronously. Missing IDs are not an error for either backend.
            const request = meilisearch
              ? HttpClientRequest.post(url + "/documents/delete-batch").pipe(HttpClientRequest.bodyJsonUnsafe(removed))
              : HttpClientRequest.delete(url + "/documents").pipe(
                HttpClientRequest.setUrlParams({ filter_by: "id:[" + removed.join(",") + "]" })
              )
            const response = yield* execute(request).pipe(Effect.timeout("15 seconds"))
            if (meilisearch) yield* settle(base, execute, response)
            else yield* response.text.pipe(Effect.timeout("5 seconds"))
          }
        }).pipe(Effect.timeout("25 seconds"))

        // Mark only the revisions that were sent, and only while the lease is still ours. A publisher that lost it
        // leaves the documents to the one that took it over.
        return yield* db.transaction((tx) =>
          Effect.gen(function*() {
            const now = yield* Clock.currentTimeMillis
            const [held] = yield* tx.update(deliveryLease).set({ until: 0 }).where(
              and(lease, gt(deliveryLease.until, now))
            ).returning({ id: deliveryLease.id })
            if (!held) return yield* failure()

            yield* tx.update(documents).set({
              deliveredTo: sql`case when ${documents.withdrawn} then ${withdrawnTarget(target)} else ${target} end`
            }).where(or(...rows.map((row) =>
              and(
                eq(documents.app, row.app),
                eq(documents.kind, row.kind),
                eq(documents.id, row.id),
                eq(documents.revision, row.revision),
                eq(documents.deleted, row.deleted),
                row.withdrawn
                  ? eq(documents.withdrawn, true)
                  : and(eq(documents.withdrawn, false), isNull(documents.localPath)),
                eq(hidden, row.hidden)
              )
            )))

            return rows.length
          })
        )
      }).pipe(
        // The batch's own failure is the one to report. An unreleased lease expires on its own.
        Effect.onError(() =>
          db.update(deliveryLease).set({ until: 0 }).where(lease).pipe(
            Effect.catchCause((cause) => Effect.logWarning("Could not release the search delivery lease", cause))
          )
        )
      )
      count += size
      if (!replay || size < batchSize) return { submitted: count }
    }
  },
  Effect.tapCause((cause) => Effect.logWarning("External search sync failed", cause)),
  Effect.mapError(failure)
)

/**
 * The delivery of the next batch of changed records to the external index, or `undefined` without one.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const pendingBatch = Effect.gen(function*() {
  const size = (yield* SearchConfig).batchSize
  if (!(yield* settings)) return

  return deliver(false, size)
})

/**
 * Replay the full projection after recreating an external collection.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const syncExternal = () => SearchConfig.use(({ batchSize }) => deliver(true, batchSize))

/**
 * A one-line count of indexed documents, or of changes pending delivery when an external index is configured. It
 * fails when the external index does not answer.
 * @internal
 */
export const externalStatus = Effect.gen(function*() {
  const backend = yield* settings
  const db = yield* Database
  const [{ total }] = yield* db.select({ total: sql<number>`count(*)::int` }).from(documents).where(
    backend ? undelivered(digest([backend.url])) : eq(documents.deleted, false)
  )

  if (!backend) return total + " indexed documents"

  const { meilisearch, url, execute } = backend
  const response = yield* execute(HttpClientRequest.get(url + (meilisearch ? "/stats" : "")))

  yield* response.text

  return total + " changes pending"
})
