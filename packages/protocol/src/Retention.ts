/**
 * How long EnvoyOS keeps history. Console, the API and the server's retention runner read this one definition.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

/**
 * The history categories the owner can size.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const retentionCategories = ["activity", "runs", "usage", "audit", "files"] as const

/**
 * One history category.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const RetentionCategory = Schema.Literals(retentionCategories)

/**
 * One history category, as a type.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type RetentionCategory = typeof RetentionCategory.Type

/**
 * The fewest and most days each category may keep, inclusive. `audit` can also be `null`, which keeps it forever.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const retentionLimits = {
  activity: { minimum: 7, maximum: 365 },
  runs: { minimum: 7, maximum: 730 },
  usage: { minimum: 62, maximum: 3650 },
  audit: { minimum: 365, maximum: 3650 },
  files: { minimum: 1, maximum: 90 }
} as const satisfies Record<RetentionCategory, { readonly minimum: number; readonly maximum: number }>

const days = (category: RetentionCategory) => Schema.Int.check(Schema.isBetween(retentionLimits[category]))

/**
 * Days to keep each category. `usage` keeps at least 62 days so a monthly budget window always has its full history.
 * `audit` keeps at least 365 days, a floor the database enforces too, and `null` keeps audit records forever. `files` is
 * how long a deleted file stays recoverable before its bucket space is freed. `runs` keeps at least as many days as
 * `activity`.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const RetentionPolicy = Schema.Struct({
  activity: days("activity"),
  runs: days("runs"),
  usage: days("usage"),
  audit: Schema.NullOr(days("audit")),
  files: days("files")
}).check(
  // A tool flow records each event it ran as a run. A run pruned before its event would let the flow run it again.
  Schema.makeFilter(({ activity, runs }) =>
    runs >= activity || "Keep runs at least as long as activity, or tool flows can repeat old events."
  )
)

/**
 * Days to keep each category, as a type.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type RetentionPolicy = typeof RetentionPolicy.Type

/**
 * The policy a new workspace starts with.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const defaultRetention: RetentionPolicy = {
  activity: 30,
  runs: 90,
  usage: 400,
  audit: 730,
  files: 7
}
