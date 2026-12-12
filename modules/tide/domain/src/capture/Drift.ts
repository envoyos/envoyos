/**
 * Whether X changed what it sends: from how each capture's responses of an operation parsed, which operations tide
 * can't read any more (part of every response failing, or failures capture after capture), since when, and why.
 *
 * @since 0.0.1
 */
import type * as DateTime from "effect/DateTime"
import * as Schema from "effect/Schema"

/**
 * An operation is broken when at least this share of its items failed in its latest capture.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const DRIFT_FAILURE_SHARE = 0.2

/**
 * An operation is broken when this many of its latest captures in a row had failures, however few.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const DRIFT_STREAK = 3

/**
 * How one capture's responses of an operation parsed: when they were captured, the items read (posts, people,
 * actions, responses) and how many of them failed, with the first failure.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface OperationParse {
  readonly operation: string
  readonly at: DateTime.Utc
  readonly items: number
  readonly failures: number
  readonly firstFailure: string | null
}

/**
 * An operation as its latest captures parsed: broken or not, its latest capture's failed and total items, the first
 * failure, since when it has failed (the first capture of its latest run of failures), how many captures in a row, and
 * when it was last captured.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const OperationDrift = Schema.Struct({
  operation: Schema.String,
  broken: Schema.Boolean,
  failed: Schema.Int,
  total: Schema.Int,
  firstFailure: Schema.NullOr(Schema.String),
  since: Schema.NullOr(Schema.DateTimeUtc),
  streak: Schema.Int,
  lastAt: Schema.DateTimeUtc
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type OperationDrift = typeof OperationDrift.Type

/**
 * Each operation's drift from its captures' parses, in any order: broken when its latest capture had failures and
 * either at least {@link DRIFT_FAILURE_SHARE} of its items failed or it is the {@link DRIFT_STREAK}th capture in a row
 * with failures. Operations sorted by name.
 *
 * **Example** (A fifth of the posts failing)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import * as DateTime from "effect/DateTime"
 * import { driftOf } from "@envoyos/tide-domain/capture/Drift"
 *
 * const at = DateTime.makeUnsafe("2026-12-11T08:00:00Z")
 * const [drift] = driftOf([{ operation: "HomeTimeline", at, items: 10, failures: 2, firstFailure: "no author" }])
 * assert.isTrue(drift?.broken)
 * ```
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const driftOf = (parses: ReadonlyArray<OperationParse>): ReadonlyArray<OperationDrift> => {
  const byOperation = new Map<string, Array<OperationParse>>()
  for (const parse of parses) {
    const list = byOperation.get(parse.operation) ?? []
    list.push(parse)
    byOperation.set(parse.operation, list)
  }

  return [...byOperation].sort(([a], [b]) => a.localeCompare(b)).map(([operation, list]) => {
    const ordered = [...list].sort((a, b) => a.at.epochMilliseconds - b.at.epochMilliseconds)
    const latest = ordered[ordered.length - 1]!
    let streak = 0
    while (streak < ordered.length && ordered[ordered.length - 1 - streak]!.failures > 0) streak += 1
    const failing = ordered.slice(ordered.length - streak)
    const share = latest.failures / Math.max(1, latest.items)
    return {
      operation,
      broken: latest.failures > 0 && (share >= DRIFT_FAILURE_SHARE || streak >= DRIFT_STREAK),
      failed: latest.failures,
      total: Math.max(latest.items, latest.failures),
      firstFailure: [...failing].reverse().find((parse) => parse.firstFailure !== null)?.firstFailure ?? null,
      since: failing[0]?.at ?? null,
      streak,
      lastAt: latest.at
    }
  })
}
