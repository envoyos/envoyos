/**
 * Application schedules and execution attempts recorded independently of trace sampling.
 *
 * @stability experimental
 * @since 0.0.1
 */
import { sql } from "drizzle-orm"
import { index, primaryKey, text, uuid } from "drizzle-orm/pg-core"

import { epochMillis, oneOf } from "../Columns.ts"
import { core } from "./Core.ts"

/**
 * What started a workload attempt.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const workloadKinds = ["schedule", "workflow"] as const

/**
 * Lifecycle of a workload attempt. `interrupted` marks an attempt whose worker stopped sending heartbeats.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const workloadStatuses = ["running", "completed", "failed", "interrupted"] as const

/**
 * Capabilities the owner can block for one app across the installation.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const blockableCapabilities = ["storage", "mcp", "search"] as const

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
  kind: text({ enum: workloadKinds }).notNull(),
  status: text({ enum: workloadStatuses }).notNull(),
  startedAt: epochMillis("started_at").notNull(),
  heartbeat: epochMillis().notNull(),
  finishedAt: epochMillis("finished_at"),
  trace: text()
}, (r) => [
  index("workload_recent").on(r.app, r.startedAt),
  index("workload_expiry").on(r.finishedAt),
  index("workload_running").on(r.heartbeat).where(sql`${r.status} = 'running'`),
  oneOf("workload_attempts_kind", r.kind, workloadKinds),
  oneOf("workload_attempts_status", r.status, workloadStatuses)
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
  capability: text({ enum: blockableCapabilities }).notNull()
}, (r) => [
  primaryKey({ columns: [r.app, r.capability] }),
  oneOf("blocked_capabilities_capability", r.capability, blockableCapabilities)
])
