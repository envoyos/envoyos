/**
 * Retention targets for identity records: audit history, anonymous denies and expired sign-in proofs.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database, type Transaction } from "@envoyos/database/Database"
import type { Prune } from "@envoyos/database/Retention"
import { inArray, lt, sql } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Cause, Effect, Option, Predicate } from "effect"
import { isSqlError, type SqlError } from "effect/sql/SqlError"

import { challenges } from "./passkeys/Schema.ts"
import { flows } from "./Schema.ts"

// The adapter nests the SQL failure in the query error's cause.
const isCheckViolation = (failure: { readonly cause?: unknown }) => {
  const cause = failure.cause
  const error = Cause.isCause(cause) ? Option.getOrUndefined(Cause.findErrorOption(cause)) : cause

  return isSqlError(error) && error.reason._tag === "ConstraintError" &&
    Predicate.hasProperty(error.reason.cause, "code") && error.reason.cause.code === "23514"
}

/**
 * Deletes up to `limit` records older than `before` from each audit table: `core.identity_audit`,
 * `core.installation_history` and `events.audit`. The runtime cannot delete audit rows itself, so this calls
 * `core.prune_audit`, which refuses any cut inside 365 days by the database's clock. A cut up to a day inside the floor,
 * which clock skew can cause at the 365-day minimum, moves to the floor. The runner computes `before` from a policy
 * whose schema already keeps 365 days, so a refusal is a defect.
 *
 * @stability unstable
 * @category retention
 * @since 0.0.1
 */
export const pruneAudit = Effect.fn("Retention.pruneAudit")(
  function*(before: number, limit: number) {
    const db = yield* Database
    // The runner's clock and the database's can disagree, so a cut that lands within a day past the floor moves to it.
    const { rows: [row] } = yield* db.execute<{ removed: number }>(sql`
      with floor as (select floor(extract(epoch from clock_timestamp()) * 1000)::bigint - 365::bigint * 86400000 as at)
      select core.prune_audit(
        case when ${before}::bigint between floor.at and floor.at + 86400000 then floor.at else ${before}::bigint end,
        ${limit}::integer
      ) as removed from floor
    `)

    return row?.removed ?? 0
  },
  Effect.catchIf(isCheckViolation, Effect.die)
) satisfies Prune<unknown>

/**
 * Deletes up to `limit` anonymous deny records older than `before` from `core.identity_audit`. Each refused anonymous
 * request writes one, so they grow with hostile traffic. Calls `core.prune_anonymous_denies`, which never cuts inside
 * 30 days by the database's clock. Decisions by the owner, a guest or a device keep the 365-day floor of `pruneAudit`.
 *
 * @stability unstable
 * @category retention
 * @since 0.0.1
 */
export const pruneAnonymousDenies = Effect.fn("Retention.pruneAnonymousDenies")(
  function*(before: number, limit: number) {
    const db = yield* Database
    const { rows: [row] } = yield* db.execute<{ removed: number }>(
      sql`select core.prune_anonymous_denies(${before}::bigint, ${limit}::integer) as removed`
    )

    return row?.removed ?? 0
  }
) satisfies Prune<unknown>

const pruneChallenges = Effect.fnUntraced(function*(tx: Transaction, before: number, limit: number) {
  const removed = yield* tx.delete(challenges).where(inArray(
    challenges.challenge,
    tx.select({ challenge: challenges.challenge }).from(challenges).where(lt(challenges.expiresAt, before))
      .orderBy(challenges.expiresAt).limit(limit).for("update", { skipLocked: true })
  )).returning({ challenge: challenges.challenge })

  return removed.length
})

const pruneCodes = Effect.fnUntraced(function*(tx: Transaction, before: number, limit: number) {
  const removed = yield* tx.delete(flows).where(inArray(
    flows.state,
    tx.select({ state: flows.state }).from(flows).where(lt(flows.expires, before))
      .orderBy(flows.expires).limit(limit).for("update", { skipLocked: true })
  )).returning({ state: flows.state })

  return removed.length
})

/**
 * Deletes passkey challenges and authorization requests and codes that expired before `before`. An expired row is
 * refused wherever it is read, so deleting it changes no outcome.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const pruneExpired: Prune<EffectDrizzleQueryError | SqlError> = Effect.fn("Retention.pruneExpired")(
  function*(before, limit) {
    const db = yield* Database

    return yield* db.transaction((tx) =>
      Effect.gen(function*() {
        let removed = 0

        for (const prune of [pruneChallenges, pruneCodes]) {
          if (removed >= limit) break

          removed += yield* prune(tx, before, limit - removed)
        }

        return removed
      })
    )
  }
)
