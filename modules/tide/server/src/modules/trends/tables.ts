import { boolean, foreignKey, index, integer, primaryKey, text } from "drizzle-orm/pg-core"
import { dateTimeUtc, typeId } from "../../platform/db/columns.ts"
import { tideSchema } from "../../platform/db/TideSchema.ts"
import { accounts } from "../accounts/tables.ts"
import { userId } from "../users/tables.ts"

/**
 * Trends X showed one of the user's accounts, each time: name, context, place, ad or not.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const trends = tideSchema.table("trends", {
  userId: userId(),
  accountId: typeId("account")("account_id").notNull(),
  captureId: typeId("capture")("capture_id").notNull(),
  name: text("name").notNull(),
  context: text("context"),
  promoted: boolean("promoted").notNull(),
  position: integer("position").notNull(),
  at: dateTimeUtc("at").notNull()
}, (table) => [
  primaryKey({ columns: [table.userId, table.captureId, table.accountId, table.name] }),
  index("trends_user_account_at_idx").on(table.userId, table.accountId, table.at),
  foreignKey({ columns: [table.userId, table.accountId], foreignColumns: [accounts.userId, accounts.id] })
    .onDelete("cascade")
])
