/**
 * Persistent owner enrollment, passkeys and recovery state.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { epochMillis } from "@envoyos/database/Columns"
import { core } from "@envoyos/database/schema/Core"
import { sql } from "drizzle-orm"
import { bigint, boolean, check, index, text, uuid } from "drizzle-orm/pg-core"

/**
 * The installation's single owner and pending bootstrap proof.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const owner = core.table("owner", {
  singleton: boolean().primaryKey().default(true),
  id: uuid().notNull().unique(),
  bootstrap: text(),
  setupMode: text("setup_mode", { enum: ["browser", "protected", "recovery"] }).notNull().default("protected"),
  username: text(),
  passwordHash: text("password_hash"),
  workspaceName: text("workspace_name"),
  displayName: text("display_name"),
  avatar: text(),
  expiresAt: epochMillis("expires_at")
}, (t) => [
  check("single_owner", sql`${t.singleton}`)
])

/**
 * WebAuthn public keys and signature counters for enrolled subjects.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const credentials = core.table("passkeys", {
  id: text().primaryKey(),
  // The owner or a guest. They live in different tables, so no foreign key.
  subject: uuid().notNull(),
  publicKey: text("public_key").notNull(),
  counter: bigint({ mode: "number" }).notNull()
}, (t) => [
  index("passkeys_subject").on(t.subject)
])

/**
 * Expiring challenges that bind a passkey ceremony to its intended operation.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const challenges = core.table("passkey_challenges", {
  challenge: text().primaryKey(),
  mode: text({ enum: ["recover", "add", "login", "guest"] }).notNull(),
  // The owner or a guest. They live in different tables, so no foreign key.
  subject: uuid(),
  proof: text(),
  expiresAt: epochMillis("expires_at").notNull()
}, (t) => [
  index("passkey_expiration").on(t.expiresAt)
])

/**
 * Digests of the current set of recovery codes.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const recoveryCodes = core.table("recovery_codes", {
  digest: text().primaryKey()
})
