/**
 * Durable job submissions and atomic local effects in the application's PostgreSQL database.
 * @stability unstable
 * @since 0.0.1
 */
import { Uuid } from "@envoyos/sdk/Identifiers"
import { Submission } from "@envoyos/sdk/Jobs"
import { Clock, Context, Effect, Latch, Option, Result, Schema } from "effect"
import { SqlClient } from "effect/sql"

/**
 * Append once to the application's migration history. No Core connection is required.
 *
 * Frozen: apps concatenate this text into their first migration, and their databases record its digest. Any edit,
 * even to whitespace, makes every existing app database `Divergent`. Ship a later outbox change as a new exported step
 * that apps append to their history.
 * @stability unstable
 * @category migrations
 * @since 0.0.1
 */
export const migration = `
DO $$ BEGIN
CREATE TABLE job_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  installation uuid NOT NULL, owner_id uuid NOT NULL, revision integer NOT NULL,
  job text NOT NULL, operation_key text NOT NULL, digest bytea NOT NULL, request jsonb,
  attempts integer NOT NULL DEFAULT 0, lease uuid, due bigint, reason text,
  run_id uuid, acknowledged bigint,
  UNIQUE (installation, owner_id, job, operation_key)
);
CREATE INDEX job_outbox_due ON job_outbox (installation, due, id) WHERE due IS NOT NULL;
CREATE INDEX job_outbox_ack ON job_outbox (acknowledged) WHERE acknowledged IS NOT NULL;
CREATE TABLE job_receipts (
  run_id uuid, step text, digest text NOT NULL, deadline bigint NOT NULL, result jsonb NOT NULL,
  PRIMARY KEY (run_id, step)
);
CREATE INDEX job_receipts_expiry ON job_receipts (deadline);
END $$`

const identifier = Uuid

// Opened by an enqueue in this process, so an idle dispatcher looks again at once instead of after its fallback poll.
// The enqueue's transaction may not have committed yet, so a woken dispatcher also polls again shortly after.
const Pending = Context.Reference<Latch.Latch>("@envoyos/runtime/Outbox/Pending", {
  defaultValue: () => Latch.makeUnsafe(false)
})

