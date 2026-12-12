/**
 * A user's settings: the time zone their days are counted in, the hours nothing should reach them, and how long their
 * raw captures are kept.
 *
 * @since 0.0.1
 */
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Option from "effect/Option"
import * as Schema from "effect/Schema"
import { AccountId } from "../Ids.ts"
import { ModelJob } from "../models/Jobs.ts"

/**
 * An IANA time zone ("Asia/Kolkata", "Europe/London", "UTC").
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const TimeZone = Schema.String.check(
  // Node also takes offsets ("+05:30") as zones; an IANA name starts with a letter.
  Schema.isPattern(/^[A-Za-z]/),
  Schema.makeFilter((zone) => Option.isSome(DateTime.zoneMakeNamed(zone)) || "an IANA time zone")
).pipe(Schema.annotate({ identifier: "@envoyos/uikit/examples/domain/settings/Settings/TimeZone" }))

/**
 * A time of day as `HH:MM` on the 24-hour clock, in the user's time zone.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const TimeOfDay = Schema.String.check(Schema.isPattern(/^([01][0-9]|2[0-3]):[0-5][0-9]$/)).pipe(
  Schema.annotate({ identifier: "@envoyos/uikit/examples/domain/settings/Settings/TimeOfDay" })
)

/**
 * Quiet hours: from `from` until `to`, crossing midnight when `to` comes first (23:00 to 08:00). Both or neither.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const QuietHours = Schema.Struct({ from: TimeOfDay, to: TimeOfDay }).check(
  Schema.makeFilter((hours) => hours.from !== hours.to || { path: ["to"], issue: "must differ from from" })
).pipe(Schema.annotate({ identifier: "@envoyos/uikit/examples/domain/settings/Settings/QuietHours" }))

/**
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export type QuietHours = typeof QuietHours.Type

/**
 * A user's notification settings: the daily cap, when the morning brief comes, each alert on or off, the accounts
 * that send nothing, a pause, and reply window pings.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const NotificationSettings = Schema.Struct({
  dailyCap: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 100 })),
  briefAt: TimeOfDay,
  alerts: Schema.Struct({
    reminder: Schema.Boolean,
    /** A fresh post by someone in a circle, worth a reply now. */
    replyWindow: Schema.Boolean,
    /** The morning brief, with a Reply button per person waiting. */
    brief: Schema.Boolean,
    milestone: Schema.Boolean,
    captureNudge: Schema.Boolean,
    agent: Schema.Boolean,
    /** X changed what it sends and tide couldn't read part of it, then could again. */
    xChanged: Schema.Boolean,
    /** No cycle finished for `missedCycleAlertHours`. */
    missedCycle: Schema.Boolean,
    /** The server's models used the day's or the month's budget. */
    spend: Schema.Boolean,
    /** A new health flag on an account. */
    healthFlag: Schema.Boolean,
    /** "Is this the post?": a post tide couldn't match for sure to what you kept. */
    match: Schema.Boolean,
    /** What a cycle wrote to memory or promoted, with Undo. */
    learned: Schema.Boolean,
    /** Memory proposals waiting more than three days, once a week. */
    proposals: Schema.Boolean
  }),
  mutedAccounts: Schema.Array(AccountId),
  pausedUntil: Schema.NullOr(Schema.DateTimeUtc),
  /** Reply window pings: at most `perDay` a day, or none. */
  pings: Schema.Struct({
    perDay: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 20 })),
    on: Schema.Boolean
  })
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type NotificationSettings = typeof NotificationSettings.Type

