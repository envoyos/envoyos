/**
 * Owner grants and machine heartbeats keyed by paired device.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { devices } from "@envoyos/identity/access/Schema"
import { bigint, boolean, integer, text, uuid } from "drizzle-orm/pg-core"

import { workflowSchema } from "../Schema.ts"

/**
 * Separates operator-approved capacity from worker-advertised slots.
 *
 * @stability unstable
 * @category tables
 * @since 0.0.1
 */
export const machines = workflowSchema.table("machines", {
  id: uuid().primaryKey().references(() => devices.id),
  capabilities: text().array().notNull().default([]),
  capacity: integer().notNull().default(0),
  advertised: integer().notNull().default(0),
  draining: boolean().notNull().default(false),
  heartbeat: bigint({ mode: "number" })
})
