/**
 * Owner-only inspection of the encrypted arguments awaiting consent.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { Credentials } from "@envoyos/identity/Credentials"
import { vault } from "@envoyos/identity/Schema"
import { invocation } from "@envoyos/protocol/Integrations"
import { and, eq } from "drizzle-orm"
import { Effect, Redacted, Schema } from "effect"

import { context, fresh, type Principal, reject } from "./Authority.ts"
import { executions } from "./Schema.ts"

/**
 * Shows the exact request while the approval is current. A decision destroys this copy.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const review = Effect.fn("Integrations.review")(function*(principal: Principal, id: string) {
  yield* fresh(principal)

  const db = yield* Database
  const credentials = yield* Credentials

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const call = yield* context(tx, principal)
    const [row] = yield* tx.select().from(executions).where(and(
      eq(executions.owner, principal.owner),
      eq(executions.id, id),
      eq(executions.state, "pending")
    )).for("share")

    if (!row || row.started + 900000 <= call.now) return yield* reject("Missing")

    const [key] = yield* tx.select({ id: vault.id }).from(vault).where(and(
      eq(vault.owner, principal.owner),
      eq(vault.service, "approval"),
      eq(vault.purpose, id)
    ))

    if (!key) return yield* reject("Missing")

    const request = yield* credentials.use(
      call,
      key.id,
      "approval",
      id,
      (value) => Schema.decodeUnknownEffect(Schema.fromJsonString(invocation))(Redacted.value(value))
    )

    return { receipt: row, request }
  }))
})
