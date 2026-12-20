/**
 * Retention targets for identity records.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import type { Prune } from "@envoyos/database/Retention"
import { sql } from "drizzle-orm"
import { Cause, Effect, Option, Predicate } from "effect"
import { isSqlError } from "effect/sql/SqlError"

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
