/**
 * Webhook endpoints and their deliveries as the Console reads them.
 * @stability unstable
 * @since 0.0.1
 */
import { appName } from "@envoyos/react-host/AppLabel"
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
  lastFailure: Schema.optionalKey(Schema.NullOr(Schema.String)),
  lastRejected: Schema.optionalKey(Schema.NullOr(Schema.Number))
})

/**
 * The decoded type of `Webhook`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Webhook = typeof Webhook.Type

const day = 86_400_000

/**
 * Whether the webhook refused a call in the last day. The server keeps the last refusal forever, so an old one says
 * nothing about today.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const refusedLately = (webhook: Webhook, now: number) =>
  webhook.lastRejected != null && now - webhook.lastRejected < day

/**
 * Why the webhook last refused a call, and what to do about it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const refusalReason = (webhook: Webhook) =>
  webhook.lastFailure === "SignatureOrTime"
    ? "The signature didn’t match. Check that both sides use the same signing key."
    : webhook.lastFailure === "InvalidKey"
    ? "The signing key can’t be read. Replace it on both sides."
    : "Check that the other side sends the events this webhook expects."

/**
 * One webhook with the columns its list shows. `account` names the account an incoming one listens to.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const webhookRow = (webhook: Webhook, account: string, now: number) => ({
  ...webhook,
  status: !webhook.enabled ? "Off" : refusedLately(webhook, now) ? "Having trouble" : "On",
  direction: webhook.destination ? "Sends" : "Receives",
  party: webhook.app ? appName(webhook.app) : account
})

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
