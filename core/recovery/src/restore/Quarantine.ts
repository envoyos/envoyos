/**
 * Offline recovery mutations require both the restored cluster marker and its installation lock.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { requests } from "@envoyos/ai/Schema"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Database, type Transaction } from "@envoyos/database/Database"
import { audit, type Call } from "@envoyos/identity/Contract"
import { credentials, owner } from "@envoyos/identity/passkeys/Schema"
import { vault } from "@envoyos/identity/Schema"
import { connections, executions } from "@envoyos/integrations/Schema"
import { deliveries as webhooks } from "@envoyos/integrations/webhooks/Schema"
import { deliveries as notifications } from "@envoyos/notifications/Schema"
import type { RunId } from "@envoyos/sdk/Identifiers"
import { uploadParts, uploads } from "@envoyos/storage/uploads/Schema"
import { recoveryHold } from "@envoyos/workflows/Approvals"
import { authorize } from "@envoyos/workflows/Authority"
import { initialStatus } from "@envoyos/workflows/DispatchPolicy"
import { history, runs } from "@envoyos/workflows/Schema"
import { locked, transition } from "@envoyos/workflows/Transitions"
import { and, eq, inArray, isNotNull, isNull, or, sql } from "drizzle-orm"
import { Clock, Effect, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { isolation } from "../Schema.ts"
import { revokeRestoredAccess } from "./Authority.ts"
import { holdDeliveries } from "./Delivery.ts"

/**
 * Refuse an inconsistent recovery operation without disclosing provider evidence.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class QuarantineError extends Schema.TaggedError<QuarantineError>()("QuarantineError", {
  reason: Schema.Literals(["NotIsolated", "WrongPhase", "InvalidEvidence", "Conflict"])
}) {}

const isolated = Effect.fnUntraced(function*(tx: Transaction) {
  const { rows: [host] } = yield* tx.execute<{ enabled: boolean }>(sql`
    select current_setting('workspace.isolated_restore', true) = 'on' as enabled
  `)

  if (!host?.enabled) return yield* new QuarantineError({ reason: "NotIsolated" })

  const [entry] = yield* tx.select().from(isolation).where(eq(isolation.id, "installation")).for("update")

  if (!entry || entry.phase === "released") return yield* new QuarantineError({ reason: "WrongPhase" })

  const call: Call = {
    tx,
    actor: undefined,
    now: yield* Clock.currentTimeMillis,
    origin: "recovery",
    traceId: randomUUID(),
    apps: []
  }

  return { entry, call }
})

/**
 * Invalidate all authority and fence external work once per sealed recovery point.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const quarantine = Effect.fn("Recovery.quarantine")(function*() {
  const db = yield* Database

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const { entry, call } = yield* isolated(tx)

    if (entry.phase === "quarantined") return entry
    if (entry.phase !== "sealed") return yield* new QuarantineError({ reason: "WrongPhase" })

    yield* revokeRestoredAccess(call)
    yield* holdDeliveries(tx, call.now)

    // The replacement buckets contain published objects only. Preserve reservations so clients can resend the parts.
    const pending = eq(uploads.state, "pending")
    yield* tx.delete(uploadParts).where(
      inArray(uploadParts.uploadId, tx.select({ id: uploads.id }).from(uploads).where(pending))
    )
    yield* tx.update(uploads).set({ providerId: null, candidateKey: null }).where(pending)

    yield* audit(call, "recovery.quarantine", entry.point)

    const [updated] = yield* tx.update(isolation).set({ phase: "quarantined", changed: call.now })
      .where(eq(isolation.id, entry.id)).returning()

    return updated
  }))
})

/**
 * Bounded operator review with hashed submission keys and no provider secrets or message bodies.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const inspect = Effect.fn("Recovery.inspect")(function*() {
  const db = yield* Database
  const [enrolled] = yield* db.select({ id: owner.id }).from(owner)
    .leftJoin(credentials, eq(credentials.subject, owner.id)).where(and(
      isNull(owner.bootstrap),
      or(isNotNull(credentials.id), and(isNotNull(owner.username), isNotNull(owner.passwordHash)))
    )).limit(1)
  const held = and(eq(runs.status, "reconciling"), eq(runs.failure, recoveryHold))
  const pending = eq(connections.state, "quarantined")

  return {
    ownerEnrolled: !!enrolled,
    counts: {
      workflows: yield* db.$count(runs, held),
      accounts: yield* db.$count(connections, pending),
      notifications: yield* db.$count(notifications, eq(notifications.state, "unknown")),
      webhooks: yield* db.$count(webhooks, eq(webhooks.state, "unknown")),
      operations: yield* db.$count(executions, eq(executions.state, "unknown")),
      unsettled: yield* db.$count(requests, isNull(requests.cost))
    },
    runs: yield* db.select({ id: runs.id, app: runs.app, job: runs.job, key: runs.key })
      .from(runs).where(held).orderBy(runs.id).limit(100),
    accounts: yield* db.select({ id: connections.id, provider: connections.provider, label: connections.label })
      .from(connections).where(pending).orderBy(connections.id).limit(100)
  }
})

/**
 * Restore one owner-reviewed credential while keeping every previous binding and grant disabled.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const reviewConnection = Effect.fn("Recovery.reviewConnection")(function*(id: string) {
  const db = yield* Database

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const { call, entry } = yield* isolated(tx)

    if (entry.phase !== "restored") return yield* new QuarantineError({ reason: "WrongPhase" })

    const [account] = yield* tx.select().from(connections).innerJoin(owner, eq(owner.id, connections.owner))
      .where(eq(connections.id, id)).for("update")

    if (!account) return yield* new QuarantineError({ reason: "Conflict" })

    const row = account.connections

    if (row.state === "active") return { id, state: row.state }
    if (row.state !== "quarantined") return yield* new QuarantineError({ reason: "Conflict" })

    const [credential] = yield* tx.update(vault).set({ suspended: false }).where(and(
      eq(vault.id, row.credential),
      eq(vault.owner, row.owner),
      eq(vault.service, "integrations"),
      eq(vault.purpose, id),
      eq(vault.suspended, true)
    )).returning({ id: vault.id })

    if (!credential) return yield* new QuarantineError({ reason: "Conflict" })

    yield* tx.update(connections).set({ state: "active" }).where(eq(connections.id, id))
    yield* audit(call, "recovery.connection", id)

    return { id, state: "active" }
  }))
})

/**
 * Match provider evidence to the exact submission. Only confirmed absence allows a new generation.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const reconcile = Effect.fn("Recovery.reconcile")(
  function*(runId: RunId, key: string, outcome: "accepted" | "absent", evidence: string) {
    if (!evidence.trim() || evidence.length > 1024 || !["accepted", "absent"].includes(outcome)) {
      return yield* new QuarantineError({ reason: "InvalidEvidence" })
    }

    const db = yield* Database

    return yield* db.transaction((tx) => Effect.gen(function*() {
      const { call, entry } = yield* isolated(tx)

      if (entry.phase !== "restored") return yield* new QuarantineError({ reason: "WrongPhase" })

      const run = yield* locked(tx, runId)

      if (run.key !== key) return yield* new QuarantineError({ reason: "Conflict" })

      const detail = "recovery " + outcome + " " + sha256Base64Url(JSON.stringify([entry.point, key, evidence.trim()]))

      if (run.status !== "reconciling" || run.failure !== recoveryHold) {
        const [decision] = yield* tx.select({ detail: history.detail }).from(history)
          .where(and(eq(history.run, runId), eq(history.sequence, run.sequence), eq(history.actor, "recovery")))

        if (decision?.detail !== detail) return yield* new QuarantineError({ reason: "Conflict" })

        return { id: run.id, status: run.status, generation: run.generation }
      }

      if (outcome === "absent") {
        if (call.now >= run.deadline || run.job === "report.generate" && run.checkpoint) {
          return yield* new QuarantineError({ reason: "Conflict" })
        }

        yield* authorize(tx, run)
      }

      const updated = yield* transition(
        tx,
        run,
        "recovery",
        detail,
        outcome === "accepted"
          ? { status: "completed", progress: 100, failure: null, output: { confirmed: true } }
          : {
            status: initialStatus(run.job),
            due: call.now,
            dispatched: null,
            failure: null,
            generation: run.generation + 1
          }
      )

      yield* audit(call, "recovery." + outcome, runId)

      return { id: updated.id, status: updated.status, generation: updated.generation }
    }))
  }
)
