import {
  AgentSettings,
  ModelSettings,
  NotificationSettings,
  SpendSettings
} from "@envoyos/tide-domain/settings/Settings"
import { integer, text } from "drizzle-orm/pg-core"
import { jsonbSchema } from "../../platform/db/columns.ts"
import { tideSchema } from "../../platform/db/TideSchema.ts"
import { userId } from "../users/tables.ts"

/**
 * Each user's settings, one row, made with defaults when first read. Quiet hours are both set or both null.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const settings = tideSchema.table("settings", {
  userId: userId().primaryKey(),
  timeZone: text("time_zone").notNull(),
  quietFrom: text("quiet_from"),
  quietTo: text("quiet_to"),
  // Null until the user changes one: the defaults then.
  notifications: jsonbSchema(NotificationSettings)("notifications"),
  // Days raw captures are kept; null keeps them forever.
  captureRetentionDays: integer("capture_retention_days"),
  // Null until the user changes one: the defaults then.
  agent: jsonbSchema(AgentSettings)("agent"),
  // Null until the user changes one: the defaults then.
  models: jsonbSchema(ModelSettings)("models"),
  spend: jsonbSchema(SpendSettings)("spend")
})
