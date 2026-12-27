/**
 * What the owner can do with one webhook endpoint or delivery.
 * @stability unstable
 * @since 0.0.1
 */
import type { RecordAction } from "../../../lib/recordAction.ts"
import type { Delivery, Webhook } from "./webhook.ts"

/**
 * Endpoint actions.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const webhookActions = {
  enable: { label: "Turn on", receipt: "Webhook turned on", danger: false, available: (hook) => !hook.enabled },
  disable: { label: "Turn off", receipt: "Webhook turned off", danger: true, available: (hook) => hook.enabled },
  rotate: { label: "Replace key", receipt: "Signing key replaced", danger: false, available: () => true }
} satisfies Record<string, RecordAction<Webhook>>

/**
 * Delivery actions. Only a failed outgoing delivery can be sent again.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const deliveryActions = {
  redeliver: {
    label: "Send again",
    receipt: "Sending again",
    danger: false,
    available: (delivery) => delivery.direction === "outgoing" && delivery.state === "failed"
  }
} satisfies Record<string, RecordAction<Delivery>>