/**
 * Bind a reference-only job request to the owner and installation revision that authorized the domain write.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Intent = Schema.Struct({
  installation: identifier,
  owner: identifier,
  revision: Submission.fields.version,
  request: Submission
})

/**
 * Persist references only. Never pass credentials or personal content as job input.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Intent = typeof Intent.Type

/**
 * A transport refusal or a local replay that cannot be applied safely.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class OutboxError extends Schema.TaggedError<OutboxError>()("OutboxError", {
  reason: Schema.Literals(["Unavailable", "Limited", "Denied", "Invalid", "Conflict"])
}) {}

/**
 * Send an intent to Core using the current installation credential. Return its stable run UUID. `dispatch` bounds each
 * delivery at 10 seconds and fails it as `Unavailable`, so a sender needs no timeout of its own.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Deliver<R = never> = (intent: Intent) => Effect.Effect<string, OutboxError, R>

const validate = Effect.fnUntraced(function*(intent: Intent) {
  const { installation, owner, request, revision } = yield* Schema.decodeUnknownEffect(Intent, {
    onExcessProperty: "error"
  })(intent).pipe(Effect.mapError(() => new OutboxError({ reason: "Invalid" })))

  const body = JSON.stringify(request)

  if (Buffer.byteLength(body) > 65536) return yield* new OutboxError({ reason: "Invalid" })

  // jsonb normalizes object key order. A successful acknowledgment can discard the input.
  const sql = yield* SqlClient.SqlClient
  const digest = sql`sha256(convert_to(jsonb_build_array(${revision}::integer, ${body}::jsonb)::text, 'UTF8'))`
  const match = sql`installation=${installation} AND owner_id=${owner} AND job=${request.job}
    AND operation_key=${request.key} AND digest=${digest}`

  return { sql, installation, owner, request, revision, body, digest, match }
})

/**
 * Commit a job intent inside the same SqlClient transaction as the domain change.
 * Repeating the same key and request is safe. Changing the request or revision conflicts.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const enqueue = Effect.fn("Outbox.enqueue")(function*(intent: Intent) {
  const { sql, installation, owner, request, revision, body, digest, match } = yield* validate(intent)

  if (Option.isNone(yield* Effect.serviceOption(sql.transactionService))) {
    return yield* new OutboxError({ reason: "Invalid" })
  }

  const now = yield* Clock.currentTimeMillis
  const [created] = yield* sql`
    INSERT INTO job_outbox (installation,owner_id,revision,job,operation_key,digest,request,due)
    VALUES (${installation},${owner},${revision},${request.job},${request.key},${digest},${body}::jsonb,${now})
    ON CONFLICT (installation,owner_id,job,operation_key) DO NOTHING RETURNING id`

  if (created) {
    yield* (yield* Pending).open
    return
  }

  const [same] = yield* sql`SELECT id FROM job_outbox WHERE ${match}`

  if (!same) return yield* new OutboxError({ reason: "Conflict" })
})

/**
 * Return the latest disposition without exposing inputs. Due times are UTC milliseconds.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const inspect = Effect.fn("Outbox.inspect")(function*(intent: Intent) {
  const { sql, match } = yield* validate(intent)
  const rows = yield* sql<{
    status: "pending" | "acknowledged" | "refused"
    attempts: number
    reason: OutboxError["reason"] | null
    due: number | null
    run: string | null
  }>`SELECT CASE WHEN run_id IS NOT NULL THEN 'acknowledged'
      WHEN due IS NULL THEN 'refused' ELSE 'pending' END AS status,
    attempts,reason,due::float8 AS due,run_id AS run FROM job_outbox WHERE ${match}`

  return rows.at(0) ?? null
})

/**
 * After review, requeue the exact refused intent. Core still verifies the original authorization.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const retry = Effect.fn("Outbox.retry")(function*(intent: Intent) {
  const { sql, match } = yield* validate(intent)
  const now = yield* Clock.currentTimeMillis
  const [reset] = yield* sql`UPDATE job_outbox
    SET attempts=0, reason=NULL, due=${now}
    WHERE ${match} AND due IS NULL AND run_id IS NULL RETURNING id`

  if (!reset) return yield* new OutboxError({ reason: "Conflict" })
})

interface Claim extends Intent {
  id: string
  lease: string
  attempts: number
}

const send = Effect.fnUntraced(function*<R>(claim: Claim, deliver: Deliver<R>) {
  if (claim.attempts > 8) return yield* new OutboxError({ reason: "Unavailable" })

  const intent = yield* Schema.decodeUnknownEffect(Intent)(claim).pipe(
    Effect.mapError(() => new OutboxError({ reason: "Invalid" }))
  )

  const run = yield* deliver(intent).pipe(
    Effect.timeoutOrElse({
      duration: "10 seconds",
      orElse: () => Effect.fail(new OutboxError({ reason: "Unavailable" }))
    })
  )

  if (!Schema.is(identifier)(run)) return yield* new OutboxError({ reason: "Unavailable" })

  return run
})

/**
 * Claim at most four pending submissions outside any business transaction. A lost response
 * retries the same key. An interrupted claim becomes available again after 30 seconds. Each delivery gets
 * 10 seconds, well inside that lease, so a slow reply ends as `Unavailable` before another dispatcher can claim
 * the same intent.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const dispatch = Effect.fn("Outbox.dispatch")(function*<R>(installation: string, deliver: Deliver<R>) {
  const sql = yield* SqlClient.SqlClient

  if (!Schema.is(identifier)(installation) || Option.isSome(yield* Effect.serviceOption(sql.transactionService))) {
    return yield* new OutboxError({ reason: "Invalid" })
  }

  const now = yield* Clock.currentTimeMillis
  const claims = yield* sql<Claim>`
    WITH ready AS (
      SELECT id FROM job_outbox WHERE installation=${installation} AND due<=${now}
      ORDER BY due,id LIMIT 4 FOR UPDATE SKIP LOCKED
    )
    UPDATE job_outbox AS jobs SET lease=gen_random_uuid(),due=${now + 30000},attempts=jobs.attempts+1
    FROM ready WHERE jobs.id=ready.id
    RETURNING jobs.id,lease,attempts,installation,owner_id AS owner,revision,request`

  yield* Effect.forEach(claims, (claim) => Effect.gen(function*() {
    const result = yield* Effect.result(send(claim, deliver))
    const settled = yield* Clock.currentTimeMillis
    const current = sql`id=${claim.id} AND lease=${claim.lease}`

    if (Result.isSuccess(result)) {
      yield* sql`UPDATE job_outbox SET run_id=${result.success}, acknowledged=${settled},
        due=NULL, reason=NULL, request=NULL, lease=NULL WHERE ${current}`
      return
    }

    const reason = result.failure.reason
    const again = claim.attempts < 8 && (reason === "Limited" || reason === "Unavailable")
    const due = again ? settled + 1000 * 2 ** (claim.attempts - 1) : null

    yield* sql`UPDATE job_outbox SET reason=${reason}, due=${due}, lease=NULL WHERE ${current}`
  }), { concurrency: 4, discard: true })

  return claims.length
})

/**
 * Run in the app's worker scope after migration verification. An enqueue in the same process wakes it at once. Without
 * one it backs off to one poll a minute, which still picks up intents other processes committed.
 * Prune expired records at startup and hourly. Database outages leave claims recoverable.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const run = Effect.fn("Outbox.run")(function*<R>(installation: string, deliver: Deliver<R>) {
  const pending = yield* Pending
  let wait = 250
  let nextPrune = 0

  while (true) {
    yield* pending.close
    const count = yield* dispatch(installation, deliver).pipe(
      Effect.catchTag("SqlError", () => Effect.logWarning("Job outbox unavailable").pipe(Effect.as(0)))
    )

    const now = yield* Clock.currentTimeMillis
    if (now >= nextPrune) {
      const removed = yield* prune().pipe(
        Effect.catchTag("SqlError", () => Effect.logWarning("Job receipt cleanup unavailable").pipe(Effect.as(null)))
      )
      const backlog = removed && (removed.acknowledgments === 100 || removed.receipts === 100)
      nextPrune = now + (backlog ? 5000 : 3600000)
    }

    wait = count > 0 ? 250 : Math.min(wait * 2, 60000)
    if (count >= 4) continue

    const woken = yield* Effect.raceFirst(
      Effect.sleep(wait).pipe(Effect.as(false)),
      pending.await.pipe(Effect.as(true))
    )
    if (woken) wait = 125
  }
})

const receipt = Schema.Struct({
  run: identifier,
  step: Submission.fields.key,
  digest: Schema.NonEmptyString.check(Schema.isMaxLength(256)),
  deadline: Schema.Int
})

/**
 * Commit a local SQL mutation and its JSON receipt together. Use the original run deadline in
 * UTC milliseconds and a digest that identifies the step input. Never perform network I/O here.
 * Retrying before the deadline returns the validated result without repeating the mutation.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const once = Effect.fn("Outbox.once")(function*<A extends Schema.Json, E, R>(
  key: typeof receipt.Type,
  schema: Schema.Codec<A>,
  effect: Effect.Effect<A, E, R>
) {
  if (!Schema.is(receipt)(key)) return yield* new OutboxError({ reason: "Invalid" })

  const { run, step, digest, deadline } = key
  const sql = yield* SqlClient.SqlClient

  return yield* sql.withTransaction(Effect.gen(function*() {
    // Serializing before the first lookup also protects a receipt that does not yet exist.
    yield* sql`SELECT pg_advisory_xact_lock(hashtextextended(${run + ":" + step}, 0))`
    if ((yield* Clock.currentTimeMillis) >= deadline) return yield* new OutboxError({ reason: "Denied" })

    const [previous] = yield* sql<{ digest: string; deadline: number; result: unknown }>`
      SELECT digest,deadline::float8 AS deadline,result FROM job_receipts WHERE run_id=${run} AND step=${step}`

    if (previous) {
      if (previous.digest !== digest || previous.deadline !== deadline) {
        return yield* new OutboxError({ reason: "Conflict" })
      }

      return yield* Schema.decodeUnknownEffect(schema)(previous.result)
    }

    const value = yield* effect
    const encoded = yield* Schema.encodeEffect(schema)(value)
    const body = JSON.stringify(encoded)

    if (Buffer.byteLength(body) > 16384) return yield* new OutboxError({ reason: "Invalid" })
    if ((yield* Clock.currentTimeMillis) >= deadline) return yield* new OutboxError({ reason: "Denied" })

    yield* sql`INSERT INTO job_receipts (run_id,step,digest,deadline,result)
      VALUES (${run},${step},${digest},${deadline},${body}::jsonb)`

    return value
  }))
})

/**
 * Delete at most 100 acknowledgments and 100 expired step receipts per call, with a 30-day
 * grace period. Pending and refused submissions always remain available for review.
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const prune = Effect.fn("Outbox.prune")(function*() {
  const sql = yield* SqlClient.SqlClient
  const before = (yield* Clock.currentTimeMillis) - 30 * 86400000
  const acks = yield* sql`DELETE FROM job_outbox WHERE id IN (
    SELECT id FROM job_outbox WHERE acknowledged < ${before}
    ORDER BY acknowledged LIMIT 100 FOR UPDATE SKIP LOCKED
  ) RETURNING id`
  const receipts = yield* sql`DELETE FROM job_receipts WHERE (run_id,step) IN (
    SELECT run_id,step FROM job_receipts WHERE deadline < ${before}
    ORDER BY deadline LIMIT 100 FOR UPDATE SKIP LOCKED
  ) RETURNING run_id`

  return { acknowledgments: acks.length, receipts: receipts.length }
})
