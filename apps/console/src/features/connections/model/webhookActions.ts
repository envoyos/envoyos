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
  enable: { label: "Enable webhook", receipt: "Webhook enabled", danger: false, available: (hook) => !hook.enabled },
  disable: { label: "Disable webhook", receipt: "Webhook disabled", danger: true, available: (hook) => hook.enabled },
  rotate: { label: "Rotate signing key", receipt: "Signing key rotated", danger: false, available: () => true }
} satisfies Record<string, RecordAction<Webhook>>

/**
 * Delivery actions. Only a failed outgoing delivery can be sent again.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const deliveryActions = {
  redeliver: {
    label: "Retry delivery",
    receipt: "Delivery retry requested",
    danger: false,
    available: (delivery) => delivery.direction === "outgoing" && delivery.state === "failed"
  }
} satisfies Record<string, RecordAction<Delivery>>
