import { InvalidRequest } from "@envoyos/tide-domain/Errors"
import type { UserId } from "@envoyos/tide-domain/Ids"
import {
  type AgentSettings,
  DEFAULT_AGENT_SETTINGS,
  DEFAULT_MODELS,
  DEFAULT_NOTIFICATIONS,
  DEFAULT_SPEND,
  type ModelSettings,
  type NotificationSettings,
  type QuietHours,
  Settings,
  type SpendSettings
} from "@envoyos/tide-domain/settings/Settings"
import { eq } from "drizzle-orm"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { AppConfig } from "../../config/AppConfig.ts"
import { Database } from "../../platform/db/Database.ts"
import { settings } from "./tables.ts"

/**
 * Settings a user has before changing any: UTC (the web app sets the browser's zone on the first visit), quiet from
 * 23:00 to 08:00, the default notifications, raw captures kept forever, and the agent's and models' defaults.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const DEFAULT_SETTINGS = new Settings({
  timeZone: "UTC",
  quietHours: { from: "23:00", to: "08:00" },
  notifications: DEFAULT_NOTIFICATIONS,
  captureRetentionDays: null,
  agent: DEFAULT_AGENT_SETTINGS,
  models: DEFAULT_MODELS,
  spend: DEFAULT_SPEND
})

const toSettings = (row: typeof settings.$inferSelect, spend: SpendSettings) =>
  new Settings({
    timeZone: row.timeZone,
    quietHours: row.quietFrom === null || row.quietTo === null ? null : { from: row.quietFrom, to: row.quietTo },
    notifications: row.notifications ?? DEFAULT_NOTIFICATIONS,
    captureRetentionDays: row.captureRetentionDays,
    agent: row.agent ?? DEFAULT_AGENT_SETTINGS,
    models: row.models ?? DEFAULT_MODELS,
    spend: row.spend ?? spend
  })

/** What a user may change at once; anything left out stays. */
interface SettingsChanges {
  readonly timeZone?: string
  readonly quietHours?: QuietHours | null
  readonly notifications?: NotificationSettings
  readonly captureRetentionDays?: number | null
  readonly agent?: AgentSettings
  readonly models?: ModelSettings
  readonly spend?: SpendSettings
}

/**
 * Each user's settings: their time zone, quiet hours and notifications, read by digests, reminders and alerts, and
 * how long their raw captures are kept, read by the capture sweep, and the models' switches and caps, read by `Spend`.
 * A month cap above the server's (`AI_MONTHLY_USD`) is refused.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class UserSettings extends Context.Service<UserSettings, {
  /** The user's settings, the defaults until they change any. */
  readonly get: (userId: UserId) => Effect.Effect<Settings>
  readonly update: (userId: UserId, changes: SettingsChanges) => Effect.Effect<Settings, InvalidRequest>
}>()("@envoyos/tide-server/UserSettings") {
  static readonly layer = Layer.effect(
    UserSettings,
    Effect.gen(function*() {
      const db = yield* Database
      const { ai } = yield* AppConfig
      // Until a user sets their caps, the server's: its month and its default day.
      const spend = { dayUsd: ai.dailyUsd, monthUsd: ai.monthlyUsd }

      const get = Effect.fn("UserSettings.get")(function*(userId: UserId) {
        const [row] = yield* db.select().from(settings).where(eq(settings.userId, userId as `user_${string}`))
        return row === undefined ? new Settings({ ...DEFAULT_SETTINGS, spend }) : toSettings(row, spend)
      }, Effect.orDie)

      const update = Effect.fn("UserSettings.update")(function*(userId: UserId, changes: SettingsChanges) {
        if (changes.spend !== undefined && changes.spend.monthUsd > ai.monthlyUsd) {
          return yield* new InvalidRequest({ field: "spend.monthUsd", problem: "outOfRange" })
        }
        const current = yield* get(userId)
        const next = {
          timeZone: changes.timeZone ?? current.timeZone,
          quietHours: changes.quietHours === undefined ? current.quietHours : changes.quietHours,
          notifications: changes.notifications ?? current.notifications,
          captureRetentionDays: changes.captureRetentionDays === undefined
            ? current.captureRetentionDays
            : changes.captureRetentionDays,
          agent: changes.agent ?? current.agent,
          models: changes.models ?? current.models,
          spend: changes.spend ?? current.spend
        }
        const values = {
          timeZone: next.timeZone,
          quietFrom: next.quietHours?.from ?? null,
          quietTo: next.quietHours?.to ?? null,
          notifications: next.notifications,
          captureRetentionDays: next.captureRetentionDays,
          agent: next.agent,
          models: next.models,
          spend: next.spend
        }
        const [row] = yield* db.insert(settings).values({ userId: userId as `user_${string}`, ...values })
          .onConflictDoUpdate({ target: settings.userId, set: values }).returning().pipe(Effect.orDie)
        return toSettings(row!, spend)
      })

      return UserSettings.of({ get, update })
    })
  )
}
