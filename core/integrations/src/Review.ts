/**
 * Owner-only inspection of the encrypted arguments awaiting consent.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { Credentials } from "@envoyos/identity/Credentials"
import { vault } from "@envoyos/identity/Schema"
import { Invocation } from "@envoyos/protocol/Integrations"
import { type BindingId, ReceiptId } from "@envoyos/sdk/Identifiers"
import { and, eq } from "drizzle-orm"
import { Clock, Effect, Redacted, Schema } from "effect"

import { authority, fresh, type Principal, reject } from "./Authority.ts"
import { executions, type executionSources } from "./Schema.ts"

/**
 * Shows the exact request while the approval is current. Only dispatch, rejection or expiry destroys the sealed copy.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const review = Effect.fn("Integrations.review")(function*(principal: Principal, id: string) {
  yield* fresh(principal)
  return yield* stored(principal, id)
})

/**
 * Decrypts the arguments of a pending execution for the owner, within 15 minutes of its last change. With `match`, it
 * reads an approved execution of that app, binding and source instead.
 *
 * @internal
 */
export const stored = Effect.fnUntraced(
  function*(
    principal: Principal,
    id: string,
    match?: { app: string; binding: BindingId; source: typeof executionSources[number] }
  ) {
    const db = yield* Database
    const credentials = yield* Credentials

    if (!Schema.is(ReceiptId)(id)) return yield* reject("Missing")
    return yield* db.transaction((tx) => Effect.gen(function*() {
      const now = yield* Clock.currentTimeMillis
      const asPrincipal = authority(tx, principal, now)
      const [row] = yield* tx.select().from(executions).where(and(
        eq(executions.owner, principal.owner),
        eq(executions.id, id),
        eq(executions.state, match ? "approved" : "pending"),
        match
          ? and(
            eq(executions.app, match.app),
            eq(executions.binding, match.binding),
            eq(executions.source, match.source)
          )
          : undefined
      )).for("share")

      if (!row || row.updated + 900000 <= now) return yield* reject("Missing")

      const [key] = yield* tx.select({ id: vault.id }).from(vault).where(and(
        eq(vault.owner, principal.owner),
        eq(vault.service, "approval"),
        eq(vault.purpose, id)
      ))

      if (!key) return yield* reject("Missing")

      const request = yield* asPrincipal(
        credentials.use(
          key.id,
          "approval",
          id,
          (value) => Schema.decodeUnknownEffect(Schema.fromJsonString(Invocation))(Redacted.value(value))
        )
      )

      return { receipt: row, request }
    }))
  }
)