/**
 * The settings a user starts with: 20 messages a day, the brief at 07:30, every alert on, 6 reply window pings a day.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const DEFAULT_NOTIFICATIONS: NotificationSettings = {
  dailyCap: 20,
  briefAt: "07:30",
  alerts: {
    reminder: true,
    replyWindow: true,
    brief: true,
    milestone: true,
    captureNudge: true,
    agent: true,
    xChanged: true,
    missedCycle: true,
    spend: true,
    healthFlag: true,
    match: true,
    learned: true,
    proposals: true
  },
  mutedAccounts: [],
  pausedUntil: null,
  pings: { perDay: 6, on: true }
}

/**
 * The agent's settings: the local times its cycles run (T3 Code's automations are set to the same), how many hours
 * without a finished cycle before Telegram says so, and whether the server runs a light refresh then (phase 07).
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AgentSettings = Schema.Struct({
  cycleTimes: Schema.Array(TimeOfDay).check(Schema.isMinLength(1), Schema.isMaxLength(6), Schema.isUnique()),
  missedCycleAlertHours: Schema.Int.check(Schema.isBetween({ minimum: 4, maximum: 72 })),
  fallbackCycle: Schema.Boolean
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type AgentSettings = typeof AgentSettings.Type

/**
 * The agent's settings a user starts with: cycles at 08:00 and 20:00, an alert after 14 hours, no fallback.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const DEFAULT_AGENT_SETTINGS: AgentSettings = {
  cycleTimes: ["08:00", "20:00"],
  missedCycleAlertHours: 14,
  fallbackCycle: false
}

/**
 * The server's models for a user: on or off, and the jobs switched off (every other job is on).
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ModelSettings = Schema.Struct({
  on: Schema.Boolean,
  off: Schema.Array(ModelJob).check(Schema.isUnique())
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ModelSettings = typeof ModelSettings.Type

/**
 * The models' settings a user starts with: on, every job on.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const DEFAULT_MODELS: ModelSettings = { on: true, off: [] }

/**
 * What the server's models may spend for a user, in dollars: a day and a month. The server's own month cap
 * (`AI_MONTHLY_USD`) bounds the month.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const SpendSettings = Schema.Struct({
  dayUsd: Schema.Number.check(Schema.isBetween({ minimum: 0.5, maximum: 100 })),
  monthUsd: Schema.Number.check(Schema.isBetween({ minimum: 1, maximum: 1000 }))
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type SpendSettings = typeof SpendSettings.Type

/**
 * The caps a user starts with: $8 a day, $150 a month.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const DEFAULT_SPEND: SpendSettings = { dayUsd: 8, monthUsd: 150 }

/**
 * How long raw captures are kept: a number of days (at least 7, so a parser fix always has a week to rebuild from), or
 * `null` for forever.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const CaptureRetentionDays = Schema.NullOr(Schema.Int.check(Schema.isBetween({ minimum: 7, maximum: 3650 })))

/**
 * A user's settings.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class Settings extends Schema.Class<Settings>("@envoyos/uikit/examples/domain/settings/Settings/Settings")({
  timeZone: TimeZone,
  quietHours: Schema.NullOr(QuietHours),
  notifications: NotificationSettings,
  /**
   * How many days the extension's raw captures are kept; `null` keeps them forever (the default), so every table read
   * from them can be rebuilt after a parser fix.
   */
  captureRetentionDays: CaptureRetentionDays.pipe(
    Schema.withDecodingDefaultKey(Effect.succeed(null)),
    Schema.withConstructorDefault(Effect.succeed(null))
  ),
  agent: AgentSettings.pipe(
    Schema.withDecodingDefaultKey(Effect.succeed(DEFAULT_AGENT_SETTINGS)),
    Schema.withConstructorDefault(Effect.succeed(DEFAULT_AGENT_SETTINGS))
  ),
  models: ModelSettings.pipe(
    Schema.withDecodingDefaultKey(Effect.succeed(DEFAULT_MODELS)),
    Schema.withConstructorDefault(Effect.succeed(DEFAULT_MODELS))
  ),
  spend: SpendSettings.pipe(
    Schema.withDecodingDefaultKey(Effect.succeed(DEFAULT_SPEND)),
    Schema.withConstructorDefault(Effect.succeed(DEFAULT_SPEND))
  )
}) {}

/**
 * Whether `instant` falls in the quiet hours of `settings`, read on the clock of their time zone. The start is quiet,
 * the end is not.
 *
 * **Example** (Overnight quiet hours in Kolkata)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import * as DateTime from "effect/DateTime"
 * import { isQuiet } from "./Settings.ts"
 *
 * const settings = { timeZone: "Asia/Kolkata", quietHours: { from: "23:00", to: "08:00" } }
 * assert.isTrue(isQuiet(settings, DateTime.makeUnsafe("2026-12-09T20:00:00Z"))) // 01:30 in Kolkata
 * assert.isFalse(isQuiet(settings, DateTime.makeUnsafe("2026-12-09T06:00:00Z"))) // 11:30 in Kolkata
 * ```
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const isQuiet = (
  settings: { readonly timeZone: string; readonly quietHours: QuietHours | null },
  instant: DateTime.DateTime
): boolean => {
  if (settings.quietHours === null) return false
  const local = DateTime.setZoneNamed(instant, settings.timeZone)
  if (Option.isNone(local)) return false
  const parts = DateTime.toParts(local.value)
  const now = `${String(parts.hour).padStart(2, "0")}:${String(parts.minute).padStart(2, "0")}`
  const { from, to } = settings.quietHours
  return from < to ? from <= now && now < to : now >= from || now < to
}
