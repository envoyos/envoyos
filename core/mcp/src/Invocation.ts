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

const refusals: ReadonlySet<string> = new Set(["Denied", "Missing", "Invalid", "IdentityChanged", "UnsupportedScope"])

const refusedTags: ReadonlySet<string> = new Set([
  "Unauthorized",
  "Forbidden",
  "FreshSignInRequired",
  "Missing",
  "Invalid",
  "SchemaError"
])

// Grant and input refusals are denials. Provider, limit and infrastructure errors are failures.
const refused = (error: unknown) => {
  if (typeof error !== "object" || error === null || !("_tag" in error)) return false
  if (refusedTags.has(String(error._tag))) return true

  return error._tag === "IntegrationError" && "reason" in error && refusals.has(String(error.reason))
}

/**
 * Record only registered names and binding IDs. Keep arguments and results out of the audit.
 *
 * The operation calls `settle` once a receipt or job outcome exists, so a later failure, such as a revocation
 * before the result is released, cannot relabel a committed side effect. Without a settled outcome, a grant or
 * input refusal records `denied` and any other failure records `failed`.
 *
 * @category operations
 * @stability unstable
 * @since 0.0.1
 */
export function auditInvocation<A, E, R>(
  db: Database["Service"],
  client: Current["Service"],
  entry: Pick<typeof invocations.$inferInsert, "operation" | "binding">,
  operation: (settle: (state: string) => void) => Effect.Effect<A, E, R>,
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

    let settled: string | undefined

    const complete = (state: string) =>
      db.update(invocations).set({ state }).where(eq(invocations.id, audit.id)).pipe(Effect.mapError(unavailable))

    const result = yield* restore(operation((state) => {
      settled = state
    })).pipe(
      Effect.onInterrupt(() =>
        complete(settled ?? "cancelled").pipe(
          Effect.catchCause((cause) => Effect.logWarning("Could not record the cancelled invocation", cause))
        )
      ),
      Effect.tapError((error) => complete(settled ?? (refused(error) ? "denied" : "failed")))
    )

    yield* complete(outcome(result))

    return result
  }))
}
