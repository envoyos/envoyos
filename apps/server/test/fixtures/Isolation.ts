/**
 * Probes that prove remote work runs with no transaction open.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type * as PgClient from "@effect/sql-pg/PgClient"
import { Effect, Option } from "effect"

/**
 * Dies when the current fiber holds a transaction of `client`, so a stub provider can refuse a call made under a row
 * or advisory lock. Capture the client before building the stub, since providers carry no requirements.
 *
 * @stability unstable
 * @category assertions
 * @since 0.0.1
 */
export const outsideTransaction = Effect.fnUntraced(function*(
  client: typeof PgClient.PgClient.Service,
  operation: string
) {
  const held = yield* Effect.serviceOption(client.transactionService)

  if (Option.isSome(held)) return yield* Effect.die(operation + " ran inside a transaction")
})
