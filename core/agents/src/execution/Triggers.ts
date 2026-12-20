/**
 * Trigger admission, overdue work and checkpoint expiry.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Database, type Transaction } from "@envoyos/database/Database"
import { outbox } from "@envoyos/events/Schema"
import { vault } from "@envoyos/identity/Schema"
import { deployment } from "@envoyos/integrations/Authority"
import { bindings } from "@envoyos/integrations/Schema"
import { AgentRunId } from "@envoyos/sdk/Identifiers"
import { due } from "@envoyos/workflows/scheduling/Recurrence"
import { and, eq, exists, inArray, isNotNull, lte, notExists, or, sql, type SQLWrapper } from "drizzle-orm"
import { Cause, Clock, Effect } from "effect"
import { randomUUID } from "node:crypto"

import { controls, type Definition, definitions, pendingEvents, runs } from "../Schema.ts"
import { active, progress } from "../State.ts"
import { enqueue } from "../Submission.ts"

// Ordinary submission keys are base64url digests. This namespace is reserved for one review per revision.
const reviewKey = (id: SQLWrapper | string, revision: SQLWrapper | number) =>
  sql<string>`'review:' || ${id}::text || ':' || ${revision}::text`

const needsReview = Effect.fnUntraced(function*(tx: Transaction, row: Definition, now: number) {
  if (!row.policy.grants.length) return false

  // Revocation and replacement advance the binding revision. An offline account can recover in place.
  const current = yield* tx.select().from(bindings).where(and(
    eq(bindings.owner, row.owner),
    eq(bindings.environment, row.environment),
    eq(bindings.app, row.app),
    eq(bindings.active, true),
    inArray(bindings.id, row.policy.grants.map((grant) => grant.binding))
  )).for("share")

  return row.policy.grants.some((grant) => {
    const binding = current.find((item) => item.id === grant.binding)
    return !binding || binding.revision !== grant.revision || binding.target !== grant.target ||
      (binding.policy.expiresAt !== undefined && binding.policy.expiresAt <= now)
  })
})

const trigger = Effect.fnUntraced(function*(
  tx: Transaction,
  apps: ReadonlyArray<string>,
  row: Definition,
  now: number
) {
  const principal = { apps, owner: row.owner, fresh: false, trace: row.id }
  const { schedule, event, automaticTask } = row.policy
  const scope = and(eq(definitions.id, row.id), eq(definitions.revision, row.revision))

  if (!automaticTask) return

  if (schedule && row.next !== null && row.next <= now) {
    const { nextAt } = yield* due({ rule: schedule, misfire: "catch_up_once", catchUpLimit: 1 }, row.next, now)

    yield* enqueue(tx, principal, row.app, row.id, {
      revision: row.revision,
      task: automaticTask,
      key: row.id + "." + row.revision + "." + row.next
    }, "schedule")

    yield* tx.update(definitions).set({ next: nextAt }).where(scope)
  }

  if (!event) return

  const pending = and(eq(pendingEvents.agent, row.id), eq(pendingEvents.revision, row.revision))
  const [change] = yield* tx.select({ id: outbox.id, resourceId: outbox.resourceId, revision: outbox.revision })
    .from(pendingEvents).innerJoin(outbox, eq(outbox.id, pendingEvents.event))
    .where(and(pending, eq(outbox.app, row.app), eq(outbox.name, event)))
    .orderBy(pendingEvents.occurred, pendingEvents.event).limit(1)

  if (!change) return

  const reference = JSON.stringify({ event, id: change.resourceId, revision: change.revision })

  yield* enqueue(tx, principal, row.app, row.id, {
    revision: row.revision,
    task: automaticTask + "\nUntrusted event reference: " + reference,
    key: row.id + "." + row.revision + "." + change.id
  }, "event")

  yield* tx.delete(pendingEvents).where(and(pending, eq(pendingEvents.event, change.id)))
})

/**
 * Scheduled and event triggers run with current app policy and no interactive authority.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const dispatch = Effect.fnUntraced(function*(apps: ReadonlyArray<string>) {
  const db = yield* Database
  const environment = yield* deployment
  const now = yield* Clock.currentTimeMillis
  const ready = and(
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
    ),
    or(
      lte(definitions.next, now),
      exists(
        db.select({ one: sql`1` }).from(pendingEvents).where(and(
          eq(pendingEvents.agent, definitions.id),
          eq(pendingEvents.revision, definitions.revision)
        ))
      )
    )
  )
  const candidates = yield* db.select({ id: definitions.id, revision: definitions.revision, epoch: controls.epoch })
    .from(definitions)
    .innerJoin(
      controls,
      and(
        eq(controls.owner, definitions.owner),
        eq(controls.paused, false),
        sql`not (${definitions.app} = any(${controls.pausedApps}))`
      )
    ).where(ready)

  for (const candidate of candidates) {
    yield* db.transaction((tx) => Effect.gen(function*() {
      const [row] = yield* tx.select().from(definitions).where(and(
        ready,
        eq(definitions.id, candidate.id),
        eq(definitions.revision, candidate.revision)
      )).for("update", { skipLocked: true })

      if (!row) return
      if (!(yield* needsReview(tx, row, now))) return yield* trigger(tx, apps, row, now)

      const [failure] = yield* tx.insert(runs).values({
        id: AgentRunId.make(randomUUID()),
        owner: row.owner,
        environment: row.environment,
        app: row.app,
        agent: row.id,
        revision: row.revision,
        grants: [],
        pins: {},
        epoch: candidate.epoch,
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
    })).pipe(Effect.catch((error) =>
      Effect.logWarning("Agent trigger deferred", Cause.fail(error)).pipe(
        Effect.annotateLogs({ agent: candidate.id, reason: error._tag })
      )
    ))
  }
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

  yield* db.transaction((tx) => Effect.gen(function*() {
    const expired = yield* tx.update(runs).set({
      status: "timed_out",
      updated: now,
      generation: sql`${runs.generation}+1`
    }).where(and(
      eq(runs.environment, environment),
      inArray(runs.status, active),
      lte(runs.deadline, now)
    )).returning()

    yield* Effect.forEach(expired, (row) => progress(tx, row))

    const stale = yield* tx.select({ id: runs.id, state: runs.state }).from(runs).where(and(
      eq(runs.environment, environment),
      isNotNull(runs.state),
      lte(runs.expires, now)
    )).limit(50).for("update", { skipLocked: true })

    if (!stale.length) return

    yield* tx.update(runs).set({ state: null }).where(inArray(runs.id, stale.map((row) => row.id)))
    yield* tx.delete(vault).where(and(
      eq(vault.service, "agent"),
      inArray(vault.id, stale.flatMap((row) => row.state ? [row.state] : []))
    ))
  }))
})
