/**
 * Session families, authorization flows, audit records and encrypted credentials.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { core } from "@envoyos/database/schema/Idempotency"
import { bigint, boolean, index, text, uuid } from "drizzle-orm/pg-core"

/**
 * Parent sessions whose removal also revokes their application sessions.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const families = core.table("session_families", {
  id: uuid().primaryKey().defaultRandom(),
  digest: text().unique().notNull(),
  subject: uuid().notNull(),
  kind: text({ enum: ["owner", "guest"] }).notNull(),
  verified: bigint({ mode: "number" }).notNull(),
  expires: bigint("expires_at", { mode: "number" }).notNull()
})

/**
 * Token digests bound to a host, application and session family.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const sessions = core.table("app_sessions", {
  digest: text().primaryKey(),
  family: uuid().notNull().references(() => families.id, { onDelete: "cascade" }),
  host: text().notNull(),
  app: text().notNull()
}, (t) => [index("session_family").on(t.family)])

/**
 * Short-lived authorization requests and single-use codes bound to a callback.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const flows = core.table("authorization_codes", {
  state: text().primaryKey(),
  app: text().notNull(),
  seed: text().notNull(),
  callback: text().notNull(),
  challenge: text().notNull(),
  code: text(),
  family: uuid().references(() => families.id, { onDelete: "cascade" }),
  expires: bigint("expires_at", { mode: "number" }).notNull()
})

/**
 * Access decisions correlated with a request trace.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const events = core.table("identity_audit", {
  id: uuid().primaryKey().defaultRandom(),
  actor: text().notNull(),
  action: text().notNull(),
  target: text().notNull(),
  decision: text().notNull(),
  at: bigint({ mode: "number" }).notNull(),
  trace: text().notNull()
})

/**
 * Encrypted credentials with owner, service, purpose and key version.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const vault = core.table("credentials", {
  id: uuid().primaryKey(),
  owner: uuid().notNull(),
  service: text().notNull(),
  purpose: text().notNull(),
  version: text().notNull(),
  suspended: boolean().default(false).notNull(),
  ciphertext: text().notNull()
})
