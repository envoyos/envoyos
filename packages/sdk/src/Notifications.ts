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
 * A delivery method the owner can route alerts to. The inbox always receives every alert, so it is not listed. The
 * same kinds as `ChannelKind` in `@envoyos/protocol/Notifications`.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ChannelKind = Schema.Literals(["email", "telegram", "push", "sms"])

/**
 * A delivery method the owner can route alerts to.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ChannelKind = typeof ChannelKind.Type

const minute = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 1439 }))

/**
 * How the owner wants one category delivered, after Core picks the most specific saved rule. `channels` names the
 * kinds the owner chose, not the destinations: addresses, chats and devices never leave Core. `quiet` and `digest`
 * use minutes after local midnight in `timezone`. During quiet hours an alert waits, unless `urgentBypass` lets an
 * urgent one through.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Preference = Schema.Struct({
  category: Key,
  channels: Schema.Array(ChannelKind),
  timezone: Schema.String,
  urgentBypass: Schema.Boolean,
  quiet: Schema.optionalKey(Schema.Struct({ start: minute, end: minute })),
  digest: Schema.optionalKey(Schema.Struct({
    minute,
    weekday: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 6 })))
  }))
})

/**
 * The owner's delivery choice for one category.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Preference = typeof Preference.Type

/**
 * The capability that authorizes an installed notifications operation. An app that may notify the owner may read the
 * owner's preferences, so `notifications.preferences` needs `notifications.send`. Every other operation is its own
 * capability.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const capabilityOf = (operation: string) =>
  operation === "notifications.preferences" ? "notifications.send" : operation

/**
 * `send` returns the owner's grouped inbox item, independent of provider acceptance. `preferences` reads the owner's
 * effective choice for one declared category, or for every declared category in manifest order, so an app can, for
 * example, skip a message no channel would carry. A category the manifest does not declare fails `Denied`. Both need
 * the `notifications.send` capability.
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Notifications extends Context.Service<Notifications, {
  readonly send: (
    alert: typeof Alert.Type
  ) => Effect.Effect<typeof Receipt.Type, ServiceError<typeof NotificationReason.Type>>
  readonly preferences: (
    category?: string
  ) => Effect.Effect<ReadonlyArray<Preference>, ServiceError<typeof NotificationReason.Type>>
}>()("@envoyos/sdk/Notifications") {}
