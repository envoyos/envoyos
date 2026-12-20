/**
 * Fence application leases before the restored engine can resume any buffered execution.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { controls, definitions, runs as agentRuns } from "@envoyos/agents/Schema"
import { active } from "@envoyos/agents/State"
import { requests } from "@envoyos/ai/Schema"
import type { Transaction } from "@envoyos/database/Database"
import { deliveries as events, executions as automations, rules, subscribers } from "@envoyos/events/Schema"
import { executions, syncs } from "@envoyos/integrations/Schema"
import { deliveries as webhooks } from "@envoyos/integrations/webhooks/Schema"
import { deliveries as notifications } from "@envoyos/notifications/Schema"
import { recoveryHold } from "@envoyos/workflows/Approvals"
import { schedules } from "@envoyos/workflows/scheduling/Schema"
import { approvals, attempts, reports, runs, terminal } from "@envoyos/workflows/Schema"
import { transition } from "@envoyos/workflows/Transitions"
import { and, eq, inArray, isNotNull, isNull, ne, notInArray, sql } from "drizzle-orm"
import { Effect } from "effect"

/**
 * Freeze unfinished work, including queued calls that may have reached a provider after the backup.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const holdDeliveries = Effect.fnUntraced(function*(tx: Transaction, now: number) {
  yield* tx.update(schedules).set({ paused: true })
  yield* tx.update(rules).set({ paused: true })
  yield* tx.update(automations).set({
    state: "unknown",
    generation: sql`${automations.generation}+1`,
    values: {},
    approvedUntil: null
  })
    .where(inArray(automations.state, ["queued", "waiting", "running", "approval", "failed"]))
  yield* tx.update(approvals).set({ decision: "reject", decided: now }).where(isNull(approvals.decision))
  yield* tx.update(reports).set({ published: null, compensated: now }).where(isNotNull(reports.published))

  yield* tx.update(attempts).set({ finished: now, lease: null, outcome: "reconciling" }).where(
    isNull(attempts.finished)
  )

  while (true) {
    const pending = yield* tx.select().from(runs).where(and(
      notInArray(runs.status, terminal),
      sql`${runs.failure} is distinct from ${recoveryHold}`
    )).orderBy(runs.id).limit(100).for("update")

    if (!pending.length) break

    for (const run of pending) {
      yield* transition(tx, run, "recovery", "verify external outcome", {
        status: "reconciling",
        failure: recoveryHold,
        generation: run.generation + 1,
        dispatched: null
      })
    }
  }

  yield* tx.update(controls).set({ paused: true, epoch: sql`${controls.epoch} + 1` }).where(eq(controls.paused, false))
  yield* tx.update(definitions).set({ active: false, next: null }).where(eq(definitions.active, true))
  yield* tx.update(agentRuns).set({
    status: "cancelled",
    generation: sql`${agentRuns.generation} + 1`,
    reason: recoveryHold,
    updated: now
  }).where(inArray(agentRuns.status, [...active]))

  yield* tx.update(requests).set({ state: "unresolved", finished: now, reason: recoveryHold })
    .where(and(eq(requests.state, "running"), isNull(requests.cost)))

  yield* tx.update(syncs).set({ state: "paused", generation: sql`${syncs.generation} + 1` }).where(
    ne(syncs.state, "paused")
  )
  yield* tx.update(executions).set({ state: "unknown", updated: now, reason: recoveryHold })
    .where(inArray(executions.state, ["pending", "approved", "running"]))

  yield* tx.update(notifications).set({ state: "unknown", updated: now })
    .where(inArray(notifications.state, ["pending", "sending"]))
  yield* tx.update(webhooks).set({ state: "unknown", generation: sql`${webhooks.generation} + 1` })
    .where(inArray(webhooks.state, ["pending", "retry", "sending"]))

  // These consumers can create external work even if the original outbox event had no delivery yet.
  const external = notInArray(subscribers.id, ["live", "search", "search.rebuild"])

  yield* tx.update(subscribers).set({ mode: "paused" }).where(external)

  const held = tx.select({ id: subscribers.id }).from(subscribers).where(external)

  yield* tx.update(events).set({
    state: "unknown",
    generation: sql`${events.generation} + 1`,
    error: recoveryHold
  }).where(and(inArray(events.subscriber, held), inArray(events.state, ["pending", "retry", "claimed"])))
})
