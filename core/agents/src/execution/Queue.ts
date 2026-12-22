/**
 * Fenced leases, exact deadline checks and fan-out join points.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { inLiterals } from "@envoyos/database/Columns"
import { Database, type Transaction } from "@envoyos/database/Database"
import * as Scheduler from "@envoyos/database/Scheduler"
import * as Strikes from "@envoyos/database/Strikes"
import { Credentials } from "@envoyos/identity/Credentials"
import { authority, deployment, type Principal, reject } from "@envoyos/integrations/Authority"
import { executions } from "@envoyos/integrations/Schema"
import type { AgentRunId } from "@envoyos/sdk/Identifiers"
import { runs as providerRuns } from "@envoyos/workflows/Schema"
import { and, eq, gt, inArray, isNull, lte, min, or, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"
import { Clock, Effect } from "effect"

import { type Run, runs, type stepKinds, steps } from "../Schema.ts"
import { active, type Checkpoint, encode, policy, progress, read } from "../State.ts"

/**
 * How long one claim owns a step, in milliseconds. A worker renews it while the step runs.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const leaseMs = 120_000

// Both tables are named `runs`, so the provider's runs need an alias.
const calls = alias(providerRuns, "calls")

// A run waiting for approval is ready once the owner decided its integration execution or its provider run.
const decided = sql`(${executions.state} not in ('pending', 'running', 'unknown')
  or ${calls.status} <> 'waiting_approval')`

/**
 * The earliest due time of a step `claim` could take, or `undefined` when none is waiting. A step waiting on an
 * unfinished approval has no due time: the execution's or provider run's state change wakes the scheduler.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const nextClaim = Effect.gen(function*() {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis
  const environment = yield* deployment

  const [ready] = yield* db.select({ due: min(runs.due) }).from(runs)
    .leftJoin(executions, eq(executions.id, runs.receipt))
    .leftJoin(calls, eq(calls.id, runs.call))
    .where(and(
      eq(runs.environment, environment),
      gt(runs.deadline, now),
      or(inLiterals(runs.status, ["queued", "running"]), and(inLiterals(runs.status, ["waiting_approval"]), decided))
    ))

  return ready.due ?? undefined
})

/**
 * Claim no more work than the runner can start. Another runner may recover expired leases.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const claim = Effect.fnUntraced(function*(batchSize: number) {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis
  const environment = yield* deployment

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const rows = yield* tx.select({ id: runs.id }).from(runs)
      .leftJoin(executions, eq(executions.id, runs.receipt))
      .leftJoin(calls, eq(calls.id, runs.call))
      .where(and(
        eq(runs.environment, environment),
        lte(runs.due, now),
        gt(runs.deadline, now),
        or(inLiterals(runs.status, ["queued", "running"]), and(inLiterals(runs.status, ["waiting_approval"]), decided))
      )).orderBy(runs.due, runs.id).limit(batchSize).for("update", { of: runs, skipLocked: true })

    if (!rows.length) return []

    return yield* tx.update(runs).set({
      status: "running",
      due: now + leaseMs,
      generation: sql`${runs.generation}+1`,
      updated: now
    }).where(inArray(runs.id, rows.map((row) => row.id))).returning()
  }))
})

const leased = (row: Run) => and(eq(runs.id, row.id), eq(runs.generation, row.generation), eq(runs.status, "running"))

/**
 * Extend the lease of a running step, capped at the run deadline. Returns false when another generation or a
 * cancellation took the run, so the worker must stop.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const renew = Effect.fnUntraced(function*(row: Run) {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis
  const renewed = yield* db.update(runs).set({ due: Math.min(row.deadline, now + leaseMs) })
    .where(leased(row))
    .returning({ id: runs.id })

  return renewed.length > 0
})

/**
 * Recheck cancellation, revocation, time and generation immediately before dispatch.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const load = Effect.fnUntraced(function*(principal: Principal, row: Run) {
  const db = yield* Database

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const now = yield* Clock.currentTimeMillis
    const [current] = yield* tx.select().from(runs).where(and(
      leased(row),
      gt(runs.deadline, now),
      gt(runs.due, now)
    )).for("share")

    if (!current) return yield* reject("Conflict")

    const definition = yield* policy(tx, principal, current)
    const state = yield* read(tx, principal, current)

    return { definition, state }
  }))
})

interface Transition {
  meta: Partial<Pick<Run, "status" | "calls" | "turn" | "cost" | "receipt" | "call" | "reason">>
  state?: Checkpoint
  reference?: string
  operation?: string
  delay?: number
}

/**
 * Commit a step and its replacement checkpoint only if the worker still owns this generation.
 * A `delay` in milliseconds holds the next lease back.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const commit = Effect.fnUntraced(function*(
  principal: Principal,
  row: Run,
  kind: typeof stepKinds[number],
  result: Transition
) {
  const db = yield* Database
  const credentials = yield* Credentials

  yield* db.transaction((tx) => Effect.gen(function*() {
    const now = yield* Clock.currentTimeMillis
    const asPrincipal = authority(tx, principal, now)
    const expired = now >= row.deadline
    const [updated] = yield* tx.update(runs).set({
      ...result.meta,
      ...expired ? { status: "timed_out" as const } : {},
      updated: now,
      due: now + (result.delay ?? 0)
    }).where(leased(row)).returning()

    if (!updated) return

    if (!expired && result.state && row.state) {
      yield* asPrincipal(credentials.replace(row.state, "agent", row.id, yield* encode(result.state)))
    }

    yield* tx.insert(steps).values({
      run: row.id,
      generation: row.generation,
      kind,
      operation: result.operation ?? null,
      reference: result.reference ?? null,
      created: now
    })
    yield* progress(tx, updated)
  }))
})

const collect = Effect.fnUntraced(function*(tx: Transaction, principal: Principal, parent: Run) {
  const definition = yield* policy(tx, principal, parent)
  const children = yield* tx.select().from(runs).where(eq(runs.parent, parent.id)).orderBy(runs.position)
  const now = yield* Clock.currentTimeMillis

  if (children.some((child) => ["failed", "cancelled", "timed_out"].includes(child.status))) {
    return yield* reject("Conflict")
  }

  const pending = children.filter((child) => child.status !== "completed")

  if (pending.length) {
    const staged = pending.filter((child) => child.status === "waiting_children")
    const free = (definition.parallelism ?? 1) - (pending.length - staged.length)

    for (const child of staged.slice(0, Math.max(0, free))) {
      const [ready] = yield* tx.update(runs).set({ status: "queued", updated: now, due: now })
        .where(and(eq(runs.id, child.id), eq(runs.status, "waiting_children"))).returning()

      if (ready) yield* progress(tx, ready)
    }

    yield* tx.update(runs).set({ due: now + 1000 }).where(eq(runs.id, parent.id))

    return
  }

  const credentials = yield* Credentials
  const state = yield* read(tx, principal, parent)
  const observations: Array<string> = []

  for (const child of children) {
    yield* policy(tx, principal, child)

    const result = yield* read(tx, principal, child)

    observations.push(JSON.stringify({ child: child.agent, answer: result.answer }))
  }

  if (!parent.state) return yield* reject("Missing")

  const value = yield* encode({ ...state, observations })

  yield* authority(tx, principal, yield* Clock.currentTimeMillis)(
    credentials.replace(parent.state, "agent", parent.id, value)
  )

  const [queued] = yield* tx.update(runs).set({ status: "queued", due: now, updated: now }).where(
    eq(runs.id, parent.id)
  ).returning()

  yield* progress(tx, queued)
})

// Stops a parent and every unfinished child, so a broken delegation cannot hold the tree until its deadline.
const stop = Effect.fnUntraced(function*(tx: Transaction, id: AgentRunId, reason: string) {
  const now = yield* Clock.currentTimeMillis
  const stopped = yield* tx.update(runs).set({ status: "failed", reason, updated: now }).where(and(
    or(eq(runs.id, id), eq(runs.parent, id)),
    inLiterals(runs.status, active)
  )).returning()

  yield* Effect.forEach(stopped, (item) => progress(tx, item))
})

const joinable = (environment: Run["environment"], now: number) =>
  and(
    eq(runs.environment, environment),
    inLiterals(runs.status, ["waiting_children"]),
    isNull(runs.parent),
    lte(runs.due, now),
    gt(runs.deadline, now)
  )

const joinParent = Effect.fnUntraced(
  function*(apps: ReadonlyArray<string>, environment: Run["environment"], now: number, id: AgentRunId) {
    const db = yield* Database

    yield* db.transaction((tx) =>
      Effect.gen(function*() {
        // Relock and recheck: another pass or a cancellation may have moved the parent since the candidates were read.
        const [row] = yield* tx.select().from(runs).where(and(eq(runs.id, id), joinable(environment, now)))
          .for("update", { skipLocked: true })
        if (!row) return

        const principal = { apps, owner: row.owner, fresh: false, trace: row.id }

        yield* collect(tx, principal, row).pipe(
          Effect.catchTag("IntegrationError", () => stop(tx, row.id, "Delegation"))
        )
      })
    )
  }
)

const joinBatch = Effect.fnUntraced(function*(strikes: Strikes.Strikes, apps: ReadonlyArray<string>) {
  const db = yield* Database
  const environment = yield* deployment
  const now = yield* Clock.currentTimeMillis

  const parents = yield* db.select({ id: runs.id }).from(runs).where(joinable(environment, now))
    .orderBy(runs.due).limit(8)

  yield* Strikes.each(
    strikes,
    "Agents.join failed",
    parents.map(({ id }) => id),
    (id) => joinParent(apps, environment, now, id),
    (id) => db.transaction((tx) => stop(tx, id, "JoinFailed"))
  )
  if (parents.length === 8) return Scheduler.Outcome.Worked()

  const [waiting] = yield* db.select({ due: min(runs.due) }).from(runs).where(and(
    eq(runs.environment, environment),
    inLiterals(runs.status, ["waiting_children"]),
    isNull(runs.parent),
    gt(runs.deadline, now)
  ))

  return Scheduler.idleUntil(waiting.due)
})

/**
 * Aggregates completed children in declaration order. Failed delegations stop the whole tree. Each parent joins in its
 * own transaction, so one parent that fails cannot stop the others, and a parent that fails 3 passes in a row stops
 * its tree with reason `JoinFailed`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const join = (apps: ReadonlyArray<string>) => joinBatch(Strikes.make(3), apps)
