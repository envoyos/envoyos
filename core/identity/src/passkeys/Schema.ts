import { core } from "@envoyos/database/schema/Idempotency"
import { sql } from "drizzle-orm"
import { bigint, boolean, check, index, text, uuid } from "drizzle-orm/pg-core"

export const owner = core.table("owner", {
  singleton: boolean().primaryKey().default(true),
  id: uuid().notNull().unique(),
  bootstrap: text(),
  expiresAt: bigint("expires_at", { mode: "number" })
}, (t) => [
  check("single_owner", sql`${t.singleton}`)
])

export const credentials = core.table("passkeys", {
  id: text().primaryKey(),
  subject: uuid().notNull(),
  publicKey: text("public_key").notNull(),
  counter: bigint({ mode: "number" }).notNull()
}, (t) => [
  index("passkeys_subject").on(t.subject)
])

export const challenges = core.table("passkey_challenges", {
  challenge: text().primaryKey(),
  mode: text({ enum: ["bootstrap", "recover", "add", "login", "guest"] }).notNull(),
  subject: uuid(),
  proof: text(),
  expiresAt: bigint("expires_at", { mode: "number" }).notNull()
}, (t) => [
  index("passkey_expiration").on(t.expiresAt)
])

export const recoveryCodes = core.table("recovery_codes", {
  digest: text().primaryKey()
})
