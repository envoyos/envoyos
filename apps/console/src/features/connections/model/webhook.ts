/**
 * Webhook endpoints and their deliveries as the Console reads them.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

/**
 * A signed webhook endpoint. `version` counts signing keys and guards an admission change.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const Webhook = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
  provider: Schema.optionalKey(Schema.NullOr(Schema.String)),
  connection: Schema.optionalKey(Schema.NullOr(Schema.String)),
  destination: Schema.optionalKey(Schema.NullOr(Schema.String)),
  app: Schema.optionalKey(Schema.NullOr(Schema.String)),
  events: Schema.Array(Schema.String),
  enabled: Schema.Boolean,
  version: Schema.Int,
  rejected: Schema.optionalKey(Schema.Int),
  lastFailure: Schema.optionalKey(Schema.NullOr(Schema.String))
})

/**
 * The decoded type of `Webhook`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Webhook = typeof Webhook.Type

/**
 * One incoming or outgoing delivery, newest first in a history.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const Delivery = Schema.Struct({
  id: Schema.String,
  state: Schema.String,
  created: Schema.Number,
  direction: Schema.Literals(["incoming", "outgoing"])
})

/**
 * The decoded type of `Delivery`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Delivery = typeof Delivery.Type

/**
 * Counts for a delivery history. `failed` and `total` count outgoing deliveries only, since an incoming relay is
 * received or rejected at the door and never fails later; `received` counts the incoming ones.
 *
 * ```ts
 * import { deliverySummary } from "./features/connections/model/webhook.ts"
 *
 * deliverySummary([{ id: "1", state: "received", created: 1, direction: "incoming" }])
 * // { failed: 0, total: 0, received: 1 }
 * ```
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function deliverySummary(deliveries: ReadonlyArray<Delivery>) {
  const outgoing = deliveries.filter((delivery) => delivery.direction === "outgoing")

  return {
    failed: outgoing.filter((delivery) => delivery.state === "failed").length,
    total: outgoing.length,
    received: deliveries.length - outgoing.length
  }
}
