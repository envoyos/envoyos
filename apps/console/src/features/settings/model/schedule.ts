/**
 * Clock times, weekdays and channel names shared by the delivery screens.
 * @stability unstable
 * @since 0.0.1
 */
import type { ChannelKind } from "@envoyos/protocol/Notifications"

/**
 * Minutes after midnight as `HH:MM`.
 *
 * ```ts
 * import { time } from "./features/settings/model/schedule.ts"
 *
 * time(1320) // "22:00"
 * ```
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export function time(minutes: number) {
  return String(Math.floor(minutes / 60)).padStart(2, "0") + ":" + String(minutes % 60).padStart(2, "0")
}

/**
 * `HH:MM` as minutes after midnight.
 *
 * ```ts
 * import { minutes } from "./features/settings/model/schedule.ts"
 *
 * minutes("07:30") // 450
 * ```
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export function minutes(time: string) {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
}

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
  return kind === "sms" ? "SMS" : kind[0]!.toUpperCase() + kind.slice(1)
}
