/**
 * Application schedules and execution attempts recorded independently of trace sampling.
 *
 * @stability experimental
 * @since 0.0.1
 */
import { sql } from "drizzle-orm"
import { index, primaryKey, text, uuid } from "drizzle-orm/pg-core"

import { epochMillis } from "../Columns.ts"
import { core } from "./Core.ts"

const workload = () => ({ app: text().notNull(), name: text().notNull() })

/**
 * A paused schedule stays paused across process restarts.
 *
 * @category schemas
 * @stability experimental
 * @since 0.0.1
 */
export const pausedSchedules = core.table("paused_schedules", workload(), (r) => [
  primaryKey({ columns: [r.app, r.name] })
])

/**
 * The execution journal contains timings and trace identifiers, never job payloads.
 *
 * @category schemas
 * @stability experimental
 * @since 0.0.1
 */
export const attempts = core.table("workload_attempts", {
  id: uuid().primaryKey(),
  ...workload(),
  kind: text().$type<"schedule" | "workflow">().notNull(),
  status: text().$type<"running" | "completed" | "failed" | "interrupted">().notNull(),
  startedAt: epochMillis("started_at").notNull(),
  heartbeat: epochMillis().notNull(),
  finishedAt: epochMillis("finished_at"),
  trace: text()
}, (r) => [
  index("workload_recent").on(r.app, r.startedAt),
  index("workload_expiry").on(r.finishedAt),
  index("workload_running").on(r.heartbeat).where(sql`${r.status} = 'running'`)
])

/**
 * Installation-wide controls. Removal restores ordinary per-user authorization.
 *
 * @category schemas
 * @stability experimental
 * @since 0.0.1
 */
export const blockedCapabilities = core.table("blocked_capabilities", {
  app: text().notNull(),
  capability: text().$type<"storage" | "mcp" | "search">().notNull()
}, (r) => [primaryKey({ columns: [r.app, r.capability] })])
