/**
 * The last retention pass of each prune target, which Console shows beside the owner's policy.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { bigint, boolean, text } from "drizzle-orm/pg-core"

import { epochMillis } from "../Columns.ts"
import { core } from "./Core.ts"

/**
 * One row per retention target. `complete` is false when the pass stopped at its time budget or failed, and `failure`
 * holds only the error tag, never a message, because messages can carry private values.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const retentionRuns = core.table("retention_runs", {
  target: text().primaryKey(),
  ranAt: epochMillis("ran_at").notNull(),
  deleted: bigint({ mode: "number" }).notNull(),
  complete: boolean().notNull(),
  failure: text()
})
