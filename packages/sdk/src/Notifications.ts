/**
 * An installed application sends to the current owner. Destinations stay private.
 * @stability unstable
 * @since 0.0.1
 */
import { Context, type Effect, Schema } from "effect"

import { Key, Uuid } from "./Identifiers.ts"
import { type ServiceError, ServiceReason } from "./Intelligence.ts"
import { Interaction } from "./Telegram.ts"

/**
 * The owner can set routing rules for each category.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Categories = Schema.Array(Key).check(
  Schema.isMaxLength(64),
  Schema.makeFilter((items) => new Set(items).size === items.length)
)

/**
 * Reuse the same dedupe value on retry. An interaction offers one reply to a declared command.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Alert = Schema.Struct({
  category: Key,
  title: Schema.NonEmptyString.check(Schema.isTrimmed(), Schema.isMaxLength(160)),
  summary: Schema.NonEmptyString.check(Schema.isTrimmed(), Schema.isMaxLength(1024)),
  urgency: Schema.Literals(["normal", "high", "urgent"]),
  dedupe: Key,
  group: Schema.optionalKey(Key),
  interaction: Schema.optionalKey(Interaction)
})

/**
 * Durable inbox acceptance. A retry returns the original occurrence and timestamp, even after grouping.
 * Channel delivery is asynchronous and private to the owner.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Receipt = Schema.Struct({
  id: Uuid,
  occurrence: Uuid,
  recordedAt: Schema.Int
})

/**
 * The reasons `Notifications.send` fails with. Delivery has no charge, so it never fails with a budget reason.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const NotificationReason = ServiceReason.pick(["Invalid", "Denied", "Unavailable", "Malformed"])

/**
 * The returned ID points to the owner's grouped inbox item, independent of provider acceptance.
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Notifications extends Context.Service<Notifications, {
  readonly send: (
    alert: typeof Alert.Type
  ) => Effect.Effect<typeof Receipt.Type, ServiceError<typeof NotificationReason.Type>>
}>()("@envoyos/sdk/Notifications") {}
