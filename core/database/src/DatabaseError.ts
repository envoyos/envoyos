/**
 * Safe classification of database failures without exposing queries.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Cause, Option } from "effect"
import { isSqlError } from "effect/sql/SqlError"

// The Effect adapter nests the SQL failure in Cause.fail. Only the reason tag is safe to log.
/**
 * Extracts a log-safe reason tag without exposing SQL or query parameters.
 *
 * @stability unstable
 * @category error handling
 * @since 0.0.1
 */
export const databaseReason = (failure: { readonly _tag: string; readonly cause?: unknown }) => {
  const cause = failure._tag === "EffectDrizzleQueryError" ? failure.cause : failure
  const error = Cause.isCause(cause) ? Option.getOrUndefined(Cause.findErrorOption(cause)) : cause

  return isSqlError(error) ? error.reason._tag : failure._tag
}
