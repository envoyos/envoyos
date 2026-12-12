import { ModelJob } from "@envoyos/tide-domain/models/Jobs"
import { bigint, integer, primaryKey, text } from "drizzle-orm/pg-core"
import { tideSchema } from "../../platform/db/TideSchema.ts"
import { userId } from "../users/tables.ts"

/**
 * What the server's models spent for each user, by UTC day (`YYYY-MM-DD`), job and model: calls, tokens and cost in
 * micro-dollars. A month is the sum of its days.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const modelSpend = tideSchema.table("model_spend", {
  userId: userId(),
  day: text("day").notNull(),
  job: text("job", { enum: ModelJob.literals }).notNull(),
  model: text("model").notNull(),
  calls: integer("calls").notNull().default(0),
  inputTokens: bigint("input_tokens", { mode: "number" }).notNull().default(0),
  outputTokens: bigint("output_tokens", { mode: "number" }).notNull().default(0),
  cacheReadTokens: bigint("cache_read_tokens", { mode: "number" }).notNull().default(0),
  cacheWriteTokens: bigint("cache_write_tokens", { mode: "number" }).notNull().default(0),
  costMicros: bigint("cost_micros", { mode: "number" }).notNull().default(0)
}, (table) => [primaryKey({ columns: [table.userId, table.day, table.job, table.model] })])
