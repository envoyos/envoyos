/**
 * Redacted audit records for native and workspace MCP calls.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Database } from "@envoyos/database/Database"
import { eq } from "drizzle-orm"
import { Clock, Effect } from "effect"
import { McpSchema } from "effect/ai"

import type { Current } from "./Access.ts"
import { invocations } from "./Schema.ts"

/**
 * Hide grant and database details from the remote caller.
 *
 * @category errors
 * @stability unstable
 * @since 0.0.1
 */
export function unavailable() {
  return new McpSchema.InvalidParams({ message: "Operation unavailable" })
}

/**
 * Record only registered names and binding IDs. Keep arguments and results out of the audit.
 *
 * @category operations
 * @stability unstable
 * @since 0.0.1
 */
export function auditInvocation<A, E, R>(
  db: Database["Service"],
  client: Current["Service"],
  entry: Pick<typeof invocations.$inferInsert, "operation" | "binding">,
  operation: Effect.Effect<A, E, R>,
  outcome: (value: A) => string
) {
  return Effect.uninterruptibleMask((restore) => Effect.gen(function*() {
    const [audit] = yield* db.insert(invocations).values({
      client: client.id,
      trace: client.principal.trace,
      operation: entry.operation,
      binding: entry.binding,
      started: yield* Clock.currentTimeMillis,
      state: "started"
    }).returning({ id: invocations.id }).pipe(Effect.mapError(unavailable))

    const complete = (state: string) =>
      db.update(invocations).set({ state }).where(eq(invocations.id, audit.id)).pipe(Effect.mapError(unavailable))

    const result = yield* restore(operation).pipe(
      Effect.onInterrupt(() => complete("cancelled").pipe(Effect.orDie)),
      Effect.tapError(() => complete("denied"))
    )

    yield* complete(outcome(result))

    return result
  }))
}
