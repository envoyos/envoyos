/**
 * Owner and application views, cancellation and the emergency stop.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { audit } from "@envoyos/identity/Contract"
import { authority, deployment, fresh, type Principal, reject } from "@envoyos/integrations/Authority"
import type { AgentRunId } from "@envoyos/sdk/Identifiers"
import { cancelRuns } from "@envoyos/workflows/Installed"
import { and, desc, eq, inArray, lt, or, sql } from "drizzle-orm"
import { Clock, Effect } from "effect"

import { controls, definitions, type Run, runs, steps } from "./Schema.ts"
import { active, policy, progress, read } from "./State.ts"

export { submit } from "./Submission.ts"

// The provider runs the cancelled agent runs were waiting on. Each run waits on at most one provided operation.
const calls = (rows: ReadonlyArray<Run>) => rows.flatMap((row) => row.call ? [row.call] : [])

const visible = (principal: Principal, app?: string) =>
  app ? [app].filter((id) => principal.apps.includes(id)) : principal.apps

/**
 * Return enabled agent names without exposing private instructions to apps.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const list = Effect.fn("Agents.list")(function*(principal: Principal, app?: string) {
  const db = yield* Database
  const environment = yield* deployment
  const rows = yield* db.select().from(definitions).where(and(
    eq(definitions.owner, principal.owner),
    eq(definitions.environment, environment),
    eq(definitions.active, true),
    inArray(definitions.app, visible(principal, app))
  )).orderBy(definitions.app, definitions.id)

  const [control] = yield* db.select().from(controls).where(eq(controls.owner, principal.owner))

  return rows.map((row) => ({
    paused: control?.pausedApps.includes(row.app) ?? false,
    globalPaused: control?.paused ?? false,
    id: row.id,
    app: row.app,
    name: row.policy.name,
    revision: row.revision,
    ...app ? {} : { definition: row.policy }
  }))
})

const summary = (row: Run) => ({
  id: row.id,
  app: row.app,
  agent: row.agent,
  revision: row.revision,
  parent: row.parent,
  status: row.status,
  turn: row.turn,
  calls: row.calls,
  cost: row.cost,
  budget: row.budget,
  reason: row.reason,
  receipt: row.receipt,
  call: row.call,
  created: row.created,
  updated: row.updated,
  deadline: row.deadline,
  expires: row.expires
})

const pageSize = 100

/**
 * Up to 100 runs older than `before`, newest first, with the receipt IDs the approval review reads. `next` is the
 * cursor for the following page, or `null` on the last page. A cursor the caller cannot see fails with `Missing`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const history = Effect.fn("Agents.history")(function*(principal: Principal, app?: string, before?: AgentRunId) {
  const db = yield* Database
  const environment = yield* deployment
  const scope = and(
    eq(runs.owner, principal.owner),
    eq(runs.environment, environment),
    inArray(runs.app, visible(principal, app))
  )
  const [cursor] = before
    ? yield* db.select({ id: runs.id, created: runs.created }).from(runs).where(and(scope, eq(runs.id, before)))
    : []

  if (before && !cursor) return yield* reject("Missing")

  const rows = yield* db.select().from(runs).where(and(
    scope,
    cursor
      ? or(lt(runs.created, cursor.created), and(eq(runs.created, cursor.created), lt(runs.id, cursor.id)))
      : undefined
  )).orderBy(desc(runs.created), desc(runs.id)).limit(pageSize + 1)
  const items = rows.slice(0, pageSize).map(summary)

  return { items, next: rows.length > pageSize ? items[items.length - 1]!.id : null }
})

/**
 * A completed answer is disclosed only under the original, still-valid delegation.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const inspect = Effect.fn("Agents.inspect")(function*(principal: Principal, id: AgentRunId, app?: string) {
  const db = yield* Database
  const environment = yield* deployment

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const [row] = yield* tx.select().from(runs).where(and(
      eq(runs.id, id),
      eq(runs.owner, principal.owner),
      eq(runs.environment, environment),
      inArray(runs.app, visible(principal, app))
    )).for("share")

    if (!row) return yield* reject("Missing")

    const history = yield* tx.select().from(steps).where(eq(steps.run, id)).orderBy(steps.generation)
    let answer: string | null = null

    if (row.status === "completed" && !row.parent && row.state && row.expires > (yield* Clock.currentTimeMillis)) {
      yield* policy(tx, principal, row)

      answer = (yield* read(tx, principal, row)).answer ?? null
    }

    return { ...summary(row), steps: history, answer }
  }))
})

/**
 * Cancel a run and its children, with the provider runs their tool calls are waiting on. The lease generation fences
 * late completions.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const cancel = Effect.fn("Agents.cancel")(function*(principal: Principal, id: AgentRunId, app?: string) {
  const db = yield* Database
  const environment = yield* deployment

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const now = yield* Clock.currentTimeMillis
    const asPrincipal = authority(tx, principal, now)
    const changed = yield* tx.update(runs).set({
      status: "cancelled",
      generation: sql`${runs.generation}+1`,
      updated: now
    }).where(and(
      eq(runs.owner, principal.owner),
      eq(runs.environment, environment),
      inArray(runs.app, visible(principal, app)),
      or(eq(runs.id, id), eq(runs.parent, id)),
      inArray(runs.status, active)
    )).returning()

    if (!changed.length) return yield* reject("Conflict")

    yield* cancelRuns(tx, calls(changed), principal.owner)
    yield* asPrincipal(audit("agent.cancel", id))
    yield* Effect.forEach(changed, (row) => progress(tx, row))

    return { cancelled: changed.length }
  }))
})

/**
 * Invalidate the owner's outstanding runs permanently and pause new admissions across environments.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const stop = Effect.fn("Agents.stop")(function*(principal: Principal, paused: boolean, app?: string) {
  yield* fresh(principal)

  const db = yield* Database

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const now = yield* Clock.currentTimeMillis
    const asPrincipal = authority(tx, principal, now)
    const owner = principal.owner

    if (app !== undefined) {
      if (!principal.apps.includes(app)) return yield* reject("Denied")

      yield* tx.insert(controls).values({ owner, pausedApps: paused ? [app] : [] }).onConflictDoUpdate({
        target: controls.owner,
        set: {
          pausedApps: paused
            ? sql`array_append(array_remove(${controls.pausedApps}, ${app}), ${app})`
            : sql`array_remove(${controls.pausedApps}, ${app})`
        }
      })
    } else {
      yield* tx.insert(controls).values({ owner, paused }).onConflictDoUpdate({
        target: controls.owner,
        set: { paused, ...paused ? { epoch: sql`${controls.epoch}+1` } : {} }
      })
    }

    if (paused) {
      const changed = yield* tx.update(runs).set({ status: "cancelled", updated: now })
        .where(
          and(eq(runs.owner, owner), app === undefined ? undefined : eq(runs.app, app), inArray(runs.status, active))
        ).returning()

      yield* cancelRuns(tx, calls(changed), owner)
      yield* Effect.forEach(changed, (row) => progress(tx, row))
    }

    yield* asPrincipal(audit(paused ? "agent.stop" : "agent.resume", app ?? owner))

    return { paused }
  }))
})
