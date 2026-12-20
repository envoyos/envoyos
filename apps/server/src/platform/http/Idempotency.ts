/**
 * Transactional replay protection for application writes.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import type { Database, Transaction } from "@envoyos/database/Database"
import { databaseReason } from "@envoyos/database/DatabaseError"
import { idempotency, idempotencyTtl } from "@envoyos/database/schema/Idempotency"
import { Conflict } from "@envoyos/sdk/Errors"
import { lt } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Clock, Effect, Schema } from "effect"

/**
 * The database could not confirm the outcome.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class Unavailable extends Schema.TaggedError<Unavailable>()("Unavailable", {}) {}

interface Mutation {
  readonly authorize: (
    tx: Transaction
  ) => Effect.Effect<
    string,
    { readonly _tag: "Unauthorized" | "Forbidden" | "Missing" | "Invalid" } | EffectDrizzleQueryError
  >
  readonly application: string
  readonly operation: string
  readonly key: string
  readonly canonicalRequest: string
  readonly resultId: string
  readonly write: (tx: Transaction) => Effect.Effect<unknown, EffectDrizzleQueryError>
}

/**
 * Authorizes and commits the mutation and replay record in the same transaction. A key replays its first result for
 * `idempotencyTtl` and claims afresh after that. Fails with `Conflict` `KeyReused` when a live key was sent with a
 * different request, and `Conflict` `Duplicate` when the write itself hits a unique constraint.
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
      keyDigest: sha256Hex(mutation.key)
    }
    const requestDigest = sha256Hex(mutation.canonicalRequest)
    const now = yield* Clock.currentTimeMillis

    // A competing insert waits for the winner's commit or rollback before returning. An expired row is taken over,
    // so expiry holds whether or not retention has run.
    const [claim] = yield* tx.insert(idempotency).values({
      ...scope,
      requestDigest,
      resultId: mutation.resultId,
      createdAt: now
    }).onConflictDoUpdate({
      target: [idempotency.principal, idempotency.application, idempotency.operation, idempotency.keyDigest],
      set: { requestDigest, resultId: mutation.resultId, createdAt: now },
      setWhere: lt(idempotency.createdAt, now - idempotencyTtl)
    }).returning({ id: idempotency.resultId })

    if (claim) {
      yield* mutation.write(tx).pipe(
        Effect.mapError((failure) =>
          databaseReason(failure) === "UniqueViolation" ? new Conflict({ reason: "Duplicate" }) : failure
        )
      )
      return claim
    }

    const previous = yield* tx.query.idempotency.findFirst({
      where: scope,
      columns: { requestDigest: true, resultId: true }
    })
    if (!previous || previous.requestDigest !== requestDigest) return yield* new Conflict({ reason: "KeyReused" })

    return { id: previous.resultId }
  })).pipe(Effect.catch((failure) => Effect.gen(function*() {
    if (
      failure._tag === "Unauthorized" || failure._tag === "Forbidden" || failure._tag === "Missing" ||
      failure._tag === "Invalid"
    ) return yield* Effect.fail(failure)
    if (failure._tag === "Conflict") return yield* failure

    const reason = databaseReason(failure)
    yield* Effect.logError("database-write-failed").pipe(Effect.annotateLogs({ reason }))
    return yield* new Unavailable()
  })))
})
