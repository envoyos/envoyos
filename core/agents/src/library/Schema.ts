/**
 * Instruction history and encrypted memory references scoped to a deployment.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { epochMillis, generatedId, oneOf } from "@envoyos/database/Columns"
import { vault } from "@envoyos/identity/Schema"
import { environment } from "@envoyos/protocol/Integrations"
import { instruction, type memory } from "@envoyos/protocol/Library"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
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
  owner: uuid().notNull().$type<OwnerId>(),
  environment: text().$type<typeof environment.Type>().notNull(),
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
  kind: text({ enum: instruction.fields.kind.literals }).notNull(),
  name: text().notNull(),
  current: boolean().notNull(),
  definition: jsonb().$type<typeof instruction.Type>().notNull()
}, (row) => [
  uniqueIndex("instruction_revision").on(row.owner, row.environment, row.kind, row.name, row.revision),
  oneOf("instructions_environment", row.environment, environment.literals),
  oneOf("instructions_kind", row.kind, instruction.fields.kind.literals)
])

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
  index("memories_reference").on(row.reference),
  oneOf("memories_environment", row.environment, environment.literals)
])
