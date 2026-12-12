import { primaryKey, text } from "drizzle-orm/pg-core"
import { dateTimeUtc, typeId } from "../../platform/db/columns.ts"
import { tideSchema } from "../../platform/db/TideSchema.ts"
import { userId } from "../users/tables.ts"

/**
 * Each user's security log, written in the transaction of what it records (`AuditLog.record`). The client's address
 * is kept only as a salted hash (`AUDIT_IP_SALT`).
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const auditEvents = tideSchema.table("audit_events", {
  userId: userId(),
  id: typeId("audit")("id").notNull(),
  kind: text("kind", {
    enum: [
      "signedUp",
      "signedIn",
      "signedOut",
      "signedOutEverywhere",
      "sessionEnded",
      "deviceCreated",
      "deviceRenamed",
      "deviceRevoked",
      "passkeyAdded",
      "passkeyRenamed",
      "passkeyRemoved",
      "accountVerified",
      "accountDeleted"
    ]
  }).notNull(),
  summary: text("summary").notNull(),
  /** The browser ("Chrome on Mac") or device ("T3 on the VPS") it came from. */
  from: text("from").notNull(),
  ipHash: text("ip_hash").notNull(),
  at: dateTimeUtc("at").notNull()
}, (table) => [primaryKey({ columns: [table.userId, table.id] })])
