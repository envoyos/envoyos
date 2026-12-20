/**
 * Isolated application schemas for local and integration fixtures.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { invitations } from "@envoyos/identity/access/Schema"
import { index, pgSchema, text, uuid, vector } from "drizzle-orm/pg-core"

/**
 * Database namespace for the direct API fixture.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const alpha = pgSchema("alpha")

/**
 * Database namespace for the proxy fixture.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const beta = pgSchema("beta")

/**
 * Database namespace for the records guests add under a demo invitation.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const demo = pgSchema("demo")

const columns = () => ({
  id: uuid().primaryKey(),
  message: text().notNull(),
  embedding: vector({ dimensions: 3 })
})

/**
 * Alpha records with optional test embeddings.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const alphaItems = alpha.table("items", columns())

/**
 * Beta records with IDs independent of Alpha.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const betaItems = beta.table("items", columns())

/**
 * Guest records attached to a single demo invitation.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const demoItems = demo.table("items", {
  id: uuid().primaryKey(),
  grant: uuid().notNull().references(() => invitations.id),
  message: text().notNull()
}, (row) => [index("demo_grant").on(row.grant)])
