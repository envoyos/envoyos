import type { AccountId, CaptureId } from "@envoyos/tide-domain/Ids"
import { text } from "drizzle-orm/pg-core"
import { dateTimeUtc, typeId } from "../../platform/db/columns.ts"
import { tideSchema } from "../../platform/db/TideSchema.ts"

/**
 * The people who use tide. Every table a user owns references this one through {@link userId}, so deleting a user
 * deletes everything they own in one statement.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const users = tideSchema.table("users", {
  id: typeId("user")("id").primaryKey(),
  name: text("name").notNull(),
  createdAt: dateTimeUtc("created_at").notNull()
})

/**
 * The owner of a user-owned row: `user_id`, not null, referencing `users` and deleted with them. Every user-owned table
 * declares it first and leads its primary key and indexes with it, so every query a service makes is scoped to one
 * user and served by an index:
 *
 * ```ts
 * export const accounts = tideSchema.table("accounts", {
 *   userId: userId(),
 *   id: typeId("account")("id").notNull(),
 *   ...
 * }, (table) => [primaryKey({ columns: [table.userId, table.id] })])
 * ```
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const userId = () => typeId("user")("user_id").notNull().references(() => users.id, { onDelete: "cascade" })

/**
 * A row of a user-owned table as services pass it: without the owner (the service adds it), and with the domain's ids
 * for an account and a capture rather than the column's text type.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type OwnedRow<T extends { $inferInsert: object }> =
  & Omit<T["$inferInsert"], "userId" | "accountId" | "captureId">
  & ("accountId" extends keyof T["$inferInsert"] ? { readonly accountId: AccountId } : {})
  & ("captureId" extends keyof T["$inferInsert"] ? { readonly captureId: CaptureId } : {})
