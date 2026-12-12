/**
 * What tide sends a user on Telegram, and the rules for when: their switches, the daily caps, quiet hours and pauses.
 *
 * @since 0.0.1
 */
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Option from "effect/Option"
import * as Schema from "effect/Schema"
import type { AccountId } from "../Ids.ts"
import { isQuiet, type NotificationSettings, type QuietHours } from "../settings/Settings.ts"

/**
 * The kinds of message tide sends: a reminder at a scheduled post's time, the alerts (`replyWindow`: a fresh post by
 * someone in a circle, worth a reply now; `brief`: the morning brief; `xChanged`: X changed what it sends, or tide reads
 * it again; `missedCycle`: no agent cycle finished for a while; `spend`: the models used a day's or month's budget;
 * `healthFlag`: an account's health flag; `match`: "Is this the post?"; `learned`: what a cycle wrote to memory;
 * `proposals`: memory proposals waiting), and a test the user asks for from Settings.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const NotificationKind = Schema.Literals([
  "reminder",
  "replyWindow",
  "brief",
  "milestone",
  "captureNudge",
  "agent",
  "xChanged",
  "missedCycle",
  "spend",
  "healthFlag",
  "match",
  "learned",
  "proposals",
  "test"
])

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type NotificationKind = typeof NotificationKind.Type

/**
 * The messages a user can turn off. Test messages always go through.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type AlertKind = Exclude<NotificationKind, "test">

/**
 * At most this many of a kind a day, within the daily cap. Kinds not listed are bounded by the daily cap alone; reply
 * windows by the user's own `pings.perDay`, counted by the windows.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const KIND_CAPS: Partial<Record<NotificationKind, number>> = {
  milestone: 3,
  agent: 10,
  xChanged: 10,
  missedCycle: 1,
  spend: 2
}

/**
 * What a user's clock says about sending now: their time zone, quiet hours and pause.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface SendingClock {
  readonly timeZone: string
  readonly quietHours: QuietHours | null
  readonly pausedUntil: DateTime.Utc | null
}

// The next time the clock reads `time` (HH:MM) in `timeZone` after `instant`.
const nextLocal = (instant: DateTime.Utc, timeZone: string, time: string): DateTime.Utc => {
  const [hour = 0, minute = 0] = time.split(":").map(Number)
  const local = Option.getOrElse(
    DateTime.setZoneNamed(instant, timeZone),
    () => DateTime.setZone(instant, DateTime.zoneMakeOffset(0))
  )
  const today = DateTime.setParts(local, { hour, minute, second: 0, millisecond: 0 })
  const next = DateTime.isGreaterThan(today, local) ? today : DateTime.add(today, { days: 1 })
  return DateTime.toUtc(next)
}

/**
 * The first time from `instant` a message may be sent: past a pause, and past quiet hours read on the user's clock
 * (a pause that ends in quiet hours waits for them to end too).
 *
 * **Example** (A reminder at 01:30 in Kolkata waits for 08:00)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import * as DateTime from "effect/DateTime"
 * import { sendableAt } from "@envoyos/tide-domain/notifications/Notification"
 *
 * const clock = { timeZone: "Asia/Kolkata", quietHours: { from: "23:00", to: "08:00" }, pausedUntil: null }
 * const at = sendableAt(clock, DateTime.makeUnsafe("2026-12-09T20:00:00Z"))
 * assert.strictEqual(DateTime.formatIso(at), "2026-12-10T02:30:00.000Z")
 * ```
 *
 * @stability unstable
 * @category time
 * @since 0.0.1
 */
export const sendableAt = (clock: SendingClock, instant: DateTime.Utc): DateTime.Utc => {
  const unpaused = clock.pausedUntil !== null && DateTime.isGreaterThan(clock.pausedUntil, instant)
    ? clock.pausedUntil
    : instant
  if (clock.quietHours === null || !isQuiet(clock, unpaused)) return unpaused
  return nextLocal(unpaused, clock.timeZone, clock.quietHours.to)
}

/**
 * Whether the user's clock has passed `time` (HH:MM) on its day: the morning brief goes once it has.
 *
 * @stability unstable
 * @category time
 * @since 0.0.1
 */
export const hasPassed = (instant: DateTime.Utc, timeZone: string, time: string): boolean =>
  Option.match(DateTime.setZoneNamed(instant, timeZone), {
    onNone: () => false,
    onSome: (local) => {
      const parts = DateTime.toParts(local)
      return `${String(parts.hour).padStart(2, "0")}:${String(parts.minute).padStart(2, "0")}` >= time
    }
  })

/**
 * Why a message is held back, or `null` when it may go: the alert is off, its account is muted, or a cap is reached.
 * `sentToday` counts the user's messages on their day so far, in all and by kind. Reminders bypass the caps.
 *
 * **Example** (The fourth milestone of a day)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { heldBack } from "@envoyos/tide-domain/notifications/Notification"
 * import { DEFAULT_NOTIFICATIONS } from "@envoyos/tide-domain/settings/Settings"
 *
 * const held = heldBack(DEFAULT_NOTIFICATIONS, { kind: "milestone", accountId: null }, { total: 6, byKind: { milestone: 3 } })
 * assert.strictEqual(held, "kindCap")
 * ```
 *
 * @stability unstable
 * @category rules
 * @since 0.0.1
 */
export const heldBack = (
  settings: NotificationSettings,
  message: { readonly kind: NotificationKind; readonly accountId: AccountId | null },
  sentToday: { readonly total: number; readonly byKind: Partial<Record<NotificationKind, number>> }
): "off" | "muted" | "dailyCap" | "kindCap" | null => {
  if (message.kind === "test") return null
  if (!settings.alerts[message.kind]) return "off"
  if (message.accountId !== null && settings.mutedAccounts.includes(message.accountId)) return "muted"
  if (message.kind === "reminder") return null
  if (sentToday.total >= settings.dailyCap) return "dailyCap"
  const kindCap = KIND_CAPS[message.kind]
  if (kindCap !== undefined && (sentToday.byKind[message.kind] ?? 0) >= kindCap) return "kindCap"
  return null
}

/**
 * How long `/pause` pauses for, read from what follows it: minutes, hours or days (`30m`, `2h`, `1d`, up to 30 days),
 * `off` to resume, nothing for an hour. `null` when it can't be read.
 *
 * **Example** (Two hours)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import * as Duration from "effect/Duration"
 * import { pauseFor } from "@envoyos/tide-domain/notifications/Notification"
 *
 * const paused = pauseFor("2h")
 * assert.isTrue(paused !== null && paused !== "off" && Duration.toHours(paused) === 2)
 * ```
 *
 * @stability unstable
 * @category rules
 * @since 0.0.1
 */
export const pauseFor = (text: string): Duration.Duration | "off" | null => {
  const said = text.trim().toLowerCase()
  if (said === "") return Duration.hours(1)
  if (said === "off" || said === "resume") return "off"
  const match = /^(\d{1,3})\s*(m|min|mins|minutes?|h|hours?|d|days?)$/.exec(said)
  if (match === null) return null
  const n = Number(match[1])
  const unit = match[2]![0]
  const duration = unit === "m" ? Duration.minutes(n) : unit === "h" ? Duration.hours(n) : Duration.days(n)
  return n === 0 || Duration.isGreaterThan(duration, Duration.days(30)) ? null : duration
}
