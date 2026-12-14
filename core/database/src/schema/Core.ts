/**
 * Installation-wide database namespace shared by platform modules.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { pgSchema } from "drizzle-orm/pg-core"

/**
 * PostgreSQL namespace for installation-wide tables.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const core = pgSchema("core")
