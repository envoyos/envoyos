/**
 * Token digests, immutable delegations, session ownership and redacted MCP activity.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { bigint, boolean, index, integer, pgSchema, primaryKey, text, uuid } from "drizzle-orm/pg-core"

/**
 * Shared PostgreSQL namespace for scoped MCP access.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const mcp = pgSchema("mcp")

const moment = (name: string) => bigint(name, { mode: "number" }).notNull()

/**
 * Tokens are revealed only once. Each client is confined to one deployment and app.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const clients = mcp.table("clients", {
  id: uuid().primaryKey().defaultRandom(),
  owner: uuid().notNull(),
  name: text().notNull(),
  app: text().notNull(),
  native: text().$type<"read" | "write">(),
  audience: text().notNull(),
  digest: text().notNull().unique(),
  prompts: boolean().notNull(),
  resources: boolean().notNull(),
  created: moment("created"),
  expires: moment("expires"),
  revoked: boolean().notNull().default(false),
  window: moment("window"),
  requests: integer().notNull().default(0)
}, (table) => [index("mcp_owner").on(table.owner)])

const client = () => uuid().notNull().references(() => clients.id)

/**
 * A binding revision fixes the connection, target and environment chosen by the owner.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const grants = mcp.table("grants", {
  client: client(),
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
  client: client(),
  started: moment("started"),
  expires: moment("expires"),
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
  client: client(),
  operation: text().notNull(),
  binding: uuid(),
  state: text().notNull(),
  trace: text().notNull(),
  started: moment("started")
}, (table) => [index("mcp_activity_client").on(table.client, table.started)])
