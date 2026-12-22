/**
 * Weekdays and channel names shared by the delivery screens.
 * @stability unstable
 * @since 0.0.1
 */
import type { ChannelKind } from "@envoyos/protocol/Notifications"

/**
 * Weekday names in the order of `Date.getDay`, which digest rules use.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const

/**
 * The name of a delivery channel kind.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export function channelLabel(kind: ChannelKind) {
  return kind === "sms" ? "SMS" : kind.charAt(0).toUpperCase() + kind.slice(1)
}
