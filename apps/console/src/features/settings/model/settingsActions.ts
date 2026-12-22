/**
 * Labels, receipts and availability of the delivery rule and channel actions.
 * @stability unstable
 * @since 0.0.1
 */
import type { RecordAction } from "../../../lib/recordAction.ts"
import type { Channel } from "./channel.ts"
import type { Preference } from "./deliveryRuleForm.ts"

/**
 * Actions on one saved delivery rule.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const ruleActions = {
  clear: { label: "Restore defaults", receipt: "Delivery rule removed", danger: true, available: () => true }
} satisfies Record<string, RecordAction<Preference>>

/**
 * Actions on one delivery channel.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const channelActions = {
  verify: {
    label: "Enter code",
    receipt: "Channel verified",
    danger: false,
    available: (channel) =>
      channel.verified === null && channel.disabled === null && (channel.kind === "email" || channel.kind === "sms")
  },
  disable: {
    label: "Disable channel",
    receipt: "Channel disabled",
    danger: true,
    available: (channel) => channel.disabled === null
  }
} satisfies Record<string, RecordAction<Channel>>
