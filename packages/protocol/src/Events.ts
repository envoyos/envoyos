/**
 * Shared wire contracts for event delivery and operator decisions.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

/**
 * Delivery states shared by PostgreSQL and the operator API.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const DeliveryState = Schema.Literals([
  "pending",
  "claimed",
  "retry",
  "completed",
  "failed",
  "unknown",
  "quarantined"
])
/**
 * A single subscriber's current disposition.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type DeliveryState = typeof DeliveryState.Type

/**
 * An operator must supply a reason for every change to delivery state.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Reason = Schema.String.check(Schema.isPattern(/^[^\r\n]{1,256}$/), Schema.isPattern(/\S/))

/**
 * A replay selects one event and optionally narrows the intended subscribers.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Replay = Schema.Struct({
  reason: Reason,
  subscriber: Schema.optionalKey(Schema.NonEmptyString),
  preview: Schema.Boolean,
  action: Schema.Literals(["retry", "rebuild", "confirmed", "absent"])
})

/**
 * Draining prevents new claims while existing leases finish.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Control = Schema.Struct({
  mode: Schema.Literals(["active", "paused", "draining"]),
  capacity: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 64 }))),
  reason: Reason
})
