/**
 * Instruction history and encrypted memory references scoped to a deployment.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { epochMillis, generatedId } from "@envoyos/database/Columns"
import { vault } from "@envoyos/identity/Schema"
import type { instruction, memory } from "@envoyos/protocol/Library"
import { boolean, index, integer, jsonb, pgSchema, text, uniqueIndex, uuid } from "drizzle-orm/pg-core"

/**
 * PostgreSQL namespace for library records.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const library = pgSchema("library")

const scope = () => ({
  id: generatedId(),
  // No foreign key: the singleton owner row is never deleted.
  owner: uuid().notNull(),
  environment: text().notNull(),
  revision: integer().notNull(),
  updated: epochMillis().notNull()
})

/**
 * Immutable versions retain the exact text used by an agent.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const instructions = library.table("instructions", {
  ...scope(),
  kind: text().notNull(),
  name: text().notNull(),
  current: boolean().notNull(),
  definition: jsonb().$type<typeof instruction.Type>().notNull()
}, (row) => [uniqueIndex("instruction_revision").on(row.owner, row.environment, row.kind, row.name, row.revision)])

/**
 * The vault owns the memory contents. Deletion removes both records.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const memories = library.table("memories", {
  ...scope(),
  app: text().notNull(),
  // Memory removal deletes this row before the vault row.
  reference: uuid().notNull().references(() => vault.id),
  confirmed: boolean().notNull(),
  expires: epochMillis(),
  metadata: jsonb().$type<Omit<typeof memory.Type, "content" | "revision" | "id">>().notNull()
}, (row) => [
  index("memory_scope").on(row.owner, row.environment, row.app),
  index("memories_reference").on(row.reference)
])
