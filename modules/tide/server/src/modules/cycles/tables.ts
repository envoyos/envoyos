import { CycleCounts, CycleStatus, CycleTrigger } from "@envoyos/tide-domain/cycles/Cycle"
import { sql } from "drizzle-orm"
import { index, primaryKey, text, uniqueIndex } from "drizzle-orm/pg-core"
import * as Schema from "effect/Schema"
import { dateTimeUtc, jsonbSchema, typeId } from "../../platform/db/columns.ts"
import { tideSchema } from "../../platform/db/TideSchema.ts"
import { userId } from "../users/tables.ts"

/**
 * The agent's cycles: who started each, what it looked at, and how it ended.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const cycles = tideSchema.table("cycles", {
  userId: userId(),
  id: typeId("cycle")("id").notNull(),
  trigger: text("trigger", { enum: CycleTrigger.literals }).notNull(),
  client: text("client").notNull(),
  // The device that started it: an MCP call from that device carries this cycle. Null for the server's fallback.
  deviceId: typeId("device")("device_id"),
  status: text("status", { enum: CycleStatus.literals }).notNull(),
  since: dateTimeUtc("since").notNull(),
  startedAt: dateTimeUtc("started_at").notNull(),
  finishedAt: dateTimeUtc("finished_at"),
  summary: text("summary"),
  counts: jsonbSchema(Schema.NullOr(CycleCounts))("counts")
}, (table) => [
  primaryKey({ columns: [table.userId, table.id] }),
  index("cycles_user_started_idx").on(table.userId, table.startedAt),
  // One running cycle per user: a second start is CycleRunning, even when two arrive at once.
  uniqueIndex("cycles_user_running_idx").on(table.userId).where(sql`${table.status} = 'running'`)
])
