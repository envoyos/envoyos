import { Arms, ExperimentStatus, Variable } from "@envoyos/tide-domain/experiments/Experiment"
import { sql } from "drizzle-orm"
import { foreignKey, integer, primaryKey, text, uniqueIndex } from "drizzle-orm/pg-core"
import { dateTimeUtc, jsonbSchema, typeId } from "../../platform/db/columns.ts"
import { tideSchema } from "../../platform/db/TideSchema.ts"
import { accounts } from "../accounts/tables.ts"
import { memory } from "../memory/tables.ts"
import { userId } from "../users/tables.ts"

/**
 * Experiments on the user's accounts: at most one running per account.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const experiments = tideSchema.table("experiments", {
  userId: userId(),
  id: typeId("experiment")("id").notNull(),
  accountId: typeId("account")("account_id").notNull(),
  question: text("question").notNull(),
  variable: text("variable", { enum: Variable.literals }).notNull(),
  arms: jsonbSchema(Arms)("arms").notNull(),
  minPerArm: integer("min_per_arm").notNull(),
  status: text("status", { enum: ExperimentStatus.literals }).notNull(),
  startedAt: dateTimeUtc("started_at").notNull(),
  endsAt: dateTimeUtc("ends_at").notNull(),
  finishedAt: dateTimeUtc("finished_at"),
  verdict: text("verdict"),
  // The lesson its verdict wrote, if any.
  lessonId: typeId("memory")("lesson_id")
}, (table) => [
  primaryKey({ columns: [table.userId, table.id] }),
  // One running experiment per account: a second start is `Conflict { experimentRunning }`.
  uniqueIndex("experiments_user_account_running_idx").on(table.userId, table.accountId).where(
    sql`${table.status} = 'running'`
  ),
  foreignKey({ columns: [table.userId, table.accountId], foreignColumns: [accounts.userId, accounts.id] })
    .onDelete("cascade"),
  // No `onDelete`: memory goes only with its user, whose cascade removes both.
  foreignKey({ columns: [table.userId, table.lessonId], foreignColumns: [memory.userId, memory.id] })
])
