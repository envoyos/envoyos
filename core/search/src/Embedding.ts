/**
 * The `search.embed` scheduler task: claims queued documents, embeds them through the {@link Embedder} outside any
 * transaction, and stores each vector only while its document still has the digest that was embedded.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { inLiterals } from "@envoyos/database/Columns"
import { Database } from "@envoyos/database/Database"
import * as Scheduler from "@envoyos/database/Scheduler"
import { submissionTrace } from "@envoyos/database/TraceContext"
import { and, asc, eq, min, sql } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Clock, Effect } from "effect"
import { randomUUID } from "node:crypto"

import { Embedder, EmbeddingError } from "./Embedder.ts"
import { documents, embeddingQueue, models } from "./Schema.ts"
import { SearchConfig } from "./SearchConfig.ts"

// A claim pushes `due` past the call, so a crashed pass releases its rows after 5 minutes.
const lease = 300000

// Longest input `Embedder` accepts, in UTF-16 code units. A cut never leaves half of a surrogate pair.
const inputLimit = 32768

const input = (title: string, body: string) => {
  const text = title + " " + body

  if (text.length <= inputLimit) return text

  return text.slice(0, /[\uD800-\uDBFF]/.test(text[inputLimit - 1]) ? inputLimit - 1 : inputLimit)
}

// Queue rows the task may claim: below 5 attempts, for a model that still takes vectors. Literals, not parameters, so
// the plan can use the partial `embedding_queue_due` index.
const claimable = and(
  sql`${embeddingQueue.attempts} < 5`,
  eq(models.purpose, "search"),
  inLiterals(models.state, ["building", "active"])
)

// A queue row is claimable only while its document still holds the queued digest. Without this join a stale row could
// stay the oldest due row forever and starve every other row.
const current = and(
  eq(documents.app, embeddingQueue.app),
  eq(documents.kind, embeddingQueue.kind),
  eq(documents.id, embeddingQueue.id),
  eq(documents.digest, embeddingQueue.digest)
)

const nextDue = Effect.gen(function*() {
  const db = yield* Database
  const [row] = yield* db.select({ next: min(embeddingQueue.due).mapWith(Number) }).from(embeddingQueue)
    .innerJoin(models, eq(models.key, embeddingQueue.model)).innerJoin(documents, current).where(claimable)

  return Scheduler.Outcome.Idle({ next: row?.next ?? undefined })
})

type Claimed = {
  readonly app: string
  readonly kind: string
  readonly id: string
  readonly digest: string
}

// The source and `WHERE` of an update (after `FROM`) or a delete (after `USING`) that touches the claimed queue rows of
// `model` only while they still hold the claimed digest. An edit during the call reset its row to a new `due`.
const claimedRows = (
  model: string,
  rows: ReadonlyArray<Claimed>
) => sql`(values ${
  sql.join(rows.map((row) => sql`(${row.app}, ${row.kind}, ${row.id}, ${row.digest})`), sql`, `)
}) as claimed (app, kind, id, digest)
    where ${embeddingQueue.model} = ${model} and ${embeddingQueue.app} = claimed.app
      and ${embeddingQueue.kind} = claimed.kind and ${embeddingQueue.id} = claimed.id
      and ${embeddingQueue.digest} = claimed.digest`

const isTransient = (result: ReadonlyArray<number> | EmbeddingError | undefined) =>
  result instanceof EmbeddingError &&
  (result.reason === "Budget" || result.reason === "Limited" || result.reason === "Unavailable")

// Embeds `inputs` in one call and answers a vector or a failure per input. A failure that points at the input, not at
// the provider, fails the whole call, so the batch is split in halves until the input that fails stands alone. One bad
// document then costs its own attempt and its neighbours still embed.
const embedRows = (
  embedder: Embedder["Service"],
  model: typeof models.$inferSelect,
  inputs: ReadonlyArray<string>
): Effect.Effect<ReadonlyArray<ReadonlyArray<number> | EmbeddingError>, EffectDrizzleQueryError> =>
  Effect.gen(function*() {
    const result = yield* embedder.embed({
      privacy: model.privacy,
      inputs,
      // A key starts one chain of gateway attempts, so a retry after a transient failure needs a new one.
      key: "search.embed:" + randomUUID(),
      trace: (yield* submissionTrace) ?? randomUUID()
    }).pipe(
      Effect.map((embedding) =>
        embedding.provider === model.provider && embedding.model === model.model &&
          embedding.dimension === model.dimension && embedding.vectors.length === inputs.length &&
          embedding.vectors.every((vector) => vector.length === model.dimension)
          ? embedding.vectors
          // The role now resolves to another model or size. Its vectors never go under this model's key, and no
          // smaller batch would fix that.
          : inputs.map(() => new EmbeddingError({ reason: "Invalid" }))
      ),
      Effect.catchTag("EmbeddingError", (error) => Effect.succeed(error))
    )

    if (!(result instanceof EmbeddingError)) return result
    if (isTransient(result) || inputs.length === 1) return inputs.map(() => result)

    const middle = Math.ceil(inputs.length / 2)
    const first = yield* embedRows(embedder, model, inputs.slice(0, middle))
    const second = yield* embedRows(embedder, model, inputs.slice(middle))

    return [...first, ...second]
  })

/**
 * One pass of the `search.embed` task.
 *
 * 1. A short transaction claims up to `SEARCH_EMBED_BATCH` due rows of the oldest due model with
 *    `FOR UPDATE SKIP LOCKED`, and leases them for 5 minutes by moving `due`.
 * 2. One `Embedder.embed` call, outside any transaction.
 * 3. A short transaction stores each vector only where the document still has the embedded digest, deletes the
 *    matching queue rows, and bumps the cache generation of each app once. A document edited during the call keeps
 *    its newer queue row and is embedded again.
 *
 * `Budget`, `Limited` and `Unavailable` move `due` back by `min(1 hour, 30 s * 2^attempts)` without counting an
 * attempt. `Malformed` and `Invalid` split the batch in halves until the failing document stands alone, so only that
 * row counts an attempt, with the same backoff and its reason stored. Vectors from a model other than the claimed one
 * count an attempt for every row. A row at 5 attempts stays queued as a visible failure.
 *
 * Returns `Worked` after a pass that settled its batch, otherwise `Idle` with the earliest claimable `due`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const embedPass = Effect.gen(function*() {
  const db = yield* Database
  const embedder = yield* Embedder
  const batch = (yield* SearchConfig).embedBatch
  const claimedAt = yield* Clock.currentTimeMillis

  const claim = yield* db.transaction((tx) =>
    Effect.gen(function*() {
      const [oldest] = yield* tx.select({ model: models }).from(embeddingQueue)
        .innerJoin(models, eq(models.key, embeddingQueue.model))
        .innerJoin(documents, current)
        .where(and(claimable, sql`${embeddingQueue.due} <= ${claimedAt}`))
        .orderBy(asc(embeddingQueue.due)).limit(1)

      if (!oldest) return undefined

      const { model } = oldest
      const rows = yield* tx.select({
        app: embeddingQueue.app,
        kind: embeddingQueue.kind,
        id: embeddingQueue.id,
        digest: embeddingQueue.digest,
        title: documents.title,
        body: documents.body
      }).from(embeddingQueue).innerJoin(documents, current).where(and(
        eq(embeddingQueue.model, model.key),
        sql`${embeddingQueue.attempts} < 5`,
        sql`${embeddingQueue.due} <= ${claimedAt}`
      )).orderBy(asc(embeddingQueue.due)).limit(batch).for("update", { of: embeddingQueue, skipLocked: true })

      if (!rows.length) return undefined

      yield* tx.execute(
        sql`update ${embeddingQueue} set due = ${claimedAt + lease} from ${claimedRows(model.key, rows)}`
      )

      return { model, rows }
    })
  )

  if (!claim) return yield* nextDue

  const { model, rows } = claim
  const results = yield* embedRows(embedder, model, rows.map((row) => input(row.title, row.body)))

  const now = yield* Clock.currentTimeMillis
  const backoff = sql`${now} + least(3600000, 30000 * power(2, ${embeddingQueue.attempts}))::bigint`
  const waiting = rows.filter((_, index) => isTransient(results[index]))
  const failed = rows.flatMap((row, index) => {
    const result = results[index]

    return result instanceof EmbeddingError && !isTransient(result) ? [{ row, reason: result.reason }] : []
  })
  const embedded = rows.flatMap((row, index) => {
    const result = results[index]

    return result instanceof EmbeddingError ? [] : [{ row, vector: result }]
  })

  if (waiting.length) {
    yield* db.execute(sql`update ${embeddingQueue} set due = ${backoff} from ${claimedRows(model.key, waiting)}`)
  }

  for (const { reason, row } of failed) {
    yield* db.execute(sql`update ${embeddingQueue}
      set attempts = ${embeddingQueue.attempts} + 1, reason = ${reason}, due = ${backoff}
      from ${claimedRows(model.key, [row])}`)
  }

  if (!embedded.length) return failed.length ? Scheduler.Outcome.Worked() : yield* nextDue

  const claimed = claimedRows(model.key, embedded.map(({ row }) => row))
  const vectors = sql.join(
    embedded.map(({ row, vector }) =>
      sql`(${row.app}, ${row.kind}, ${row.id}, ${row.digest}, ${JSON.stringify(vector)}::vector)`
    ),
    sql`, `
  )

  yield* db.transaction((tx) =>
    Effect.gen(function*() {
      // The digest join drops a vector whose document changed during the call, and the model join drops vectors for a
      // model that was retired meanwhile.
      const { rows: stored } = yield* tx.execute<{ app: string }>(sql`insert into search.embeddings
          (model, app, kind, id, dimension, digest, embedding)
        select m.key, d.app, d.kind, d.id, m.dimension, d.digest, v.embedding
        from (values ${vectors}) as v (app, kind, id, digest, embedding)
        join search.documents d on d.app = v.app and d.kind = v.kind and d.id = v.id and d.digest = v.digest
          and not d.deleted and d.semantic
        join search.models m on m.key = ${model.key} and ${inLiterals(sql.raw("m.state"), ["building", "active"])}
        on conflict (model, app, kind, id) do update
          set digest = excluded.digest, dimension = excluded.dimension, embedding = excluded.embedding
        returning app`)

      yield* tx.execute(sql`delete from ${embeddingQueue} using ${claimed}`)

      // New vectors change semantic ranks, so cached searches of their apps must miss.
      const apps = [...new Set(stored.map((row) => row.app))]

      if (apps.length) {
        yield* tx.execute(sql`update search.generations set generation = generation + 1
          where app in (${sql.join(apps.map((app) => sql`${app}`), sql`, `)})`)
      }
    })
  )

  return Scheduler.Outcome.Worked()
})
