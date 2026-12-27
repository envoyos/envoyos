/**
 * Persistent owner enrollment, passkeys and recovery state.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { epochMillis, oneOf } from "@envoyos/database/Columns"
import { core } from "@envoyos/database/schema/Core"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { sql } from "drizzle-orm"
import { bigint, boolean, check, index, text, uuid } from "drizzle-orm/pg-core"

/**
 * How the owner may enroll. `browser` allows a time-limited enrollment from the browser.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const setupModes = ["browser", "protected", "recovery"] as const

/**
 * The operation a passkey challenge is bound to.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const challengeModes = ["recover", "add", "login", "guest", "confirm"] as const

/**
 * The installation's single owner and pending bootstrap proof.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const owner = core.table("owner", {
  singleton: boolean().primaryKey().default(true),
  id: uuid().notNull().unique().$type<OwnerId>(),
  bootstrap: text(),
  setupMode: text("setup_mode", { enum: setupModes }).notNull().default("protected"),
  username: text(),
  passwordHash: text("password_hash"),
  workspaceName: text("workspace_name"),
  displayName: text("display_name"),
  avatar: text(),
  expiresAt: epochMillis("expires_at")
}, (t) => [
  check("single_owner", sql`${t.singleton}`),
  oneOf("owner_setup_mode", t.setupMode, setupModes)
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
  mode: text({ enum: challengeModes }).notNull(),
  // The owner or a guest. They live in different tables, so no foreign key.
  subject: uuid(),
  proof: text(),
  expiresAt: epochMillis("expires_at").notNull()
}, (t) => [
  index("passkey_expiration").on(t.expiresAt),
  oneOf("passkey_challenges_mode", t.mode, challengeModes)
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
