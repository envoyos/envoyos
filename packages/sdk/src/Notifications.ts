/**
 * An installed application sends to the current owner. Destinations stay private.
 * @stability unstable
 * @since 0.0.1
 */
import { Context, type Effect, Schema } from "effect"

import { modelName } from "./Identifiers.ts"
import type { ServiceError } from "./Intelligence.ts"
import { Interaction } from "./Telegram.ts"

/**
 * The owner can set routing rules for each category.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Categories = Schema.Array(modelName).check(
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
  category: modelName,
  title: Schema.NonEmptyString.check(Schema.isTrimmed(), Schema.isMaxLength(160)),
  summary: Schema.NonEmptyString.check(Schema.isTrimmed(), Schema.isMaxLength(1024)),
  urgency: Schema.Literals(["normal", "high", "urgent"]),
  dedupe: modelName,
  group: Schema.optionalKey(modelName),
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
  id: Schema.String.check(Schema.isUUID()),
  occurrence: Schema.String.check(Schema.isUUID()),
  recordedAt: Schema.Int
})

/**
 * The returned ID points to the owner's grouped inbox item, independent of provider acceptance.
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Notifications extends Context.Service<Notifications, {
  readonly send: (alert: typeof Alert.Type) => Effect.Effect<typeof Receipt.Type, ServiceError>
}>()("@envoyos/sdk/Notifications") {}
