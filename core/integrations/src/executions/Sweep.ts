/**
 * Expiry of stale approvals and reconciliation of receipts an interrupted process left running.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { vault } from "@envoyos/identity/Schema"
import { and, eq, inArray, lt } from "drizzle-orm"
import { Clock, Duration, Effect } from "effect"

import { compileRoute } from "../providers/OpenApi.ts"
import { registered } from "../providers/Operations.ts"
import { approvalWindow } from "../Review.ts"
import { connections, executions } from "../Schema.ts"

/**
 * Never repeat a write after an interrupted process unless the owner reconciles its outcome. A running receipt counts as
 * interrupted after 2 minutes, or 30 seconds past its operation's timeout when that is longer.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const sweep = Effect.gen(function*() {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis

  yield* db.transaction((tx) => Effect.gen(function*() {
    yield* tx.delete(vault).where(and(eq(vault.service, "tool-input"), lt(vault.createdAt, now - 86400000)))
    yield* tx.delete(vault).where(and(eq(vault.service, "program"), lt(vault.createdAt, now - 1800000)))
    const expired = yield* tx.update(executions).set({ state: "expired", updated: now }).where(and(
      inArray(executions.state, ["pending", "approved"]),
      lt(executions.updated, now - approvalWindow)
    )).returning({ id: executions.id })

    if (expired.length) {
      yield* tx.delete(vault).where(
        and(eq(vault.service, "approval"), inArray(vault.purpose, expired.map((row) => row.id)))
      )
    }
  }))

  const rows = yield* db.select({ row: executions, routes: connections.routes, origin: connections.origin })
    .from(executions)
    .innerJoin(connections, eq(connections.id, executions.connection))
    .where(and(eq(executions.state, "running"), lt(executions.updated, now - 120000)))
    .limit(50)

  for (const { row, routes, origin } of rows) {
    const route = routes?.find((item) => item.id === row.operation)
    const operation = registered.get(row.operation) ?? (route && compileRoute(route, origin))
    const interrupted = Math.max(120000, Duration.toMillis(operation?.timeout ?? 0) + 30000)

    // A long provider call is still running until its own timeout has passed.
    if (row.updated > now - interrupted) continue

    const state = operation?.risk === "read" ? "failed" : "unknown"

    yield* db.update(executions).set({ state, reason: "Interrupted", updated: now }).where(and(
      eq(executions.id, row.id),
      eq(executions.state, "running"),
      eq(executions.updated, row.updated)
    ))
  }
})
