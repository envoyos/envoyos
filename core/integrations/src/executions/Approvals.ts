/**
 * Owner decisions on pending or unknown receipts, and the resumption of an approved request.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { audit } from "@envoyos/identity/Contract"
import { vault } from "@envoyos/identity/Schema"
import type { Decision } from "@envoyos/protocol/Integrations"
import { type BindingId, ReceiptId } from "@envoyos/sdk/Identifiers"
import { and, eq } from "drizzle-orm"
import { Clock, Effect, Schema } from "effect"

import { authority, fresh, type Principal, reject } from "../Authority.ts"
import { resolve } from "../Bindings.ts"
import { approvalWindow, stored } from "../Review.ts"
import { executions } from "../Schema.ts"
import { invoke } from "./Invoke.ts"

/**
 * Fresh owner decisions apply to the exact pending digest. An absent remote effect still needs a pinned retry.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const decide = Effect.fn("Integrations.decide")(
  function*(principal: Principal, id: string, request: typeof Decision.Type) {
    if (!Schema.is(ReceiptId)(id)) return yield* reject("Denied")
    yield* fresh(principal)

    const db = yield* Database

    return yield* db.transaction((tx) => Effect.gen(function*() {
      const now = yield* Clock.currentTimeMillis
      const asPrincipal = authority(tx, principal, now)
      const [row] = yield* tx.select().from(executions).where(
        and(eq(executions.id, id), eq(executions.owner, principal.owner))
      ).for("update")

      if (!row || row.digest !== request.digest) return yield* reject("Denied")

      const { action } = request
      const reconcile = action === "confirmed" || action === "absent"

      if (row.state !== (reconcile ? "unknown" : "pending")) return yield* reject("Conflict")
      if (!reconcile && row.started + approvalWindow <= now) return yield* reject("Conflict")

      if (action === "approve" || action === "absent") {
        yield* resolve(tx, principal, row.app, row.binding, row.revision, row.operation)
      }

      const state = action === "confirmed" ? "completed" : action === "reject" ? "rejected" : "approved"
      const [updated] = yield* tx.update(executions).set({ state, approvedBy: principal.owner, updated: now })
        .where(eq(executions.id, id)).returning()

      // An approved or absent write resumes from its sealed request.
      if (action === "confirmed" || action === "reject") {
        yield* tx.delete(vault).where(
          and(eq(vault.owner, principal.owner), eq(vault.service, "approval"), eq(vault.purpose, id))
        )
      }
      yield* asPrincipal(audit("integration." + action, id))

      return updated
    }))
  }
)

/**
 * Resume only an approved receipt for the original caller and binding. Reservation rechecks the digest and all live grants.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const resume = Effect.fn("Integrations.resume")(
  function*(principal: Principal, app: string, binding: BindingId, id: string, source: "app" | "mcp" | "owner") {
    const { request } = yield* stored(principal, id, { app, binding, source })
    return yield* invoke(principal, app, request, source)
  }
)
