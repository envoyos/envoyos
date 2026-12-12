import { AccountRole } from "@envoyos/tide-domain/accounts/Account"
import { sql } from "drizzle-orm"
import { primaryKey, text, uniqueIndex } from "drizzle-orm/pg-core"
import { dateTimeUtc, typeId } from "../../platform/db/columns.ts"
import { tideSchema } from "../../platform/db/TideSchema.ts"
import { userId } from "../users/tables.ts"

/**
 * The X accounts each user manages: a handle, a colour and a role (what each is for lives in its brief, in memory). Among a user's active (unarchived)
 * accounts a handle (in any case) and an X user id appear once; other users may add the same X account. Every table
 * about an account references `(user_id, account_id)`, deleted with it.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const accounts = tideSchema.table("accounts", {
  userId: userId(),
  id: typeId("account")("id").notNull(),
  /** X's id for the account: learned from the first capture that sees it, then never changes. */
  xUserId: text("x_user_id"),
  handle: text("handle").notNull(),
  colour: text("colour").notNull(),
  role: text("role", { enum: AccountRole.literals }).notNull().default("main"),
  /** When the user's own extension first captured while signed in to X as this account. */
  verifiedAt: dateTimeUtc("verified_at"),
  createdAt: dateTimeUtc("created_at").notNull(),
  archivedAt: dateTimeUtc("archived_at")
}, (table) => [
  primaryKey({ columns: [table.userId, table.id] }),
  uniqueIndex("accounts_user_handle_active_idx").on(table.userId, sql`lower(${table.handle})`)
    .where(sql`${table.archivedAt} is null`),
  uniqueIndex("accounts_user_x_user_id_active_idx").on(table.userId, table.xUserId)
    .where(sql`${table.archivedAt} is null and ${table.xUserId} is not null`)
])
