/**
 * Transactional replay protection for application writes.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Database, Transaction } from "@envoyos/database/Database"
import { databaseReason } from "@envoyos/database/DatabaseError"
import { idempotency } from "@envoyos/database/schema/Idempotency"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Effect, Schema } from "effect"
import { createHash } from "node:crypto"

/**
 * An existing key refers to a different request.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class Conflict extends Schema.TaggedError<Conflict>()("Conflict", {}) {}

/**
 * The database could not confirm the outcome.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class Unavailable extends Schema.TaggedError<Unavailable>()("Unavailable", {}) {}

const digest = (value: string) => createHash("sha256").update(value).digest("hex")

interface Mutation {
  readonly authorize: (
    tx: Transaction
  ) => Effect.Effect<string, { readonly _tag: "Unauthorized" } | EffectDrizzleQueryError>
  readonly application: string
  readonly operation: string
  readonly key: string
  readonly canonicalRequest: string
  readonly resultId: string
  readonly write: (tx: Transaction) => Effect.Effect<unknown, EffectDrizzleQueryError>
}

/**
 * Authorizes and commits the mutation and replay record in the same transaction.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const runOnce = Effect.fn("Idempotency.runOnce")(function*(db: Database["Service"], mutation: Mutation) {
  return yield* db.transaction((tx) => Effect.gen(function*() {
    const principal = yield* mutation.authorize(tx)
    const scope = {
      principal,
      application: mutation.application,
      operation: mutation.operation,
      keyDigest: digest(mutation.key)
    }
    const requestDigest = digest(mutation.canonicalRequest)

    // A competing insert waits for the winner's commit or rollback before returning.
    const [claim] = yield* tx.insert(idempotency).values({
      ...scope,
      requestDigest,
      resultId: mutation.resultId
    }).onConflictDoNothing().returning({ id: idempotency.resultId })

    if (claim) {
      yield* mutation.write(tx)
      return claim
    }

    const previous = yield* tx.query.idempotency.findFirst({
      where: scope,
      columns: { requestDigest: true, resultId: true }
    })
    if (!previous || previous.requestDigest !== requestDigest) return yield* new Conflict()

    return { id: previous.resultId }
  })).pipe(Effect.catch((failure) => Effect.gen(function*() {
    if (failure._tag === "Unauthorized") return yield* Effect.fail(failure)
    if (failure._tag === "Conflict") return yield* failure

    const reason = databaseReason(failure)
    if (reason === "UniqueViolation") return yield* new Conflict()

    yield* Effect.logError("database-write-failed").pipe(Effect.annotateLogs({ reason }))
    return yield* new Unavailable()
  })))
})
