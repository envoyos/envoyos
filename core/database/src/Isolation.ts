/**
 * Refuses remote and CPU-heavy work while the current fiber holds a database transaction.
 *
 * A transaction that waits on storage, HTTP, email, search, AI or Argon2 keeps its row locks and its pooled
 * connection for as long as that call takes. Each such operation reads and decides in one short transaction, does
 * the work with none, and writes conditionally in a second.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Option, Schema } from "effect"
import * as SqlClient from "effect/sql/SqlClient"

/**
 * The defect raised when `operation` starts while a transaction of the runtime database is open. It marks a
 * programming error at the call site, so it is never a typed failure.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class TransactionHeld extends Schema.TaggedError<TransactionHeld>("@envoyos/database/Isolation/TransactionHeld")(
  "TransactionHeld",
  { operation: Schema.String }
) {}

/**
 * Runs `self` only when the calling fiber holds no open transaction of the SQL client in its context, and dies with
 * `TransactionHeld` otherwise. Without a SQL client in context no transaction can be open, so `self` runs.
 *
 * A fiber forked inside a transaction keeps the transaction in its context after the commit. The guard checks that
 * the transaction is still open, so such a fiber may do remote work.
 *
 * @stability unstable
 * @category guards
 * @since 0.0.1
 */
export const outside = (operation: string) => <A, E, R>(self: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
  Effect.flatMap(Effect.serviceOption(SqlClient.SqlClient), (client) => {
    if (Option.isNone(client)) return self

    return Effect.flatMap(Effect.serviceOption(client.value.transactionService), (transaction) => {
      if (Option.isNone(transaction)) return self

      return SqlClient.activeTransactionConnection(transaction.value).pipe(
        Effect.matchEffect({
          onFailure: () => self,
          onSuccess: () => Effect.die(new TransactionHeld({ operation }))
        })
      )
    })
  })
