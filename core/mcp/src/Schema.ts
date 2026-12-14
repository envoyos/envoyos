/**
 * Token digests, immutable delegations, session ownership and redacted MCP activity.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { registration } from "@envoyos/protocol/Mcp"
import { bigint, boolean, index, integer, jsonb, pgSchema, primaryKey, text, uuid } from "drizzle-orm/pg-core"

/**
 * Shared PostgreSQL namespace for scoped MCP access.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const mcp = pgSchema("mcp")

/**
 * Tokens are revealed only once. Each client is confined to one deployment and its approved app scopes.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const clients = mcp.table("clients", {
  id: uuid().primaryKey().defaultRandom(),
  owner: uuid().notNull(),
  name: text().notNull(),
  scopes: jsonb().$type<typeof registration.Type.scopes>().notNull(),
  discovery: text().$type<"direct" | "dynamic">().notNull(),
  audience: text().notNull(),
  digest: text().notNull().unique(),

  created: bigint("created", { mode: "number" }).notNull(),
  expires: bigint("expires", { mode: "number" }).notNull(),
  revoked: boolean().notNull().default(false),
  window: bigint("window", { mode: "number" }).notNull(),
  requests: integer().notNull().default(0)
}, (table) => [index("mcp_owner").on(table.owner)])

/**
 * A binding revision fixes the connection, target and environment chosen by the owner.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const grants = mcp.table("grants", {
  client: uuid().notNull().references(() => clients.id),
  app: text().notNull(),
  binding: uuid().notNull(),
  revision: integer().notNull(),
  operation: text().notNull(),
  target: text().notNull()
}, (table) => [primaryKey({ columns: [table.client, table.binding, table.operation] })])

/**
 * Session handles remain private even in the owner activity view.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const sessions = mcp.table("sessions", {
  id: uuid().primaryKey().defaultRandom(),
  digest: text().notNull().unique(),
  client: uuid().notNull().references(() => clients.id),
  started: bigint("started", { mode: "number" }).notNull(),
  expires: bigint("expires", { mode: "number" }).notNull(),
  closed: boolean().notNull().default(false)
}, (table) => [index("mcp_session_client").on(table.client)])

/**
 * Audit metadata excludes arguments, bearer tokens and returned content.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const invocations = mcp.table("invocations", {
  id: uuid().primaryKey().defaultRandom(),
  client: uuid().notNull().references(() => clients.id),
  operation: text().notNull(),
  binding: uuid(),
  state: text().notNull(),
  trace: text().notNull(),
  started: bigint("started", { mode: "number" }).notNull()
}, (table) => [index("mcp_activity_client").on(table.client, table.started)])
