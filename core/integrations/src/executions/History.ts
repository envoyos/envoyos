/**
 * Bounded execution history for the owner.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { type OwnerId, ReceiptId } from "@envoyos/sdk/Identifiers"
import { and, desc, eq } from "drizzle-orm"
import { Effect, Schema } from "effect"

import { executions } from "../Schema.ts"

/**
 * Returns bounded metadata without serialized arguments, results or remote response bodies.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const history = Effect.fn("Integrations.history")(function*(owner: OwnerId, id?: string) {
  if (id !== undefined && !Schema.is(ReceiptId)(id)) return []
  const db = yield* Database

  return yield* db.select().from(executions).where(
    and(eq(executions.owner, owner), id ? eq(executions.id, id) : undefined)
  )
    .orderBy(desc(executions.started), desc(executions.id)).limit(100)
})
