/**
 * Installation-wide capability blocks for applications.
 *
 * @stability experimental
 * @since 0.0.1
 */
import { primaryKey, text } from "drizzle-orm/pg-core"

import { oneOf } from "../Columns.ts"
import { core } from "./Core.ts"

/**
 * Capabilities the owner can block for one app across the installation.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const blockableCapabilities = ["storage", "mcp", "search", "apps"] as const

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
