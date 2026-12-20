/**
 * Owner decisions for ambiguous effects. A verified absence is the only route back to a send.
 * @stability unstable
 * @since 0.0.1
 */
import { installations } from "@envoyos/applications/Schema"
import { Database, type Transaction } from "@envoyos/database/Database"
import { owner as owners } from "@envoyos/identity/passkeys/Schema"
import { InstallationId, type RunId } from "@envoyos/sdk/Identifiers"
import { and, asc, eq } from "drizzle-orm"
import { Clock, Effect, Schema } from "effect"

import { conflict, JobError } from "./Jobs.ts"
import { policies, type Run, steps } from "./Schema.ts"
import { locked, transition } from "./Transitions.ts"

const current = Effect.fnUntraced(function*(tx: Transaction, row: Run) {
  if (row.installationRevision === null || row.deadline <= (yield* Clock.currentTimeMillis)) return false
  if (!Schema.is(InstallationId)(row.app)) return false

  const [item] = yield* tx.select().from(installations).where(eq(installations.id, row.app)).for("share")
  const [limits] = yield* tx.select({ state: policies.state }).from(policies).where(eq(policies.app, row.app))
  if (limits?.state === "stopped" || limits?.state === "draining") return false

  const job = item?.release.manifest.jobs?.find((job) => job.name === row.job && job.version === row.version)

  return !!job && !item.restoring && item.status === "active" && !!item.credential && item.healthy &&
    item.revision === row.installationRevision && item.restoreGeneration === row.restoreGeneration &&
    item.grants.includes("jobs.run") && !job.capabilities?.some((name) => !item.grants.includes(name))
})

/**
 * Return owner-visible metadata without inputs, results, keys or provider messages.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const inspectJournal = Effect.fn("Journal.inspect")(function*(owner: string, id: RunId) {
  const db = yield* Database
  return yield* db.transaction((tx) => Effect.gen(function*() {
    const row = yield* locked(tx, id)
    if (row.principal !== owner) return yield* new JobError({ reason: "Missing" })

    const records = yield* tx.select({
      name: steps.name,
      state: steps.state,
      mode: steps.mode,
      attempts: steps.attempts,
      updated: steps.updated,
      due: steps.due
    }).from(steps).where(eq(steps.run, id)).orderBy(asc(steps.updated), steps.name)

    const canCancel = row.status === "reconciling" && row.failure === "EffectUncertain" &&
      records.some((step) => step.state === "uncertain")

    return {
      generation: row.generation,
      status: row.status,
      journaled: row.journaled,
      nextRetry: row.status === "retrying" ? row.due : null,
      steps: records,
      canCancel,
      canResume: canCancel && (yield* current(tx, row))
    }
  }))
})

/**
 * Require a fresh owner at the HTTP boundary. Recheck generation, current actor and grants
 * under lock. The next claim verifies any schedule or tool proof again.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const resolveJournal = Effect.fn("Journal.resolve")(function*(
  owner: string,
  id: RunId,
  generation: number,
  decision: "retry" | "cancel" | "confirm"
) {
  const db = yield* Database
  yield* db.transaction((tx) => Effect.gen(function*() {
    const row = yield* locked(tx, id)
    if (row.principal !== owner) return yield* new JobError({ reason: "Missing" })
    if (row.status !== "reconciling" || row.failure !== "EffectUncertain" || row.generation !== generation) {
      return yield* conflict
    }

    const [actor] = yield* tx.select({ id: owners.id }).from(owners).where(eq(owners.id, owner)).for("share")
    if (!actor) return yield* new JobError({ reason: "Denied" })

    const match = and(eq(steps.run, id), eq(steps.state, "uncertain"))
    const [step] = yield* tx.select().from(steps).where(match)
    if (!step || decision === "confirm" && step.mode !== "external") return yield* conflict

    if (decision !== "cancel" && !(yield* current(tx, row))) return yield* new JobError({ reason: "Denied" })

    const now = yield* Clock.currentTimeMillis
    yield* tx.update(steps).set({
      state: decision === "cancel" ? "cancelled" : decision === "confirm" ? "completed" : "retryable",
      result: null,
      updated: now,
      due: decision === "retry" ? now : null
    }).where(match)
    yield* transition(tx, row, owner, "effect " + decision, {
      status: decision === "cancel" ? "cancelled" : "waiting_capacity",
      generation: generation + 1,
      due: now,
      failure: null
    })
  }))
})
