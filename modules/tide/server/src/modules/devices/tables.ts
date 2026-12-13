import { foreignKey, primaryKey, text } from "drizzle-orm/pg-core"
import { dateTimeUtc, typeId } from "../../platform/db/columns.ts"
import { tideSchema } from "../../platform/db/TideSchema.ts"
import { userId } from "../users/tables.ts"

/**
 * Tide metadata for the corresponding workspace device grant. Only the platform stores the token digest.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const devices = tideSchema.table("devices", {
  userId: userId(),
  id: typeId("device")("id").notNull(),
  name: text("name").notNull(),
  scopes: text("scopes", { enum: ["read", "write", "ingest", "admin", "ask"] }).array().notNull(),
  createdAt: dateTimeUtc("created_at").notNull(),
  /** When the token was last used (updated at most once a minute). */
  lastUsedAt: dateTimeUtc("last_used_at"),
  revokedAt: dateTimeUtc("revoked_at")
}, (table) => [primaryKey({ columns: [table.userId, table.id] })])

/**
 * One-time codes that pair a new device (by their SHA-256), each valid for 10 minutes and used once: the name and
 * scopes chosen in Settings, and the device it made once used.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const devicePairings = tideSchema.table("device_pairings", {
  userId: userId(),
  id: typeId("pairing")("id").notNull(),
  codeHash: text("code_hash").notNull().unique(),
  name: text("name").notNull(),
  scopes: text("scopes", { enum: ["read", "write", "ingest", "admin", "ask"] }).array().notNull(),
  expiresAt: dateTimeUtc("expires_at").notNull(),
  usedAt: dateTimeUtc("used_at"),
  deviceId: typeId("device")("device_id"),
  createdAt: dateTimeUtc("created_at").notNull()
}, (table) => [
  primaryKey({ columns: [table.userId, table.id] }),
  foreignKey({ columns: [table.userId, table.deviceId], foreignColumns: [devices.userId, devices.id] })
])
