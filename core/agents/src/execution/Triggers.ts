/**
 * Trigger admission, overdue work and checkpoint expiry.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { inLiterals } from "@envoyos/database/Columns"
import { Database, type Transaction } from "@envoyos/database/Database"
import * as Scheduler from "@envoyos/database/Scheduler"
import { outbox } from "@envoyos/events/Schema"
import { vault } from "@envoyos/identity/Schema"
import { deployment } from "@envoyos/integrations/Authority"
import { bindings } from "@envoyos/integrations/Schema"
import { AgentRunId } from "@envoyos/sdk/Identifiers"
import { due } from "@envoyos/workflows/scheduling/Recurrence"
import { and, eq, exists, inArray, isNotNull, isNull, lte, min, notExists, or, sql, type SQLWrapper } from "drizzle-orm"
import { Cause, Clock, Effect } from "effect"
import { randomUUID } from "node:crypto"

import { controls, type Definition, definitions, pendingEvents, runs } from "../Schema.ts"
import { active, progress } from "../State.ts"
import { enqueue } from "../Submission.ts"
import { bindings as bindingGrants } from "../Tools.ts"

// Ordinary submission keys are base64url digests. This namespace is reserved for one review per revision.
const reviewKey = (id: SQLWrapper | string, revision: SQLWrapper | number) =>
  sql<string>`'review:' || ${id}::text || ':' || ${revision}::text`

const needsReview = Effect.fnUntraced(function*(tx: Transaction, row: Definition, now: number) {
  const grants = bindingGrants(row.policy.grants)
  if (!grants.length) return false

  // Revocation and replacement advance the binding revision. An offline account can recover in place.
  const current = yield* tx.select().from(bindings).where(and(
    eq(bindings.owner, row.owner),
    eq(bindings.environment, row.environment),
    eq(bindings.app, row.app),
    eq(bindings.active, true),
    inArray(bindings.id, grants.map((grant) => grant.binding))
  )).for("share")

  return grants.some((grant) => {
    const binding = current.find((item) => item.id === grant.binding)
    return !binding || binding.revision !== grant.revision || binding.target !== grant.target ||
      (binding.policy.expiresAt !== undefined && binding.policy.expiresAt <= now)
  })
})

// One review run per revision parks the definition until the owner saves a new revision.
const park = Effect.fnUntraced(function*(tx: Transaction, row: Definition, epoch: number, now: number) {
  const [failure] = yield* tx.insert(runs).values({
    id: AgentRunId.make(randomUUID()),
    owner: row.owner,
    environment: row.environment,
    app: row.app,
    agent: row.id,
    revision: row.revision,
    grants: [],
    pins: {},
    epoch,
    position: -1,
    key: reviewKey(row.id, row.revision),
    digest: sha256Base64Url(JSON.stringify(["review", row.id, row.revision])),
    status: "failed",
    reason: "Automatic runs paused. Review tool grants and save a new agent revision.",
    budget: 0,
    due: now,
    created: now,
    updated: now,
    deadline: now,
    expires: now
  }).onConflictDoNothing().returning()

  if (failure) yield* progress(tx, failure)
})

const eventReady = (now: number) => or(isNull(pendingEvents.retryAt), lte(pendingEvents.retryAt, now))

// The oldest event of the revision that is not backing off. A failed event therefore never blocks later ones.
const head = Effect.fnUntraced(function*(tx: Transaction, row: Definition, event: string, now: number) {
  const [change] = yield* tx.select({
    id: outbox.id,
    resourceId: outbox.resourceId,
    revision: outbox.revision,
    attempts: pendingEvents.attempts
  })
    .from(pendingEvents).innerJoin(outbox, eq(outbox.id, pendingEvents.event))
    .where(and(
      eq(pendingEvents.agent, row.id),
      eq(pendingEvents.revision, row.revision),
      eventReady(now),
      eq(outbox.app, row.app),
      eq(outbox.name, event)
    ))
    .orderBy(pendingEvents.occurred, pendingEvents.event).limit(1).for("update", { of: pendingEvents })

  return change
})

const pendingEvent = (row: Definition, id: string) =>
  and(eq(pendingEvents.agent, row.id), eq(pendingEvents.revision, row.revision), eq(pendingEvents.event, id))

type Source = "schedule" | "event"

const trigger = Effect.fnUntraced(function*(
  tx: Transaction,
  apps: ReadonlyArray<string>,
  row: Definition,
  now: number,
  source: Source
) {
  const principal = { apps, owner: row.owner, fresh: false, trace: row.id }
  const { schedule, event, automaticTask } = row.policy

  if (!automaticTask) return false

  if (source === "schedule") {
    if (!schedule || row.next === null || row.next > now) return false

    const { nextAt } = yield* due({ rule: schedule, misfire: "catch_up_once", catchUpLimit: 1 }, row.next, now)

    yield* enqueue(tx, principal, row.app, row.id, {
      revision: row.revision,
      task: automaticTask,
      key: row.id + "." + row.revision + "." + row.next
    }, "schedule")

    yield* tx.update(definitions).set({ next: nextAt }).where(
      and(eq(definitions.id, row.id), eq(definitions.revision, row.revision))
    )
    return true
  }

  if (!event) return false

  const change = yield* head(tx, row, event, now)

  if (!change) return false

  const reference = JSON.stringify({ event, id: change.resourceId, revision: change.revision })

  yield* enqueue(tx, principal, row.app, row.id, {
    revision: row.revision,
    task: automaticTask + "\nUntrusted event reference: " + reference,
    key: row.id + "." + row.revision + "." + change.id
  }, "event")

  yield* tx.delete(pendingEvents).where(pendingEvent(row, change.id))

  return true
})

// Reasons that no retry can fix. The agent waits for its owner instead. `Denied` is not one: an offline account denies
// until the owner reconnects it, and then the same revision may run again.
const permanent: ReadonlySet<string> = new Set(["Missing", "Invalid"])

// A failed event waits 30 s, doubling to at most an hour, and the fifth failure parks the agent.
const retryDelay = (attempts: number) => Math.min(3_600_000, 30_000 * 2 ** attempts)

const maxAttempts = 5

// Runs after the failed admission rolled back, in its own short transaction. A permanent failure, or the fifth one of
// an event, parks the agent and drops the event. Otherwise the event backs off, and a schedule skips its occurrence.
const defer = Effect.fnUntraced(function*(
  candidate: { readonly id: Definition["id"]; readonly revision: number; readonly epoch: number },
  source: Source,
  reason: string,
  now: number
) {
  const db = yield* Database

  yield* db.transaction((tx) =>
    Effect.gen(function*() {
      const [row] = yield* tx.select().from(definitions).where(
        and(eq(definitions.id, candidate.id), eq(definitions.revision, candidate.revision))
      ).for("update", { skipLocked: true })

      if (!row) return

      const { schedule, event } = row.policy

      if (source === "schedule") {
        if (permanent.has(reason)) return yield* park(tx, row, candidate.epoch, now)
        if (!schedule || row.next === null || row.next > now) return

        const { nextAt } = yield* due({ rule: schedule, misfire: "catch_up_once", catchUpLimit: 1 }, row.next, now)

        yield* tx.update(definitions).set({ next: nextAt }).where(
          and(eq(definitions.id, row.id), eq(definitions.revision, row.revision))
        )
        return
      }

      const change = event ? yield* head(tx, row, event, now) : undefined

      if (!change) return

      if (permanent.has(reason) || change.attempts + 1 >= maxAttempts) {
        yield* park(tx, row, candidate.epoch, now)
        yield* tx.delete(pendingEvents).where(pendingEvent(row, change.id))
        return
      }

      yield* tx.update(pendingEvents).set({ attempts: change.attempts + 1, retryAt: now + retryDelay(change.attempts) })
        .where(pendingEvent(row, change.id))
    })
  )
})

/**
 * Scheduled and event triggers run with current app policy and no interactive authority. Each candidate admits its
 * schedule and its oldest ready event in separate transactions. A failed event backs off from 30 seconds to an hour while
 * later events go first, and a permanent failure (`Missing`, `Invalid`) or the fifth one parks the agent
 * with a failed review run. A failed schedule skips its occurrence.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const dispatch = Effect.fnUntraced(function*(apps: ReadonlyArray<string>) {
  const db = yield* Database
  const environment = yield* deployment
  const now = yield* Clock.currentTimeMillis
  // A definition that already has a failed review run waits for a new revision.
  const enabled = and(
    eq(definitions.environment, environment),
    eq(definitions.active, true),
    inArray(definitions.app, apps),
    notExists(
      db.select({ one: sql`1` }).from(runs).where(and(
        eq(runs.owner, definitions.owner),
        eq(runs.environment, definitions.environment),
        eq(runs.app, definitions.app),
        eq(runs.key, reviewKey(definitions.id, definitions.revision))
      ))
    )
  )
  const ready = and(
    enabled,
    or(
      lte(definitions.next, now),
      exists(
        db.select({ one: sql`1` }).from(pendingEvents).where(and(
          eq(pendingEvents.agent, definitions.id),
          eq(pendingEvents.revision, definitions.revision),
          eventReady(now)
        ))
      )
    )
  )
  const owners = and(
    eq(controls.owner, definitions.owner),
    eq(controls.paused, false),
    sql`not (${definitions.app} = any(${controls.pausedApps}))`
  )
  const candidates = yield* db.select({ id: definitions.id, revision: definitions.revision, epoch: controls.epoch })
    .from(definitions)
    .innerJoin(controls, owners).where(ready)

  const admit = (candidate: typeof candidates[number], source: Source) =>
    db.transaction((tx) =>
      Effect.gen(function*() {
        const [row] = yield* tx.select().from(definitions).where(and(
          ready,
          eq(definitions.id, candidate.id),
          eq(definitions.revision, candidate.revision)
        )).for("update", { skipLocked: true })

        if (!row) return false
        if (!(yield* needsReview(tx, row, now))) return yield* trigger(tx, apps, row, now, source)

        yield* park(tx, row, candidate.epoch, now)
        return true
      })
    ).pipe(Effect.catch((error) => {
      const reason = error._tag === "IntegrationError" ? error.reason : error._tag

      return Effect.logWarning("Agent trigger deferred", Cause.fail(error)).pipe(
        Effect.annotateLogs({ agent: candidate.id, reason }),
        Effect.andThen(defer(candidate, source, reason, now)),
        Effect.as(false)
      )
    }))

  let triggered = 0

  for (const candidate of candidates) {
    const scheduled = yield* admit(candidate, "schedule")
    const evented = yield* admit(candidate, "event")

    if (scheduled || evented) triggered++
  }
  if (triggered > 0) return Scheduler.Outcome.Worked()

  // An event ready now but not admitted keeps its definition due, so the scheduler rechecks it shortly.
  const [upcoming] = yield* db.select({
    next: min(definitions.next),
    retry: sql<number | null>`min((
      select min(coalesce(${pendingEvents.retryAt}, ${now})) from ${pendingEvents}
      where ${pendingEvents.agent} = ${definitions.id} and ${pendingEvents.revision} = ${definitions.revision}
    ))`.mapWith(Number)
  })
    .from(definitions)
    .innerJoin(controls, owners)
    .where(enabled)

  return Scheduler.idleUntil(upcoming.next, upcoming.retry)
})

/**
 * Release ciphertext when retention ends, independent of the worker lease.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const expire = Effect.gen(function*() {
  const db = yield* Database
  const environment = yield* deployment
  const now = yield* Clock.currentTimeMillis

  const full = yield* db.transaction((tx) => Effect.gen(function*() {
    const expired = yield* tx.update(runs).set({
      status: "timed_out",
      updated: now,
      generation: sql`${runs.generation}+1`
    }).where(and(
      eq(runs.environment, environment),
      inLiterals(runs.status, active),
      lte(runs.deadline, now)
    )).returning()

    yield* Effect.forEach(expired, (row) => progress(tx, row))

    const stale = yield* tx.select({ id: runs.id, state: runs.state }).from(runs).where(and(
      eq(runs.environment, environment),
      isNotNull(runs.state),
      lte(runs.expires, now)
    )).limit(50).for("update", { skipLocked: true })

    if (!stale.length) return false

    yield* tx.update(runs).set({ state: null }).where(inArray(runs.id, stale.map((row) => row.id)))
    yield* tx.delete(vault).where(and(
      eq(vault.service, "agent"),
      inArray(vault.id, stale.flatMap((row) => row.state ? [row.state] : []))
    ))

    return stale.length === 50
  }))
  if (full) return Scheduler.Outcome.Worked()

  // Two queries, so each reads its own index: active runs through agent_queue, sealed state through agent_runs_sealed.
  const [running] = yield* db.select({ deadline: min(runs.deadline) }).from(runs)
    .where(and(eq(runs.environment, environment), inLiterals(runs.status, active)))
  const [sealed] = yield* db.select({ expires: min(runs.expires) }).from(runs)
    .where(and(eq(runs.environment, environment), isNotNull(runs.state)))

  return Scheduler.idleUntil(running.deadline, sealed.expires)
})
