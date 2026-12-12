import { core } from "@envoyos/database/schema/Idempotency"
import { bigint, integer, text } from "drizzle-orm/pg-core"

export const limits = core.table("security_limits", {
  bucket: text().primaryKey(),
  until: bigint({ mode: "number" }).notNull(),
  used: integer().notNull()
})
