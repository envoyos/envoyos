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
export const retentionCategories = ["activity", "runs", "usage", "incidents", "audit"] as const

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

const days = (minimum: number, maximum: number) => Schema.Int.check(Schema.isBetween({ minimum, maximum }))

/**
 * Days to keep each category. `usage` keeps at least 62 days so a monthly budget window always has its full history.
 * `audit` keeps at least 365 days, a floor the database enforces too, and `null` keeps audit records forever.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const RetentionPolicy = Schema.Struct({
  activity: days(7, 365),
  runs: days(7, 730),
  usage: days(62, 3650),
  incidents: days(30, 3650),
  audit: Schema.NullOr(days(365, 3650))
})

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
  incidents: 180,
  audit: 730
}
