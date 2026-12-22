/**
 * Per-application embedding deployments and content-free evaluation results.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { epochMillis, generatedId, oneOf } from "@envoyos/database/Columns"
import { Environment } from "@envoyos/protocol/Integrations"
import type { EvaluationEntry, Index } from "@envoyos/protocol/Knowledge"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { boolean, jsonb, pgSchema, text, uniqueIndex, uuid } from "drizzle-orm/pg-core"

/**
 * PostgreSQL namespace for knowledge records.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const knowledge = pgSchema("knowledge")

const scope = () => ({
  id: generatedId(),
  // No foreign key: the singleton owner row is never deleted.
  owner: uuid().notNull().$type<OwnerId>(),
  environment: text().$type<typeof Environment.Type>().notNull(),
  app: text().notNull(),
  created: epochMillis().notNull()
})

/**
 * A replacement stays inactive until every current document has a matching vector.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const indexes = knowledge.table("indexes", {
  ...scope(),
  model: text().notNull(),
  active: boolean().notNull(),
  config: jsonb().$type<typeof Index.Type>().notNull()
}, (row) => [
  uniqueIndex("knowledge_model").on(row.owner, row.environment, row.app, row.model),
  oneOf("indexes_environment", row.environment, Environment.literals)
])

/**
 * Evaluations retain measurements without prompt or completion text.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const evaluations = knowledge.table("evaluations", {
  ...scope(),
  report: jsonb().$type<ReadonlyArray<typeof EvaluationEntry.Type>>().notNull()
}, (row) => [oneOf("evaluations_environment", row.environment, Environment.literals)])
