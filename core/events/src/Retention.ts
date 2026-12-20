/**
 * Retention targets for event history and automation runs. The server's retention runner calls them in batches.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import type { Prune } from "@envoyos/database/Retention"
import { and, eq, inArray, lt, ne, notExists, or, sql } from "drizzle-orm"
import { Effect } from "effect"

import { automationStates, deliveries, executions, openAutomationStates, outbox } from "./Schema.ts"

const terminalAutomationStates = automationStates.filter((state) =>
  !openAutomationStates.some((open) => open === state)
)

/**
 * Deletes events that occurred before `before` once every delivery completed before it and no automation run still
 * points at the event. Deliveries, attempts, receipts and publications go by cascade, so an app's publish key stops
 * deduplicating when its event goes. Automation runs keep their event until `pruneAutomations` removes them, so each
 * follows its own window. A delivery in any other state, including `unknown`, keeps the event.
 *
 * @stability unstable
 * @category retention
 * @since 0.0.1
 */
export const pruneEvents = Effect.fn("Retention.pruneEvents")(function*(before: number, limit: number) {
  const db = yield* Database

  return yield* db.transaction((tx) =>
    Effect.gen(function*() {
      const rows = yield* tx.select({ id: outbox.id }).from(outbox).where(
        and(
          lt(outbox.occurred, before),
          notExists(
            tx.select({ one: sql`1` }).from(deliveries).where(
              and(
                eq(deliveries.event, outbox.id),
                or(ne(deliveries.state, "completed"), sql`${deliveries.due} >= ${before}`)
              )
            )
          ),
          notExists(tx.select({ one: sql`1` }).from(executions).where(eq(executions.event, outbox.id)))
        )
      ).orderBy(outbox.occurred).limit(limit).for("update", { skipLocked: true })

      if (!rows.length) return 0

      const deleted = yield* tx.delete(outbox).where(inArray(outbox.id, rows.map((row) => row.id))).returning({
        id: outbox.id
      })
      return deleted.length
    })
  )
}) satisfies Prune<unknown>

/**
 * Deletes finished automation runs whose last scheduled time is before `before`. A run that is queued, waiting,
 * running, waiting for approval or held as `unknown` for the owner's review stays.
 *
 * @stability unstable
 * @category retention
 * @since 0.0.1
 */
export const pruneAutomations = Effect.fn("Retention.pruneAutomations")(function*(before: number, limit: number) {
  const db = yield* Database

  return yield* db.transaction((tx) =>
    Effect.gen(function*() {
      const rows = yield* tx.select({ id: executions.id }).from(executions).where(
        and(inArray(executions.state, terminalAutomationStates), lt(executions.due, before))
      ).orderBy(executions.due).limit(limit).for("update", { skipLocked: true })

      if (!rows.length) return 0

      const deleted = yield* tx.delete(executions).where(inArray(executions.id, rows.map((row) => row.id)))
        .returning({ id: executions.id })
      return deleted.length
    })
  )
}) satisfies Prune<unknown>
