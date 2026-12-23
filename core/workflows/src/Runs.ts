/**
 * Durable submissions and operator controls.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { inLiterals } from "@envoyos/database/Columns"
import { Database, type Transaction } from "@envoyos/database/Database"
import { submissionTrace } from "@envoyos/database/TraceContext"
import type { Principal } from "@envoyos/protocol/Identity"
import type { JobStatus } from "@envoyos/protocol/Workflows"
import type { RunId } from "@envoyos/sdk/Identifiers"
import { and, asc, count, desc, eq, lt, or, sql } from "drizzle-orm"
import { Clock, Effect, Schema } from "effect"

import { authorize, bindingRevision, guestGrant } from "./Authority.ts"
import { initialStatus } from "./DispatchPolicy.ts"
import { cancelCalls, EventProof, submitIn, workload } from "./Installed.ts"
import { conflict, definition, imageInput, invalid, JobError, reportInput, validate } from "./Jobs.ts"
import { eventSubscription } from "./leases/Proofs.ts"
import { attempts as attemptRows, history, nonTerminal, runs, terminal } from "./Schema.ts"
import { locked, transition } from "./Transitions.ts"

/**
 * An app and principal scoped command with a caller-supplied replay key.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Submission {
  readonly app: string
  readonly job: string
  readonly input: unknown
  readonly owner: Principal
  readonly key: string
  readonly guest?: boolean
  readonly priority?: number
}

const report = Schema.is(reportInput)
const image = Schema.is(imageInput)

const accept = Effect.fnUntraced(function*(tx: Transaction, request: Submission, namespace: string, parent?: RunId) {
  const { app, job, owner: principal } = request
  const item = definition(job)
  if (!item || !/^[A-Za-z0-9._:-]{1,160}$/.test(request.key)) return yield* invalid
  const input = yield* validate(app, job, request.input)
  const priority = request.priority ?? item.priority
  if (!Number.isInteger(priority) || priority < 0 || priority > 4) return yield* invalid
  if (request.guest && (job !== "demo.echo" || priority > 2)) return yield* new JobError({ reason: "Denied" })
  const key = sha256Base64Url(namespace + request.key)
  const hash = sha256Base64Url(JSON.stringify([input, priority, parent]))
  const grant = request.guest ? yield* guestGrant(tx, app, principal) : null
  const selected = report(input) ? input.bindingId ?? null : null
  const access = selected ? yield* bindingRevision(tx, app, principal, selected) : null
  const target = report(input) ? input.resourceId : image(input) ? input.objectId : null
  const scope = {
    app,
    job,
    principal,
    grant,
    binding: access?.source === "binding" ? selected : null,
    credential: access?.source === "credential" ? selected : null,
    target,
    environment: grant ? "demo" as const : "private" as const,
    bindingRevision: access?.revision ?? null
  }
  yield* authorize(tx, scope)

  // Serialize admission per app so simultaneous submissions cannot exceed the budget.
  yield* tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${"jobs:" + app},0))`)
  const [existing] = yield* tx.select().from(runs).where(
    and(eq(runs.app, app), eq(runs.principal, principal), eq(runs.job, job), eq(runs.key, key))
  )
  if (existing) {
    if (existing.digest !== hash || existing.grant !== grant) return yield* conflict
    return existing
  }
  const [active] = yield* tx.select({ total: count() }).from(runs).where(
    and(eq(runs.app, app), inLiterals(runs.status, nonTerminal), grant ? eq(runs.principal, principal) : undefined)
  )
  if (active.total >= (grant ? 10 : 1000)) return yield* new JobError({ reason: "Busy" })

  const now = yield* Clock.currentTimeMillis
  const [row] = yield* tx.insert(runs).values({
    originatingSpan: yield* submissionTrace,
    ...scope,
    key,
    digest: hash,
    input,
    priority,
    version: item.version,
    parent: parent ?? null,
    status: initialStatus(job),
    created: now,
    updated: now,
    due: now,
    deadline: now + item.timeout
  }).returning()
  yield* tx.insert(history).values({
    run: row.id,
    sequence: 0,
    at: now,
    state: row.status,
    actor: principal,
    detail: "accepted",
    progress: 0
  })
  return row
})

/**
 * Commits a validated run and returns the original row for an identical replay.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const submit = Effect.fn("Runs.submit")(function*(request: Submission) {
  const db = yield* Database
  return yield* db.transaction((tx) => accept(tx, request, "direct:"))
})

/**
 * Records a run in the transaction that advances its schedule.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const submitScheduled = Effect.fnUntraced(function*(tx: Transaction, request: Submission) {
  return (yield* accept(tx, request, "scheduled:")).id
})

/**
 * Returns the latest 100 runs in the requested scope.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const list = Effect.fnUntraced(function*(app?: string, principal?: Principal) {
  const db = yield* Database
  return yield* db.select().from(runs).where(
    and(app ? eq(runs.app, app) : undefined, principal ? eq(runs.principal, principal) : undefined)
  ).orderBy(desc(runs.created), runs.id).limit(100)
})

const pageSize = 100

/**
 * Returns up to 100 runs older than `before`, newest first, optionally for one app, and with `status: "unfinished"`
 * only those that have not reached a terminal state. `next` is the cursor for the following page, or `null` on the
 * last page. An unknown cursor fails with `Missing`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const page = Effect.fnUntraced(function*(
  query: {
    readonly before?: RunId | undefined
    readonly app?: string | undefined
    readonly status?: "unfinished" | undefined
  } = {}
) {
  const db = yield* Database
  const [cursor] = query.before
    ? yield* db.select({ id: runs.id, created: runs.created }).from(runs).where(eq(runs.id, query.before))
    : []

  if (query.before && !cursor) return yield* new JobError({ reason: "Missing" })

  const rows = yield* db.select().from(runs).where(and(
    query.app ? eq(runs.app, query.app) : undefined,
    query.status === "unfinished" ? inLiterals(runs.status, nonTerminal) : undefined,
    cursor
      ? or(lt(runs.created, cursor.created), and(eq(runs.created, cursor.created), lt(runs.id, cursor.id)))
      : undefined
  )).orderBy(desc(runs.created), desc(runs.id)).limit(pageSize + 1)
  const items = rows.slice(0, pageSize)

  return { items, next: rows.length > pageSize ? items[items.length - 1]!.id : null }
})

/**
 * Reads one run without loading its attempts or history.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const get = Effect.fnUntraced(function*(id: RunId, app?: string, principal?: Principal) {
  const db = yield* Database
  const [row] = yield* db.select().from(runs).where(
    and(eq(runs.id, id), app ? eq(runs.app, app) : undefined, principal ? eq(runs.principal, principal) : undefined)
  )
  if (!row) return yield* new JobError({ reason: "Missing" })
  return row
})

/**
 * Returns execution attempts in generation order.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const attempts = Effect.fnUntraced(function*(id: RunId) {
  const db = yield* Database
  return yield* db.select().from(attemptRows).where(eq(attemptRows.run, id)).orderBy(asc(attemptRows.generation))
})

/**
 * Returns retained progress in commit order.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const progress = Effect.fnUntraced(function*(id: RunId) {
  const db = yield* Database
  return yield* db.select().from(history).where(eq(history.run, id)).orderBy(asc(history.sequence))
})

/**
 * Loads a run with its attempts and retained progress for operator inspection.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const inspect = Effect.fnUntraced(function*(id: RunId) {
  return { run: yield* get(id), attempts: yield* attempts(id), progress: yield* progress(id) }
})

/**
 * Stops waiting work immediately or requests confirmation from the active worker, and cancels the runs it started.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const cancel = Effect.fn("Runs.cancel")(function*(id: RunId, actor: string) {
  const db = yield* Database
  return yield* db.transaction((tx) => Effect.gen(function*() {
    const run = yield* locked(tx, id)
    if (terminal.includes(run.status) || run.status === "cancelling") return run
    if (run.status === "reconciling") return yield* conflict

    const row = yield* transition(tx, run, actor, "cancel requested", {
      status: run.status === "running" ? "cancelling" : "cancelled"
    })
    yield* cancelCalls(tx, [row.id], actor)

    return row
  }))
})

/**
 * Creates a linked run after a terminal failure and rechecks the original authority.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const retry = Effect.fn("Runs.retry")(function*(id: RunId, key: string) {
  const db = yield* Database
  return yield* db.transaction((tx) => Effect.gen(function*() {
    const run = yield* locked(tx, id)
    if (run.journaled || !["failed", "cancelled", "timed_out"].includes(run.status)) return yield* conflict
    if (run.installationRevision !== null) {
      const { revision, restoreGeneration } = yield* workload(tx, run.app, run.job)
      if (revision !== run.installationRevision || restoreGeneration !== run.restoreGeneration) return yield* conflict

      // A failed event delivery runs again under the subscription as it stands now. Other proofs cannot be renewed.
      const delivery = Schema.is(EventProof)(run.checkpoint) ? run.checkpoint : undefined
      const subscription = delivery && (yield* eventSubscription(tx, run, delivery))
      if (run.checkpoint !== null && !subscription) return yield* new JobError({ reason: "Denied" })

      return yield* submitIn(
        tx,
        run.app,
        run.principal,
        {
          job: run.job,
          version: run.version,
          key: "rerun:" + sha256Base64Url(id + ":" + key),
          input: yield* Schema.decodeUnknownEffect(Schema.Json)(run.input)
        },
        id,
        delivery && subscription && EventProof.make({ ...delivery, linkRevision: subscription.revision })
      )
    }

    yield* authorize(tx, run)
    return yield* accept(
      tx,
      {
        app: run.app,
        job: run.job,
        owner: run.principal,
        input: run.input,
        key,
        guest: !!run.grant,
        priority: run.priority
      },
      "retry:" + id + ":",
      id
    )
  }))
})

// A reconciling run waits for the owner or its deadline, not for a worker, so it never keeps an installation awake.
const executing: Array<typeof JobStatus.Type> = ["running", "dispatching"]
const waiting: Array<typeof JobStatus.Type> = ["queued", "retrying", "waiting_capacity"]

/**
 * Pending work per installation in one grouped scan of the `runs_active` index. `busy` means a run is executing.
 * `wakeAt` is the earliest `due` time, in Unix milliseconds, of a run waiting for a worker. The host keeps an
 * installation awake while it is busy and wakes a sleeping one before `wakeAt`. Installations with neither are absent.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const pendingWork = Effect.fnUntraced(function*(tx: Transaction) {
  const rows = yield* tx.select({
    app: runs.app,
    busy: sql<boolean>`bool_or(${inLiterals(runs.status, executing)})`,
    wakeAt: sql<number | null>`min(${runs.due}) filter (where ${inLiterals(runs.status, waiting)})`.mapWith(Number)
  }).from(runs).where(inLiterals(runs.status, [...executing, ...waiting])).groupBy(runs.app)

  return new Map(rows.map(({ app, busy, wakeAt }) => [app, { busy, wakeAt }]))
})
